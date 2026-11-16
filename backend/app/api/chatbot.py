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


@router.post("/reply")
async def chatbot_reply(
    payload: ChatbotRequest,
    db: Session = Depends(get_db),
    gateway: GatewayManager = Depends(get_gateway),
    user=Depends(get_current_user),
):
    agent = ChatbotAgent(gateway)
    try:
        reply, provider = await agent.reply(payload.message, payload.history)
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
            "Answer privacy and offline questions",
            "Give general interview and career prep tips",
        ],
        "boundaries": [
            "I never see your resume or job pool unless you paste it in chat.",
            "I never submit applications or contact employers.",
            "I refuse off-topic, harmful or NSFW questions.",
        ],
        "disclaimer": "Preparation support only — not a hiring decision.",
    }