"""Voice for the mock interview: Kyutai Pocket TTS, running locally on the CPU.

Speech recognition for the candidate's answers runs in the browser (Web Speech
API), so no audio is uploaded here. If ``pocket-tts`` is not installed these
endpoints report ``available: false`` and the frontend falls back to the
browser's own speech synthesis.
"""
from __future__ import annotations

import io
import re
import threading
import wave
from functools import lru_cache
from importlib.util import find_spec

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .deps import get_current_user

router = APIRouter(prefix="/api/voice", tags=["voice"])

# Built-in English voices whose recordings are CC0 or CC BY 4.0 (see kyutai/tts-voices).
# Alba comes from a casual, conversational recording, so she sounds the most like a real
# interviewer and is the default. Marius and Javert are natural male alternatives; the rest
# are read-speech voices. Non-commercial voices (jean, cosette) are left out on purpose.
VOICE_LABELS = {
    "alba": "Alba · warm and conversational",
    "marius": "Marius · calm",
    "javert": "Javert · deep and steady",
    "jane": "Jane",
    "anna": "Anna",
    "eve": "Eve",
    "michael": "Michael",
    "george": "George",
    "paul": "Paul",
}
VOICES = tuple(VOICE_LABELS)
DEFAULT_VOICE = "alba"
# shortcut: one global lock, one synthesis at a time; use a worker pool if many users interview at once.
_lock = threading.Lock()


def _available() -> bool:
    return find_spec("pocket_tts") is not None


@lru_cache(maxsize=1)
def _model():
    from pocket_tts import TTSModel

    return TTSModel.load_model()


@lru_cache(maxsize=len(VOICES))
def _voice_state(name: str):
    return _model().get_state_for_audio_prompt(name)


def _synthesize(text: str, voice: str) -> bytes:
    with _lock:
        model = _model()
        samples = model.generate_audio(_voice_state(voice), text).numpy()
    pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(model.sample_rate)
        out.writeframes(pcm.tobytes())
    return buf.getvalue()


@router.get("/voices")
def list_voices(user=Depends(get_current_user)):
    ok = _available()
    return {
        "available": ok,
        "default": DEFAULT_VOICE if ok else "",
        "voices": [{"name": v, "label": VOICE_LABELS[v], "locale": "en"} for v in VOICES] if ok else [],
    }


def _warm(voice: str) -> None:
    try:
        with _lock:
            _voice_state(voice)
    except Exception:  # a failed warm-up only means the first sentence is slower
        pass


@router.post("/warmup")
def warmup(voice: str = DEFAULT_VOICE, user=Depends(get_current_user)):
    """Load the model and the voice in the background so the interviewer's first line is quick."""
    if not _available():
        return {"available": False}
    name = voice if voice in VOICES else DEFAULT_VOICE
    threading.Thread(target=_warm, args=(name,), daemon=True).start()
    return {"available": True, "voice": name}


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    voice: str = ""


@router.post("/tts")
def tts(payload: TTSRequest, user=Depends(get_current_user)):
    if not _available():
        raise HTTPException(501, "Text-to-speech is not installed on this server.")
    text = re.sub(r"\*\*|[`#>_]", "", payload.text).strip()
    if not text:
        raise HTTPException(400, "Nothing to speak.")
    voice = payload.voice if payload.voice in VOICES else DEFAULT_VOICE
    try:
        audio = _synthesize(text, voice)
    except Exception as exc:  # model download or inference failure: browser voice takes over
        raise HTTPException(503, f"Speech synthesis failed: {str(exc)[:200]}")
    return Response(content=audio, media_type="audio/wav", headers={"X-Voice": voice, "Cache-Control": "no-store"})
