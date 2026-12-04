"""Pydantic schemas used by agents, the gateway and the API."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------- resume / job
class EducationItem(BaseModel):
    institution: str = ""
    degree: str = ""
    field: str = ""
    start_year: str = ""
    end_year: str = ""
    details: str = ""


class ExperienceItem(BaseModel):
    company: str = ""
    title: str = ""
    start: str = ""
    end: str = ""
    description: str = ""
    highlights: list[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    name: str = ""
    description: str = ""
    technologies: list[str] = Field(default_factory=list)


class CandidateProfile(BaseModel):
    name: str = ""
    headline: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    resume_strengths: list[str] = Field(default_factory=list)
    resume_weaknesses: list[str] = Field(default_factory=list)
    improvement_suggestions: list[str] = Field(default_factory=list)
    unknown_fields: list[str] = Field(default_factory=list)
    years_experience: float = 0.0


class JobProfile(BaseModel):
    job_title: str = ""
    company: str = ""
    location: str = ""
    employment_type: str = ""
    role_category: str = "general"
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    experience_requirements: list[str] = Field(default_factory=list)
    education_requirements: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    behavioural_expectations: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    min_years_experience: float = 0.0


# ---------------------------------------------------------------- compatibility
class SkillMatch(BaseModel):
    skill: str = ""
    matched_with: str = ""
    similarity: float = 0.0
    status: Literal["matched", "partial", "missing"] = "missing"
    evidence: str = ""


class CategoryScore(BaseModel):
    name: str
    score: float
    weight: float
    weighted: float
    explanation: str


class CompatibilityReport(BaseModel):
    overall_score: float
    verdict: str
    category_scores: list[CategoryScore]
    matched_skills: list[SkillMatch] = Field(default_factory=list)
    partially_matched_skills: list[SkillMatch] = Field(default_factory=list)
    missing_skills: list[SkillMatch] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    explanation: str = ""
    strengths: list[str] = Field(default_factory=list)
    concerns: list[str] = Field(default_factory=list)
    method: str = "deterministic+embeddings"


# ---------------------------------------------------------------- gap analysis
class RoadmapStep(BaseModel):
    order: int = 1
    skill: str = ""
    title: str = ""
    description: str = ""
    study_topics: list[str] = Field(default_factory=list)
    practice_project: str = ""
    estimated_hours: float = 2.0
    priority: Literal["high", "medium", "low"] = "medium"
    resources: list[str] = Field(default_factory=list)

    @field_validator("practice_project", "title", "description", mode="before")
    @classmethod
    def _text_field(cls, value):
        """LLMs sometimes return {"name": ..., "description": ...} for a text field."""
        if isinstance(value, dict):
            name = value.get("name") or value.get("title") or ""
            detail = value.get("description") or value.get("summary") or ""
            milestones = value.get("milestones") or value.get("steps") or []
            text = f"{name}: {detail}".strip(": ") if detail else str(name)
            if isinstance(milestones, list) and milestones:
                text += " Milestones: " + "; ".join(str(m) for m in milestones[:5])
            return text.strip()
        if isinstance(value, list):
            return "; ".join(str(v) for v in value)
        return "" if value is None else str(value)

    @field_validator("study_topics", "resources", mode="before")
    @classmethod
    def _text_list(cls, value):
        if isinstance(value, str):
            return [value]
        out = []
        for item in value or []:
            if isinstance(item, dict):
                item = item.get("name") or item.get("topic") or item.get("title") or ""
            if isinstance(item, (str, int, float)) and str(item).strip():
                out.append(str(item).strip())
        return out

    @field_validator("priority", mode="before")
    @classmethod
    def _norm_priority(cls, value):
        v = str(value or "medium").lower()
        return v if v in {"high", "medium", "low"} else "medium"

    @field_validator("estimated_hours", mode="before")
    @classmethod
    def _hours(cls, value):
        if isinstance(value, str):
            import re as _re

            m = _re.search(r"\d+(\.\d+)?", value)
            return float(m.group()) if m else 2.0
        return value


class GapAnalysisReport(BaseModel):
    summary: str = ""
    priority_skills: list[str] = Field(default_factory=list)
    learning_roadmap: list[RoadmapStep] = Field(default_factory=list)
    recommended_projects: list[str] = Field(default_factory=list)
    study_topics: list[str] = Field(default_factory=list)
    preparation_plan: list[str] = Field(default_factory=list)
    total_estimated_hours: float = 0.0


# ---------------------------------------------------------------- interview prep
QuestionType = Literal["technical", "project", "hr", "behavioural", "problem_solving"]


class InterviewQuestion(BaseModel):
    id: str = ""
    type: QuestionType = "technical"
    question: str = ""
    why_asked: str = ""
    expected_points: list[str] = Field(default_factory=list)
    follow_ups: list[str] = Field(default_factory=list)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    related_skill: str = ""

    @field_validator("expected_points", "follow_ups", mode="before")
    @classmethod
    def _flatten_points(cls, value):
        """LLMs sometimes nest lists or emit objects; keep only readable strings."""
        if isinstance(value, str):
            return [value]
        out: list[str] = []
        for item in value or []:
            if isinstance(item, str):
                out.append(item)
            elif isinstance(item, list) and item and isinstance(item[0], str):
                out.append(item[0])
            elif isinstance(item, dict):
                text = item.get("point") or item.get("text") or item.get("question")
                if isinstance(text, str):
                    out.append(text)
        return out

    @field_validator("type", mode="before")
    @classmethod
    def _norm_type(cls, value):
        v = str(value or "technical").lower().replace("-", "_").replace(" ", "_")
        v = {"behavioral": "behavioural", "problem": "problem_solving", "coding": "problem_solving"}.get(v, v)
        return v if v in {"technical", "project", "hr", "behavioural", "problem_solving"} else "technical"

    @field_validator("difficulty", mode="before")
    @classmethod
    def _norm_difficulty(cls, value):
        v = str(value or "medium").lower()
        return v if v in {"easy", "medium", "hard"} else "medium"


class QuestionBank(BaseModel):
    questions: list[InterviewQuestion] = Field(default_factory=list)


class AnswerEvaluation(BaseModel):
    technical_accuracy: float = 0
    conceptual_understanding: float = 0
    communication: float = 0
    problem_solving: float = 0
    relevance: float = 0
    completeness: float = 0
    overall: float = 0
    feedback: str = ""
    suggestions: list[str] = Field(default_factory=list)
    follow_up: str = ""
    reply: str = ""  # what the interviewer says back to the candidate


class InterviewReport(BaseModel):
    overall_performance: float = 0
    readiness: str = ""
    summary: str = ""
    strengths: list[str] = Field(default_factory=list)
    improvement_areas: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    answered_questions: int = 0


# ---------------------------------------------------------------- gateway
class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class GatewayRequest(BaseModel):
    messages: list[ChatMessage]
    model: str | None = None
    temperature: float = 0.3
    max_tokens: int = 1500
    json_mode: bool = False
    agent: str = "supervisor"


class GatewayResponse(BaseModel):
    content: str
    provider: str
    model: str
    latency_ms: float = 0.0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    raw: dict[str, Any] | None = None


class ProviderHealth(BaseModel):
    provider: str
    configured: bool
    healthy: bool
    detail: str = ""
    latency_ms: float = 0.0
    model: str = ""


class ProviderInfo(BaseModel):
    provider: str
    label: str
    enabled: bool
    configured: bool
    base_url: str = ""
    model: str = ""
    is_paid: bool = False
    api_key_set: bool = False
    api_key_hint: str = ""
    health: ProviderHealth | None = None
    models: list[str] = Field(default_factory=list)
    note: str = ""


class ProviderConfigurationUpdate(BaseModel):
    provider: str
    enabled: bool | None = None
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, ge=64, le=32000)
    is_paid: bool | None = None
    agent_overrides: dict[str, dict[str, str]] | None = None


# ---------------------------------------------------------------- chatbot helper
class ChatbotReply(BaseModel):
    content: str = ""
    can_answer: bool = True
    disclaimer: str = "Preparation support only — not a hiring decision."
