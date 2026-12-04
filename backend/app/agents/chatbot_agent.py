"""Agent 6 — RecruiMate chatbot helper.

A small, guarded conversational helper that floats on top of the app. It knows
about RecruiMate (what it does, what it does not do, privacy rules) and can
answer general career questions. It never touches the candidate's resume, job
pool or any other personal data unless the user explicitly shares it in chat,
and it refuses to act as a recruiter ATS or contact employers on the user's
behalf.
"""
from __future__ import annotations

from ..prompts import CHATBOT_SYSTEM
from ..schemas import ChatbotReply
from .base import BaseAgent


class ChatbotAgent(BaseAgent):
    name = "chatbot"
    label = "RecruiMate helper"

    SYSTEM_PROMPT = CHATBOT_SYSTEM

    async def reply(
        self, message: str, history: list[dict] | None = None, *, context: str = ""
    ) -> tuple[ChatbotReply, str]:
        """Return (reply, provider). Falls back to a canned local answer offline."""
        history = history or []
        import datetime as _dt

        system = self.SYSTEM_PROMPT + f"\nToday's date is {_dt.date.today().strftime('%d %B %Y')}."
        if context:
            system += (
                "\n\nThe user turned on 'Use my data'. Their own RecruiMate data (read-only summary):\n"
                + context
                + "\nUse it to give specific, personal answers. Do not invent anything beyond it."
            )
        messages = [{"role": "system", "content": system}]
        for turn in history[-8:]:
            role = turn.get("role")
            content = turn.get("content", "")
            if role in {"user", "assistant"} and content:
                messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": message})

        if not self.llm_enabled:
            return self._local_fallback(message), "heuristic"

        from ..schemas import GatewayRequest

        request = GatewayRequest(
            messages=messages,
            temperature=0.4,
            max_tokens=1200,
            json_mode=True,
            agent=self.name,
        )
        try:
            response = await self.gateway.generate(request, agent=self.name)
        except Exception:
            return self._local_fallback(message), "heuristic"

        try:
            from ..gateway.base import extract_json

            data = extract_json(response.content)
            reply = ChatbotReply.model_validate(data)
        except Exception:
            # The model answered in prose instead of JSON: use the prose.
            text = (response.content or "").strip()
            if not text:
                return self._local_fallback(message), response.provider
            reply = ChatbotReply(content=text[:4000])

        if not reply.content or not reply.content.strip():
            return self._local_fallback(message), response.provider
        return reply, response.provider

    @staticmethod
    def _local_fallback(message: str) -> ChatbotReply:
        lower = message.lower()
        if any(k in lower for k in ("contact employers", "apply for me", "submit applications", "can you apply")):
            content = "No. RecruiMate helps you prepare and track your search, but it does not submit applications or contact employers."
        elif any(k in lower for k in ("what is this", "what does this app do", "what can you do", "what can recruimate", "about")):
            content = (
                "RecruiMate is a candidate-side AI career coach. You upload a resume, compare it with a real "
                "job description, see exactly which skills are missing, get a learning roadmap, and practise a "
                "scored mock interview. It runs offline with no API key, and it never submits applications or "
                "contacts employers on your behalf."
            )
        elif any(k in lower for k in ("privacy", "data", "where is my", "stored", "delete")):
            content = (
                "Your resume and analyses are stored in a local SQLite database on your machine. Uploaded files "
                "live under backend/data/uploads with restrictive permissions. API keys are stored server-side "
                "and are never placed in the browser. You can delete everything at any time from Settings → Danger "
                "zone, or via DELETE /api/account/data."
            )
        elif any(k in lower for k in ("offline", "no key", "no api", "no provider")):
            content = (
                "Yes. RecruiMate starts in heuristic mode with no API keys. Resume parsing, compatibility "
                "scoring, skill-gap roadmaps and basic mock interviews all work offline. Connect an LLM provider "
                "in Settings for richer answers."
            )
        elif any(k in lower for k in ("how do i", "how to", "start", "first", "get started")):
            content = (
                "A good first run: upload your resume on the Resume analysis page, paste a job description on the "
                "Job compatibility page, read the explainable score and evidence, then follow the skill-gap "
                "roadmap and finish a mock interview."
            )
        elif any(k in lower for k in ("score", "compatibility", "match")):
            content = (
                "Compatibility is deterministic and explainable: skills 40%, experience 25%, projects 20%, "
                "education 10% and certifications 5%. Every number carries evidence, and the report separates "
                "matched, partially matched and missing skills. It is preparation feedback, not a hiring decision."
            )
        elif any(k in lower for k in ("interview", "career", "resume", "job search")):
            content = "I can help with general career preparation. RecruiMate also has focused pages for resume feedback, job matching, skill roadmaps and mock interviews."
        else:
            content = (
                "I'm the RecruiMate helper. I can explain what the app does, how scores are computed, how your data "
                "is handled, and how to get started. For deep, personalised advice, use the Resume analysis, Job "
                "compatibility, Skill gap and Mock interview pages — they work on your own data."
            )
        return ChatbotReply(
            content=content,
            can_answer=True,
            disclaimer="Preparation support only — not a hiring decision.",
        )
