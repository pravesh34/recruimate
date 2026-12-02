"""Multi-agent routing, LLM-output hardening, voice and LinkedIn fallback."""
from __future__ import annotations

import asyncio
from dataclasses import replace

from app.agents.base import BaseAgent
from app.agents.compatibility_agent import CompatibilityAgent
from app.config import settings
from app.database.models import SessionLocal
from app.gateway import GatewayManager
from app.schemas import (
    CandidateProfile,
    GatewayResponse,
    InterviewQuestion,
    JobProfile,
    QuestionBank,
    RoadmapStep,
)
from app.services.linkedin_public import parse_posting


def _gateway_with(keys: dict[str, str]) -> GatewayManager:
    gw = GatewayManager(SessionLocal())
    gw.routing = {"default_provider": "heuristic", "agent_overrides": {}}  # ignore other tests' saved overrides
    for name, key in keys.items():
        gw.configs[name] = replace(gw.configs[name], api_key=key, enabled=True)
    return gw


def test_agent_routes_and_fallback(monkeypatch):
    monkeypatch.setattr(settings, "agent_routes", "chatbot=groq:fast-model,resume_agent=gemini")
    gw = _gateway_with({"groq": "g", "gemini": "m"})
    assert gw.resolve("chatbot")[0] == "groq"
    assert gw.resolve("chatbot")[1].model == "fast-model"
    assert gw.resolve("resume_agent")[0] == "gemini"
    # Only Gemini configured: the Groq-routed agent falls through to Gemini, not heuristics.
    gw = _gateway_with({"gemini": "m"})
    provider, cfg = gw.resolve("chatbot")
    assert provider == "gemini" and cfg.model != "fast-model"


def test_no_keys_means_heuristic():
    gw = _gateway_with({})
    assert not gw.llm_available("chatbot")


class _FakeGateway:
    def __init__(self, replies):
        self.replies = list(replies)
        self.requests = []

    def llm_available(self, agent):
        return True

    def resolve(self, agent):
        return ("groq", None)

    async def generate(self, request, agent):
        self.requests.append(request)
        return GatewayResponse(content=self.replies.pop(0), provider="groq", model="m", latency_ms=1)


def test_structured_output_is_repaired_once():
    agent = BaseAgent.__new__(BaseAgent)
    agent.name = "test"
    agent.gateway = _FakeGateway(['{"questions": "bad"}', '{"questions": [{"question": "Why?", "company": null}]}'])
    result, provider, error = asyncio.run(agent._generate("x", QuestionBank))
    assert result and result.questions[0].question == "Why?" and not error
    assert len(agent.gateway.requests) == 2
    assert agent.gateway.requests[1].messages[-1].role == "user"


def test_llm_shapes_are_coerced():
    q = InterviewQuestion.model_validate(
        {"question": "Q", "type": "Behavioral", "difficulty": "HARD?", "expected_points": [["a", "b"], "c", {"point": "d"}]}
    )
    assert q.type == "behavioural" and q.difficulty == "medium" and q.expected_points == ["a", "c", "d"]
    step = RoadmapStep.model_validate(
        {"practice_project": {"name": "Pipeline", "description": "CSV to SQL"}, "priority": "High", "estimated_hours": "6 hours"}
    )
    assert step.practice_project == "Pipeline: CSV to SQL" and step.priority == "high" and step.estimated_hours == 6.0


def test_compatibility_review_only_accepts_evidenced_skills():
    review = (
        '{"holistic_score": 80, "explanation": "Good fit.", "strengths": ["APIs"], "concerns": [],'
        ' "equivalent_skills": [{"skill": "Deep Learning", "evidence": "trained a CNN in PyTorch"},'
        ' {"skill": "Kubernetes", "evidence": "ran k8s clusters"}]}'
    )
    agent = CompatibilityAgent(_FakeGateway([review]))
    cand = CandidateProfile(skills=["Python", "PyTorch"])
    job = JobProfile(job_title="ML", required_skills=["Python", "Deep Learning", "Kubernetes"])
    text = "Python developer. Trained a CNN in PyTorch for image tagging."
    report, provider = asyncio.run(agent.analyze_reviewed(cand, job, text))
    missing = {m.skill for m in report.missing_skills}
    partial = {m.skill for m in report.partially_matched_skills}
    assert provider == "groq" and report.method.endswith("llm-review")
    assert "Kubernetes" in missing  # evidence not in the resume -> rejected
    assert "Deep Learning" in partial or "Deep Learning" not in missing
    assert report.explanation == "Good fit."


def test_linkedin_public_parser():
    page = (
        '<h2 class="top-card-layout__title x">ML Engineer</h2>'
        '<a class="topcard__org-name-link y">Acme</a>'
        '<span class="topcard__flavor topcard__flavor--bullet">Bengaluru</span>'
        '<div class="show-more-less-html__markup z"><p>Build NLP models.</p><ul><li>Python</li><li>PyTorch</li></ul></div>'
        '<span class="description__job-criteria-text a">Entry level</span>'
        '<span class="description__job-criteria-text a">Full-time</span>'
    )
    job = parse_posting(page, "123")
    assert job["title"] == "ML Engineer" and job["employer"] == "Acme" and job["location"] == "Bengaluru"
    assert "- PyTorch" in job["description"] and job["employment_type"] == "Full-time"
    assert job["source_url"].endswith("/123")


def test_chatbot_uses_own_data_toggle(client):
    off = client.post("/api/chatbot/reply", json={"message": "what can you do?", "use_my_data": False})
    assert off.status_code == 200 and off.json()["provider"] == "heuristic"


def test_voice_endpoints_respond(client):
    res = client.get("/api/voice/voices")
    assert res.status_code == 200 and "available" in res.json()
    tts = client.post("/api/voice/tts", json={"text": "Hello"})
    assert tts.status_code in (200, 501)
    if tts.status_code == 200:
        assert tts.headers["content-type"] == "audio/wav" and len(tts.content) > 1000


def test_per_agent_key_and_new_providers(monkeypatch):
    monkeypatch.setattr(settings, "agent_routes", "compatibility_agent=gemini,job_agent=nvidia")
    monkeypatch.setattr(settings, "agent_api_keys", "compatibility_agent=second-project-key")
    gw = _gateway_with({"gemini": "first-project-key", "nvidia": "nv"})
    assert gw.resolve("compatibility_agent")[1].api_key == "second-project-key"
    assert gw.resolve("resume_agent")[1].api_key != "second-project-key"
    provider, cfg = gw.resolve("job_agent")
    assert provider == "nvidia" and cfg.base_url.startswith("https://integrate.api.nvidia.com")
    assert gw.provider_instance("nvidia", cfg).name == "nvidia"
