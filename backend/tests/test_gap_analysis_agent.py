"""Tests for the LLM-personalized gap analysis agent and its fallbacks."""
from __future__ import annotations

import json

import pytest

from app.agents.compatibility_agent import CompatibilityAgent
from app.agents.gap_analysis_agent import GapAnalysisAgent
from app.gateway.gateway_manager import AllProvidersFailed
from app.schemas import GatewayResponse
from app.services.job_parser import heuristic_job_profile
from app.services.resume_parser import heuristic_resume_profile
from app.services.roadmap_service import generate_roadmap

from tests.conftest import JOB_TEXT, RESUME_TEXT


class FakeGateway:
    """Minimal gateway stand-in: returns a canned JSON body or fails."""

    def __init__(self, payload: dict | None = None, error: Exception | None = None):
        self.payload = payload
        self.error = error

    def llm_available(self, agent: str = "") -> bool:
        return True

    async def generate(self, request, agent: str = "") -> GatewayResponse:
        if self.error is not None:
            raise self.error
        return GatewayResponse(
            content=json.dumps(self.payload or {}),
            provider="fake",
            model="fake-model",
        )


class NoLLMGateway(FakeGateway):
    def llm_available(self, agent: str = "") -> bool:
        return False


def _compatibility_report():
    """Build a report with real gaps without touching the database."""
    candidate = heuristic_resume_profile(RESUME_TEXT)
    job = heuristic_job_profile(JOB_TEXT)
    return CompatibilityAgent().analyze(candidate, job)


@pytest.mark.asyncio
async def test_heuristic_mode_returns_the_deterministic_roadmap():
    report = _compatibility_report()
    gap, provider, error = await GapAnalysisAgent(NoLLMGateway()).analyze(report)
    assert provider == "heuristic"
    assert error == ""
    assert gap.learning_roadmap
    assert gap.priority_skills == [step.skill for step in gap.learning_roadmap]


@pytest.mark.asyncio
async def test_provider_failure_falls_back_to_the_deterministic_roadmap():
    report = _compatibility_report()
    gateway = FakeGateway(error=AllProvidersFailed(["fake: connection refused"]))
    gap, provider, error = await GapAnalysisAgent(gateway).analyze(report)
    # A failed provider must not break roadmap generation.
    assert provider == "heuristic"
    assert error
    assert gap.learning_roadmap
    assert gap.priority_skills


@pytest.mark.asyncio
async def test_llm_content_is_merged_onto_the_deterministic_skills():
    report = _compatibility_report()
    baseline_skills = [step.skill for step in generate_roadmap(report).learning_roadmap]
    assert baseline_skills

    llm_payload = {
        "summary": "A focused plan.",
        "priority_skills": baseline_skills[:1],
        "learning_roadmap": [
            {
                "order": 1,
                "skill": baseline_skills[0],
                "title": f"Master {baseline_skills[0]}",
                "description": "Build one small artefact.",
                "study_topics": ["topic a", "topic b"],
                "practice_project": "Ship a small service.",
                "estimated_hours": 12,
                "priority": "high",
            },
            # A skill that is not a real gap must be dropped.
            {
                "order": 2,
                "skill": "quantum computing",
                "title": "Learn quantum computing",
                "description": "Nope.",
                "study_topics": ["qubits"],
                "practice_project": "None.",
                "estimated_hours": 99,
                "priority": "high",
            },
        ],
        "recommended_projects": [],
        "study_topics": [],
        "preparation_plan": ["Week 1: foundations."],
        "total_estimated_hours": 0,
    }
    gap, provider, error = await GapAnalysisAgent(FakeGateway(llm_payload)).analyze(report)

    assert provider == "fake"
    assert error == ""
    # The LLM wording is used for the skill it covered.
    assert gap.learning_roadmap[0].title == f"Master {baseline_skills[0]}"
    assert gap.learning_roadmap[0].practice_project == "Ship a small service."
    # Invented skills never enter the roadmap.
    assert "quantum computing" not in [step.skill for step in gap.learning_roadmap]
    # Every real gap is still covered, in the deterministic order.
    assert [step.skill for step in gap.learning_roadmap] == baseline_skills
    assert gap.priority_skills == baseline_skills
    assert [step.order for step in gap.learning_roadmap] == list(
        range(1, len(gap.learning_roadmap) + 1)
    )
    assert gap.total_estimated_hours > 0
