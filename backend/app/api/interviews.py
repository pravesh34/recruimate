"""Interview preparation, mock interview state machine and history."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..agents.interview_agent import InterviewAgent
from ..database.models import (
    CompatibilityReport,
    InterviewEvaluation,
    InterviewMessage,
    InterviewSession,
    JobAnalysis,
    ResumeProfile,
    get_db,
)
from ..gateway import GatewayManager
from ..schemas import (
    AnswerEvaluation,
    CandidateProfile,
    CompatibilityReport as CompatibilitySchema,
    InterviewQuestion,
    JobProfile,
)
from ..services.interview_service import (
    build_final_report,
    interviewer_acknowledgement,
    question_transition,
)
from .deps import get_current_user, get_gateway, iso
from .schemas import (
    InterviewAnswerRequest,
    InterviewCreateRequest,
    InterviewForJobRequest,
    InterviewPrepRequest,
)

router = APIRouter(prefix="/api/interviews", tags=["interviews"])


def _compat(
    db: Session, compatibility_id: int | None, user
) -> CompatibilityReport:
    record = (
        db.get(CompatibilityReport, compatibility_id)
        if compatibility_id
        else db.query(CompatibilityReport)
        .filter(CompatibilityReport.user_id == user.id)
        .order_by(CompatibilityReport.created_at.desc(), CompatibilityReport.id.desc())
        .first()
    )
    if not record or record.user_id != user.id:
        raise HTTPException(404, "Run a compatibility analysis first.")
    return record


def _profiles(db: Session, compatibility: CompatibilityReport):
    resume = db.get(ResumeProfile, compatibility.resume_id)
    job = db.get(JobAnalysis, compatibility.job_id)
    candidate = CandidateProfile.model_validate((resume.profile if resume else {}) or {})
    job_profile = JobProfile.model_validate((job.profile if job else {}) or {})
    report = CompatibilitySchema.model_validate(compatibility.report or {})
    return candidate, job_profile, report


def _public_question(question: dict) -> dict:
    return {
        "id": question.get("id", ""),
        "type": question.get("type", "technical"),
        "question": question.get("question", ""),
        "why_asked": question.get("why_asked", ""),
        "difficulty": question.get("difficulty", "medium"),
        "related_skill": question.get("related_skill", ""),
    }


def session_to_dict(session: InterviewSession, include_state: bool = False) -> dict:
    state = session.state or {}
    questions = state.get("questions", [])
    index = int(state.get("index", 0))
    current = questions[index] if 0 <= index < len(questions) and session.status == "active" else None
    messages = [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "meta": m.meta or {},
            "created_at": iso(m.created_at),
        }
        for m in sorted(session.messages, key=lambda m: m.id)
    ]
    evaluations = [
        {
            "id": e.id,
            "question": e.question,
            "answer": e.answer,
            "scores": e.scores,
            "feedback": e.feedback,
            "suggestions": e.suggestions,
            "created_at": iso(e.created_at),
        }
        for e in sorted(session.evaluations, key=lambda e: e.id)
    ]
    data = {
        "id": session.id,
        "role": session.role,
        "status": session.status,
        "kind": session.kind,
        "provider": session.provider,
        "compatibility_id": session.compatibility_id,
        "report": session.report or {},
        "messages": messages,
        "evaluations": evaluations,
        "current_question": _public_question(current) if current else None,
        "progress": {
            "answered": int(state.get("answered", 0)),
            "total": int(state.get("max_questions", len(questions))),
            "percent": round(
                min(100.0, int(state.get("answered", 0)) / max(1, int(state.get("max_questions", len(questions)))) * 100),
                1,
            ),
        },
        "created_at": iso(session.created_at),
        "updated_at": iso(session.updated_at),
    }
    if include_state:
        data["state"] = state
    return data


def _role_phrase(role: str) -> str:
    """'Backend Engineer' -> 'Backend Engineer role'; leaves 'Data role' as it is."""
    role = (role or "").strip() or "target"
    return role if role.lower().endswith(("role", "position")) else f"{role} role"


def _add_message(session: InterviewSession, role: str, content: str, meta: dict | None = None):
    message = InterviewMessage(session_id=session.id, role=role, content=content, meta=meta or {})
    session.messages.append(message)
    return message


def _order_for_interview(questions: list, limit: int) -> list:
    """Run the mock like a real interview: warm-up, project, then depth."""
    buckets: dict[str, list] = {key: [] for key in ("hr", "project", "technical", "behavioural", "problem_solving")}
    for question in questions:
        buckets.setdefault(question.type, []).append(question)
    ordered: list = []

    def _as_dict(question):
        dump = getattr(question, "model_dump", None)
        return dump() if callable(dump) else dict(question)

    def take(qtype: str) -> None:
        if buckets.get(qtype) and len(ordered) < limit:
            ordered.append(_as_dict(buckets[qtype].pop(0)))

    take("hr")
    take("project")
    while len(ordered) < limit:
        before = len(ordered)
        for qtype in ("technical", "project", "behavioural", "problem_solving", "hr"):
            take(qtype)
        if len(ordered) == before:
            break
    return ordered


@router.post("/prep")
async def interview_prep(
    payload: InterviewPrepRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    compatibility = _compat(db, payload.compatibility_id, user)
    candidate, job, report = _profiles(db, compatibility)
    bank, provider, warning = await InterviewAgent(gateway).build_question_bank(
        candidate, job, report, limit=payload.limit
    )
    return {
        "compatibility_id": compatibility.id,
        "job_title": job.job_title,
        "provider": provider,
        "questions": [q.model_dump() for q in bank.questions],
        "warning": warning,
    }


async def _start_session(
    db: Session,
    user,
    compatibility: CompatibilityReport,
    candidate: CandidateProfile,
    job: JobProfile,
    report: CompatibilitySchema,
    gateway: GatewayManager,
    role: str,
    kind: str,
    question_limit: int,
    warning: str,
):
    """Build the question bank and open a mock interview session."""
    bank, provider, agent_warning = await InterviewAgent(gateway).build_question_bank(
        candidate, job, report, limit=max(question_limit + 2, 5)
    )
    questions = _order_for_interview(bank.questions, question_limit)
    if not questions:
        raise HTTPException(422, "Could not generate interview questions for this role.")
    warning = (warning + " " + agent_warning).strip()

    session = InterviewSession(
        user_id=user.id,
        compatibility_id=compatibility.id,
        role=role or job.job_title or "Target role",
        status="active",
        kind=kind,
        provider=provider,
        state={
            "questions": questions,
            "index": 0,
            "follow_up_used": False,
            "answered": 0,
            "max_questions": len(questions),
            "question_limit": question_limit,
        },
    )
    db.add(session)
    db.flush()
    first = questions[0]
    _add_message(
        session,
        "assistant",
        (
            f"Hi, thanks for joining me today. I'll be interviewing you for the **{_role_phrase(session.role)}**. "
            "We'll go through a few questions, one at a time. Take your time, and feel free to think out loud. "
            "You'll get your feedback in a report at the end. Let's get started."
        ),
        {"kind": "intro"},
    )
    _add_message(
        session,
        "assistant",
        first["question"],
        {"kind": "question", "question_id": first.get("id"), "type": first.get("type")},
    )
    db.commit()
    db.refresh(session)
    return session, warning


@router.post("")
async def create_interview(
    payload: InterviewCreateRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    compatibility = _compat(db, payload.compatibility_id, user)
    candidate, job, report = _profiles(db, compatibility)
    session, warning = await _start_session(
        db,
        user,
        compatibility,
        candidate,
        job,
        report,
        gateway,
        payload.role,
        payload.kind,
        payload.question_limit,
        "",
    )
    return {**session_to_dict(session), "warning": warning}


async def _final_report(session, evaluations, candidate, gateway):
    """Deterministic averages, then an LLM-written debrief grounded in the transcript."""
    report = build_final_report(evaluations, candidate)
    transcript = [
        {
            "question": e.question,
            "answer": (e.answer or "")[:1500],
            "score": (e.scores or {}).get("overall", 0),
            "feedback": e.feedback,
        }
        for e in sorted(session.evaluations, key=lambda e: e.id)
    ]
    if transcript:
        report = await InterviewAgent(gateway).debrief(session.role, transcript, report)
    return report


@router.post("/{interview_id}/answer")
async def answer_interview(
    interview_id: int,
    payload: InterviewAnswerRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    session = db.get(InterviewSession, interview_id)
    if not session or session.user_id != user.id:
        raise HTTPException(404, "Interview session not found.")
    if session.status != "active":
        raise HTTPException(409, "This interview is already complete.")
    answer = (payload.answer or "").strip()
    if not answer:
        raise HTTPException(400, "Write an answer before submitting.")
    state = dict(session.state or {})
    questions = state.get("questions", [])
    index = int(state.get("index", 0))
    if index >= len(questions):
        raise HTTPException(409, "No question is pending.")
    question_data = questions[index]
    question = InterviewQuestion.model_validate(question_data)

    compatibility = db.get(CompatibilityReport, session.compatibility_id) if session.compatibility_id else None
    candidate = CandidateProfile.model_validate(
        (db.get(ResumeProfile, compatibility.resume_id).profile if compatibility else {}) or {}
    )
    agent = InterviewAgent(gateway)
    # Is this an answer to a follow-up? Then judge it against the follow-up only.
    pending_follow_up = state.get("pending_follow_up") or ""
    if not pending_follow_up and state.get("follow_up_used"):
        # Sessions started before pending_follow_up existed: recover it from the chat.
        last = [m for m in sorted(session.messages, key=lambda m: m.id) if m.role == "assistant"]
        if last and (last[-1].meta or {}).get("kind") == "follow_up":
            pending_follow_up = last[-1].content
    if pending_follow_up:
        asked = InterviewQuestion(
            id=f"{question.id}-follow-up",
            type=question.type,
            question=pending_follow_up,
            why_asked=f"Follow-up to: {question.question}",
            related_skill=question.related_skill,
        )
        evaluation, provider = await agent.evaluate(
            asked, answer, candidate, follow_up_to=question.question
        )
    else:
        asked = question
        evaluation, provider = await agent.evaluate(question, answer, candidate)

    _add_message(
        session,
        "candidate",
        answer,
        {"kind": "answer", "question_id": asked.id, "follow_up": bool(pending_follow_up)},
    )
    db.add(
        InterviewEvaluation(
            session_id=session.id,
            question=asked.question,
            answer=answer,
            scores={
                "technical_accuracy": evaluation.technical_accuracy,
                "conceptual_understanding": evaluation.conceptual_understanding,
                "communication": evaluation.communication,
                "problem_solving": evaluation.problem_solving,
                "relevance": evaluation.relevance,
                "completeness": evaluation.completeness,
                "overall": evaluation.overall,
            },
            feedback=evaluation.feedback,
            suggestions=evaluation.suggestions,
        )
    )
    session.provider = provider

    # Acknowledge the answer like an interviewer would before moving on. Scores, feedback and
    # suggestions are stored for the final report and never spoken during the interview.
    reply = evaluation.reply.strip() or interviewer_acknowledgement(answer)
    if reply:
        _add_message(session, "assistant", reply, {"kind": "feedback", "question_id": asked.id})

    completed = False
    if evaluation.follow_up.strip() and not pending_follow_up:
        state["pending_follow_up"] = evaluation.follow_up.strip()
        state["follow_up_used"] = True
        _add_message(
            session,
            "assistant",
            evaluation.follow_up.strip(),
            {"kind": "follow_up", "question_id": question.id},
        )
    else:
        # The main question (and its follow-up, if any) is done.
        state["pending_follow_up"] = ""
        state["follow_up_used"] = False
        state["answered"] = int(state.get("answered", 0)) + 1
        state["index"] = index + 1
        if state["index"] >= len(questions) or state["answered"] >= int(state.get("max_questions", len(questions))):
            completed = True
        else:
            nxt = questions[state["index"]]
            transition = question_transition(nxt["question"], state["index"])
            _add_message(
                session,
                "assistant",
                f"{transition} {nxt['question']}".strip(),
                {"kind": "question", "question_id": nxt.get("id"), "type": nxt.get("type")},
            )

    session.state = state
    db.commit()
    db.refresh(session)

    if completed:
        evaluations = [
            AnswerEvaluation(
                **{
                    k: v
                    for k, v in (e.scores or {}).items()
                    if k
                    in {
                        "technical_accuracy",
                        "conceptual_understanding",
                        "communication",
                        "problem_solving",
                        "relevance",
                        "completeness",
                        "overall",
                    }
                },
                feedback=e.feedback,
                suggestions=e.suggestions or [],
            )
            for e in session.evaluations
        ]
        report = await _final_report(session, evaluations, candidate, gateway)
        session.report = report.model_dump()
        session.status = "completed"
        _add_message(
            session,
            "assistant",
            (
                "That's all the questions I had. Thank you for your time today, I enjoyed the conversation. "
                f"Your report is ready: average score **{report.overall_performance:.0f}/100** ({report.readiness}), "
                "with strengths and next steps for each answer."
            ),
            {"kind": "summary"},
        )
        db.commit()
        db.refresh(session)

    return {
        "session": session_to_dict(session),
        "evaluation": evaluation.model_dump(),
        "next_question": session_to_dict(session)["current_question"],
        "completed": completed,
    }


@router.post("/{interview_id}/complete")
async def complete_interview(
    interview_id: int,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    session = db.get(InterviewSession, interview_id)
    if not session or session.user_id != user.id:
        raise HTTPException(404, "Interview session not found.")
    evaluations = [
        AnswerEvaluation(
            **{
                k: v
                for k, v in (e.scores or {}).items()
                if k
                in {
                    "technical_accuracy",
                    "conceptual_understanding",
                    "communication",
                    "problem_solving",
                    "relevance",
                    "completeness",
                    "overall",
                }
            },
            feedback=e.feedback,
            suggestions=e.suggestions or [],
        )
        for e in session.evaluations
    ]
    report = await _final_report(session, evaluations, None, gateway)
    session.report = report.model_dump()
    session.status = "completed"
    db.commit()
    db.refresh(session)
    return session_to_dict(session)


@router.get("")
def list_interviews(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = (
        db.query(InterviewSession)
        .filter(InterviewSession.user_id == user.id)
        .order_by(InterviewSession.created_at.desc(), InterviewSession.id.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": s.id,
            "role": s.role,
            "status": s.status,
            "kind": s.kind,
            "score": (s.report or {}).get("overall_performance", 0),
            "answered": (s.state or {}).get("answered", 0),
            "created_at": iso(s.created_at),
        }
        for s in rows
    ]


@router.get("/{interview_id}")
def get_interview(
    interview_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    session = db.get(InterviewSession, interview_id)
    if not session or session.user_id != user.id:
        raise HTTPException(404, "Interview session not found.")
    return session_to_dict(session)


@router.delete("/{interview_id}")
def delete_interview(
    interview_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    session = db.get(InterviewSession, interview_id)
    if not session or session.user_id != user.id:
        raise HTTPException(404, "Interview session not found.")
    db.delete(session)
    db.commit()
    return {"deleted": True, "id": interview_id}


@router.post("/for-job")
async def create_interview_for_job(
    payload: InterviewForJobRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    """Start a mock interview against a target-pool posting.

    The posting is mirrored into ``job_analyses`` and a compatibility report is
    persisted first, so the session links into history and analytics. Only the
    caller's pool jobs (or shared/demo postings) can be used.
    """
    from ..agents.compatibility_agent import CompatibilityAgent
    from ..database.models import JobAnalysis, JobPosting, ResumeProfile
    from ..schemas import CandidateProfile
    from ..services.posting_profile import build_job_profile

    posting = db.get(JobPosting, payload.job_id)
    if not posting or (posting.user_id is not None and posting.user_id != user.id):
        raise HTTPException(404, "Pool job not found.")

    resume = (
        db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == user.id)
        .filter(ResumeProfile.id == payload.resume_id)
        .first()
        if payload.resume_id
        else db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == user.id)
        .order_by(ResumeProfile.created_at.desc(), ResumeProfile.id.desc())
        .first()
    )
    if not resume:
        raise HTTPException(404, "Upload a resume first.")

    raw_profile = resume.profile or "{}"
    profile_dict = json.loads(raw_profile) if isinstance(raw_profile, str) else (raw_profile or {})
    try:
        candidate = CandidateProfile.model_validate(profile_dict)
    except Exception as exc:
        raise HTTPException(400, f"Resume profile could not be parsed: {exc}") from exc

    try:
        job_profile = build_job_profile(posting)
    except Exception as exc:
        raise HTTPException(422, f"That posting could not be parsed: {exc}") from exc

    report = CompatibilityAgent().analyze(candidate, job_profile, resume.raw_text or "")

    # Mirror the posting into job_analyses and persist the compatibility report.
    job_row = JobAnalysis(
        user_id=user.id,
        title=posting.title or job_profile.job_title,
        company=posting.company or job_profile.company,
        source_url=posting.url or "",
        raw_text=(posting.raw_text or "")[:40000],
        profile=job_profile.model_dump(),
        provider="pool",
    )
    db.add(job_row)
    db.flush()
    record = CompatibilityReport(
        user_id=user.id,
        resume_id=resume.id,
        job_id=job_row.id,
        overall_score=report.overall_score,
        report=report.model_dump(),
    )
    db.add(record)
    db.flush()

    session, warning = await _start_session(
        db,
        user,
        record,
        candidate,
        job_profile,
        report,
        gateway,
        posting.title or job_profile.job_title,
        "mock",
        payload.question_limit,
        "",
    )
    return {
        **session_to_dict(session),
        "warning": warning,
        "compatibility_score": report.overall_score,
        "job": {"title": posting.title, "company": posting.company, "url": posting.url},
    }
