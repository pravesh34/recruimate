"""Chatbot helper API — the floating widget on the frontend talks here."""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..agents.chatbot_agent import ChatbotAgent
from ..database.models import get_db
from ..gateway import GatewayManager
from .deps import get_current_user, get_gateway

logger = logging.getLogger("recruimate.chatbot")

router = APIRouter(prefix="/api/chatbot", tags=["chatbot"])


class ChatbotRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[dict] = Field(default_factory=list, max_length=20)
    # When true the helper sees a short summary of this user's own saved
    # resume, latest match, skill gaps and interview scores.
    use_my_data: bool = True


def _user_context(db: Session, user_id: int) -> str:
    """A compact, read-only summary of the signed-in user's own RecruiMate data."""
    from ..database.models import (
        CompatibilityReport,
        InterviewSession,
        JobAnalysis,
        JobPosting,
        ResumeProfile,
        SkillGapReport,
    )

    lines: list[str] = []
    resume = (
        db.query(ResumeProfile).filter_by(user_id=user_id).order_by(ResumeProfile.id.desc()).first()
    )
    if resume:
        prof = resume.profile or {}
        lines.append(
            f"Latest resume ({resume.filename or 'uploaded'}): "
            f"{prof.get('years_experience', 0)} yrs experience; skills: "
            + ", ".join((prof.get("skills") or [])[:25])
        )
        projects = [p.get("name", "") for p in (prof.get("projects") or [])[:5] if isinstance(p, dict)]
        if projects:
            lines.append("Projects: " + ", ".join(x for x in projects if x))
    compat = (
        db.query(CompatibilityReport)
        .filter_by(user_id=user_id)
        .order_by(CompatibilityReport.id.desc())
        .first()
    )
    if compat:
        job = db.get(JobAnalysis, compat.job_id)
        rep = compat.report or {}
        missing = [m.get("skill", "") for m in rep.get("missing_skills", [])[:10]]
        lines.append(
            f"Latest match: {(job.title if job else '') or 'a job'} scored {compat.overall_score:.0f}/100 "
            f"({rep.get('verdict', '')}). Missing skills: {', '.join(missing) or 'none'}."
        )
        gap = (
            db.query(SkillGapReport)
            .filter_by(user_id=user_id, compatibility_id=compat.id)
            .order_by(SkillGapReport.id.desc())
            .first()
        )
        if gap:
            lines.append("Roadmap priorities: " + ", ".join((gap.report or {}).get("priority_skills", [])[:8]))
    sessions = (
        db.query(InterviewSession)
        .filter_by(user_id=user_id, status="completed")
        .order_by(InterviewSession.id.desc())
        .limit(3)
        .all()
    )
    for sess in sessions:
        perf = (sess.report or {}).get("overall_performance")
        if perf is not None:
            lines.append(f"Mock interview for {sess.role or 'a role'}: {perf:.0f}/100")
    pool = db.query(JobPosting).filter_by(user_id=user_id).count()
    if pool:
        lines.append(f"Target job pool: {pool} saved postings.")
    return "\n".join(lines)


@router.post("/reply")
async def chatbot_reply(
    payload: ChatbotRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    agent = ChatbotAgent(gateway)
    try:
        context = _user_context(db, user.id) if payload.use_my_data else ""
        reply, provider = await agent.reply(payload.message, payload.history, context=context)
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("chatbot reply failed: %s", exc)
        raise HTTPException(500, "The helper could not answer. Try again in a moment.") from exc
    return {
        "reply": reply.model_dump(),
        "provider": provider,
    }


@router.get("/self")
def chatbot_self():
    """What the helper knows about itself, for the widget's intro card."""
    return {
        "name": "RecruiMate helper",
        "summary": (
            "A friendly assistant for the RecruiMate app. I can explain what it does, how scores are "
            "computed, how your data is handled, and how to get started — and I stay honest about limits."
        ),
        "capabilities": [
            "Explain every page and feature",
            "Walk through a first run",
            "Explain compatibility scoring and evidence",
            "Answer questions about your own resume, match score and roadmap",
            "Answer privacy and offline questions",
            "Give general interview and career prep tips",
        ],
        "boundaries": [
            "With 'Use my data' on, I see a short summary of your own resume, latest match, gaps and interview scores.",
            "I never submit applications or contact employers.",
            "I refuse off-topic, harmful or NSFW questions.",
        ],
        "disclaimer": "Preparation support only — not a hiring decision.",
    }