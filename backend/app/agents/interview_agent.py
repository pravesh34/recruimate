"""Agent 5 — Interview Preparation and mock-interview evaluation."""
from __future__ import annotations

from pydantic import BaseModel, Field

from ..prompts import EVALUATE_SYSTEM, EVALUATE_USER, QUESTIONS_SYSTEM, QUESTIONS_USER
from ..schemas import (
    AnswerEvaluation,
    CandidateProfile,
    CompatibilityReport,
    InterviewQuestion,
    InterviewReport,
    JobProfile,
    QuestionBank,
)
from ..services.interview_service import evaluate_answer, generate_question_bank
from .base import BaseAgent

# Words that mean the model slipped into coaching mid-interview. A live interviewer only
# acknowledges the answer; the advice is kept for the report.
_COACHING_MARKERS = (
    "you should", "try to", "next time", "make sure", "consider ", "it would be better",
    "you could have", "you missed", "missing", "improve", "stronger", "/100", "score",
)


def _interviewer_reply(reply: str, fallback: str) -> str:
    reply = " ".join((reply or "").split())
    lowered = reply.lower()
    if not reply or len(reply) > 260 or "?" in reply or any(m in lowered for m in _COACHING_MARKERS):
        return fallback
    return reply


class InterviewAgent(BaseAgent):
    name = "interview_agent"
    label = "Interview Preparation"

    async def build_question_bank(
        self,
        candidate: CandidateProfile | None,
        job: JobProfile,
        compatibility: CompatibilityReport | None = None,
        limit: int = 14,
    ) -> tuple[QuestionBank, str, str]:
        baseline = generate_question_bank(candidate, job, compatibility, limit=limit)
        if not self.llm_enabled:
            return baseline, "heuristic", ""
        gaps = ""
        if compatibility:
            gaps = ", ".join(
                m.skill for m in compatibility.missing_skills + compatibility.partially_matched_skills
            )
        prompt = QUESTIONS_USER.format(
            count=max(5, min(limit, 14)),
            job_title=job.job_title,
            role_category=job.role_category,
            required_skills=", ".join(job.required_skills[:15]),
            preferred_skills=", ".join(job.preferred_skills[:10]),
            responsibilities="; ".join(job.responsibilities[:6]),
            candidate_skills=", ".join((candidate.skills if candidate else [])[:20]),
            projects="; ".join(
                f"{p.name} ({', '.join(p.technologies[:4])})" for p in (candidate.projects if candidate else [])[:4]
            ),
            gaps=gaps,
        )
        llm_bank, provider, error = await self._generate(
            prompt, QuestionBank, system=QUESTIONS_SYSTEM, temperature=0.4, max_tokens=3000
        )
        if not llm_bank or len(llm_bank.questions) < min(5, limit):
            return baseline, provider, error
        # Re-number ids to keep the mock state machine stable.
        for i, question in enumerate(llm_bank.questions, start=1):
            question.id = f"q{i}"
        return llm_bank, provider, error

    async def evaluate(
        self,
        question: InterviewQuestion,
        answer: str,
        candidate: CandidateProfile | None = None,
        *,
        follow_up_to: str = "",
    ) -> tuple[AnswerEvaluation, str]:
        baseline = evaluate_answer(question, answer, candidate)
        if not self.llm_enabled or not answer.strip():
            return baseline, "heuristic"
        question_text = question.question
        expected = "; ".join(question.expected_points)
        if follow_up_to:
            question_text = (
                f"{question.question}\n(This is a follow-up to the earlier question: \"{follow_up_to}\". "
                "Judge the answer ONLY against this follow-up, not the earlier question.)"
            )
            expected = expected or "A direct, specific answer to the follow-up question"
        prompt = EVALUATE_USER.format(
            question=question_text,
            expected_points=expected,
            answer=answer[:6000],
        )
        llm_eval, provider, _ = await self._generate(
            prompt, AnswerEvaluation, system=EVALUATE_SYSTEM, temperature=0.1, max_tokens=1800
        )
        if not llm_eval:
            return baseline, provider
        if follow_up_to:
            # The keyword baseline has no expected points for a follow-up, so it
            # cannot judge it; use the LLM scores and only recompute the overall.
            llm_eval.overall = self._weighted(llm_eval)
            llm_eval.suggestions = llm_eval.suggestions or baseline.suggestions
            llm_eval.feedback = llm_eval.feedback or baseline.feedback
            llm_eval.reply = _interviewer_reply(llm_eval.reply, baseline.reply)
            return llm_eval, provider
        # Blend deterministically computed dimensions with the LLM judgement, and
        # always recompute the weighted overall so it cannot be arbitrary.
        for dimension in (
            "technical_accuracy",
            "conceptual_understanding",
            "communication",
            "problem_solving",
            "relevance",
            "completeness",
        ):
            llm_value = float(getattr(llm_eval, dimension) or 0)
            base_value = float(getattr(baseline, dimension) or 0)
            setattr(llm_eval, dimension, round(0.6 * llm_value + 0.4 * base_value, 1))
        llm_eval.overall = self._weighted(llm_eval)
        if not llm_eval.suggestions:
            llm_eval.suggestions = baseline.suggestions
        if not llm_eval.feedback:
            llm_eval.feedback = baseline.feedback
        llm_eval.reply = _interviewer_reply(llm_eval.reply, baseline.reply)
        return llm_eval, provider

    @staticmethod
    def _weighted(ev: AnswerEvaluation) -> float:
        return round(
            ev.technical_accuracy * 0.25
            + ev.conceptual_understanding * 0.20
            + ev.communication * 0.15
            + ev.problem_solving * 0.15
            + ev.relevance * 0.15
            + ev.completeness * 0.10,
            1,
        )

    async def debrief(self, role: str, transcript: list[dict], report: InterviewReport) -> InterviewReport:
        """Replace the template wording of a final report with a debrief grounded in the answers.

        The overall score and readiness stay the deterministic averages.
        """
        if not self.llm_enabled:
            return report
        lines = []
        for i, item in enumerate(transcript, start=1):
            lines.append(
                f"Q{i}: {item['question']}\nAnswer: {item['answer']}\n"
                f"Score: {item['score']}/100. Evaluator note: {item['feedback']}"
            )
        prompt = (
            f"Write the debrief for a mock interview for the role '{role}'. Average score: "
            f"{report.overall_performance:.0f}/100 ({report.readiness}).\n\n"
            + "\n\n".join(lines)[:14000]
            + "\n\nReturn JSON with keys: summary (3-4 sentences, specific to these answers), "
            "strengths (2-4 items, each citing a concrete answer), improvement_areas (2-4 items, "
            "each naming what was missing in a specific answer), recommendations (3-5 concrete "
            "practice actions for the next week). Only use what is in the transcript."
        )
        generated, _, _ = await self._generate(
            prompt, _Debrief, system=(
                "You are a kind, honest and specific interview coach writing the debrief after the "
                "interview. Be encouraging and constructive, never harsh. Return JSON only."
            ),
            temperature=0.3, max_tokens=1500,
        )
        if generated is None or not generated.summary.strip():
            return report
        report.summary = generated.summary.strip()
        report.strengths = [x for x in generated.strengths if x.strip()][:4] or report.strengths
        report.improvement_areas = [x for x in generated.improvement_areas if x.strip()][:4] or report.improvement_areas
        report.recommendations = [x for x in generated.recommendations if x.strip()][:5] or report.recommendations
        return report


class _Debrief(BaseModel):
    summary: str = ""
    strengths: list[str] = Field(default_factory=list)
    improvement_areas: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
