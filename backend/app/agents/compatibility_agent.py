"""Agent 3 — Compatibility.

Two layers:

1. ``analyze`` — deterministic weights plus embedding similarity. Fast and
   reproducible; used for bulk ranking of a whole job pool.
2. ``review`` — an LLM recruiter pass over that report for a single job. It
   recognises equivalent skills the keyword match missed (only when the resume
   text backs them up), rewrites the explanation, strengths and concerns, and
   gives a holistic score that is blended 60/40 with the deterministic one so
   the number never drifts away from its evidence.
"""
from __future__ import annotations

from pydantic import BaseModel, Field

from ..gateway import GatewayManager
from ..schemas import CandidateProfile, CompatibilityReport, JobProfile, SkillMatch
from ..services.scoring_service import ScoringService
from .base import BaseAgent


class _UpgradedSkill(BaseModel):
    skill: str = ""
    evidence: str = ""


class _CompatibilityReview(BaseModel):
    holistic_score: float = Field(default=0, ge=0, le=100)
    explanation: str = ""
    strengths: list[str] = Field(default_factory=list)
    concerns: list[str] = Field(default_factory=list)
    equivalent_skills: list[_UpgradedSkill] = Field(default_factory=list)


REVIEW_SYSTEM = (
    "You are a senior technical recruiter reviewing an automated resume-to-job match. "
    "Be specific and honest. Never invent experience the resume does not show. Return JSON only."
)

REVIEW_USER = """Review this automated compatibility report.

JOB: {job_title} ({role_category})
Required skills: {required}
Preferred skills: {preferred}
Minimum years: {min_years}

CANDIDATE RESUME (truncated):
{resume}

AUTOMATED REPORT:
score {score}/100, verdict "{verdict}"
matched: {matched}
partial: {partial}
missing: {missing}

Return JSON with exactly these keys:
- "holistic_score": 0-100, your overall judgement of fit for this job
- "explanation": 3-4 sentences a candidate can act on
- "strengths": up to 4 short bullet strings
- "concerns": up to 4 short bullet strings
- "equivalent_skills": list of {{"skill": <a skill from the MISSING list>, "evidence": <short exact phrase copied from the resume>}}
  only for missing skills the resume clearly covers under another name. Leave empty if none."""


class CompatibilityAgent(BaseAgent):
    name = "compatibility_agent"
    label = "Compatibility"

    def __init__(self, gateway: GatewayManager | None = None, scoring: ScoringService | None = None):
        self.gateway = gateway
        self.scoring = scoring or ScoringService()
        if gateway is not None:
            super().__init__(gateway)

    @property
    def llm_enabled(self) -> bool:
        return self.gateway is not None and super().llm_enabled

    def analyze(
        self,
        candidate: CandidateProfile,
        job: JobProfile,
        resume_text: str = "",
        *,
        method_note: str = "",
    ) -> CompatibilityReport:
        return self.scoring.score(candidate, job, resume_text, method_note=method_note)

    async def analyze_reviewed(
        self, candidate: CandidateProfile, job: JobProfile, resume_text: str = ""
    ) -> tuple[CompatibilityReport, str]:
        """Deterministic report, then the LLM review when a provider is configured."""
        report = self.analyze(candidate, job, resume_text)
        return await self.review(report, candidate, job, resume_text)

    async def review(
        self,
        report: CompatibilityReport,
        candidate: CandidateProfile,
        job: JobProfile,
        resume_text: str = "",
    ) -> tuple[CompatibilityReport, str]:
        if not self.llm_enabled:
            return report, "deterministic"
        prompt = REVIEW_USER.format(
            job_title=job.job_title or "Unknown role",
            role_category=job.role_category or "general",
            required=", ".join(job.required_skills[:20]) or "n/a",
            preferred=", ".join(job.preferred_skills[:12]) or "n/a",
            min_years=job.min_years_experience or "not stated",
            resume=(resume_text or ", ".join(candidate.skills))[:5000],
            score=report.overall_score,
            verdict=report.verdict,
            matched=", ".join(m.skill for m in report.matched_skills) or "none",
            partial=", ".join(m.skill for m in report.partially_matched_skills) or "none",
            missing=", ".join(m.skill for m in report.missing_skills) or "none",
        )
        review, provider, _ = await self._generate(
            prompt, _CompatibilityReview, system=REVIEW_SYSTEM, temperature=0.2, max_tokens=1400
        )
        if review is None:
            return report, "deterministic"

        # Only accept an equivalence when its evidence really appears in the resume.
        haystack = (resume_text or "").lower()
        missing_by_name = {m.skill.lower(): m for m in report.missing_skills}
        upgraded: list[SkillMatch] = []
        for item in review.equivalent_skills:
            match = missing_by_name.pop(item.skill.strip().lower(), None)
            evidence = item.evidence.strip()
            if match and evidence and evidence.lower() in haystack:
                upgraded.append(
                    SkillMatch(
                        skill=match.skill,
                        matched_with=evidence[:80],
                        similarity=0.7,
                        status="partial",
                        evidence=f"LLM review: resume shows \"{evidence[:120]}\"",
                    )
                )
            elif match:
                missing_by_name[match.skill.lower()] = match
        if upgraded:
            report.partially_matched_skills = report.partially_matched_skills + upgraded
            report.missing_skills = [m for m in report.missing_skills if m.skill.lower() in missing_by_name]

        deterministic = report.overall_score
        report.overall_score = round(0.6 * deterministic + 0.4 * review.holistic_score, 1)
        if review.explanation.strip():
            report.explanation = review.explanation.strip()
        report.strengths = [s for s in review.strengths if s.strip()][:4] or report.strengths
        report.concerns = [c for c in review.concerns if c.strip()][:4] or report.concerns
        report.evidence = report.evidence + [
            f"Score blends deterministic {deterministic:.0f} (60%) with LLM recruiter review "
            f"{review.holistic_score:.0f} (40%) via {provider}."
        ]
        report.method = "deterministic+embeddings+llm-review"
        report.verdict = self.scoring.verdict(report.overall_score)
        return report, provider
