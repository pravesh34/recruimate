"""Agent 4 — LLM-personalized learning roadmap and project design."""
from __future__ import annotations

import logging

from ..gateway import GatewayManager
from ..schemas import CompatibilityReport, GapAnalysisReport
from ..services.roadmap_service import generate_roadmap
from .base import BaseAgent

logger = logging.getLogger("recruimate.gap_analysis")


class GapAnalysisAgent(BaseAgent):
    name = "gap_analysis_agent"
    label = "Skill Gap Analysis"

    def __init__(self, gateway: GatewayManager):
        super().__init__(gateway)

    async def analyze(
        self, compatibility: CompatibilityReport, limit: int = 8
    ) -> tuple[GapAnalysisReport, str, str]:
        """Return (roadmap, provider_used, error_message).

        The deterministic roadmap is always the baseline. When an LLM is
        configured its per-skill content is merged on top of that baseline, so
        a failed or unusable provider call degrades to a usable roadmap
        instead of an error.
        """
        baseline = generate_roadmap(compatibility, limit=limit)
        if not self.llm_enabled:
            return baseline, "heuristic", ""

        prompt = (
            "Create a practical, personalized learning roadmap for this job compatibility report. "
            "Use only the supplied skill gaps; do not invent candidate experience or claim completed work. "
            "For every priority skill, give focused topics, a buildable project with concrete milestones, "
            "and a realistic hour estimate. Projects should demonstrate the skill in a portfolio. "
            "Make the preparation plan sequenced and specific. Do not invent URLs or named courses. "
            "Write each step's title and description in your own words: say what to learn, why this job "
            "needs it, and how it builds on skills the candidate already has (from the matched skills). "
            "Never use generic phrasing like 'Strengthen X' or 'Close the high-priority gap in X'; the "
            "deterministic roadmap below only fixes the order and hour budget. "
            "Return every field in the requested JSON schema.\n\n"
            f"Compatibility report:\n{compatibility.model_dump_json()}\n\n"
            f"Prioritized skills and deterministic hour estimate:\n{baseline.model_dump_json()}\n\n"
            f"Limit the roadmap to {max(1, min(limit, 12))} skills. Keep project ideas feasible for one person."
        )
        generated, provider, error = await self._generate(
            prompt, GapAnalysisReport,
            system="You are a practical career coach. Return valid JSON only.",
            temperature=0.35,
            max_tokens=4000,
        )
        if generated is None:
            logger.warning("%s: using the deterministic roadmap: %s", self.name, error)
            return baseline, "heuristic", error or "The LLM did not return a valid personalized roadmap."

        # The deterministic ordering decides what the candidate studies first.
        # Skills the LLM invented, or that are not real gaps, are dropped.
        by_skill = {step.skill.lower(): step for step in generated.learning_roadmap}
        merged = [
            by_skill.get(step.skill.lower()) or step
            for step in baseline.learning_roadmap
        ][:limit]
        if not merged:
            logger.warning("%s: LLM roadmap was unusable; using the deterministic roadmap", self.name)
            return baseline, "heuristic", "The LLM roadmap could not be mapped onto the skill gaps."

        for index, step in enumerate(merged, start=1):
            step.order = index
        generated.learning_roadmap = merged
        generated.priority_skills = [step.skill for step in merged]
        generated.summary = generated.summary.strip() or baseline.summary
        generated.preparation_plan = generated.preparation_plan or baseline.preparation_plan
        generated.study_topics = list(dict.fromkeys(
            topic.strip() for step in merged for topic in step.study_topics if topic.strip()
        ))[:24]
        generated.recommended_projects = list(dict.fromkeys(
            [step.practice_project.strip() for step in merged if step.practice_project.strip()]
            + [project.strip() for project in generated.recommended_projects if project.strip()]
        ))[:8]
        generated.total_estimated_hours = round(sum(max(0, step.estimated_hours) for step in merged), 1)
        return generated, provider, ""
