"""Voice for the mock interview: macOS text-to-speech through the `say` engine.

The interviewer's questions are spoken with a built-in macOS voice. Speech
recognition for the candidate's answers runs in the browser (Web Speech API)
after the user grants microphone permission, so no audio is uploaded here.
On a non-macOS host these endpoints report ``available: false`` and the
frontend falls back to the browser's own speech synthesis.
"""
from __future__ import annotations

import asyncio
import platform
import re
import shutil
import tempfile
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .deps import get_current_user

router = APIRouter(prefix="/api/voice", tags=["voice"])

PREFERRED = ["Samantha", "Ava", "Allison", "Daniel", "Karen", "Rishi", "Moira", "Tessa", "Alex"]
# Novelty voices make an interview sound like a joke.
NOVELTY = {
    "Albert", "Bad News", "Bahh", "Bells", "Boing", "Bubbles", "Cellos", "Good News", "Jester",
    "Organ", "Superstar", "Trinoids", "Whisper", "Wobble", "Zarvox", "Junior", "Ralph", "Kathy",
    "Fred", "Grandma", "Grandpa", "Rocko",
}
_LINE = re.compile(r"^(?P<name>.+?)\s+(?P<locale>[a-z]{2}_[A-Z]{2})\s+#")


def _available() -> bool:
    return platform.system() == "Darwin" and bool(shutil.which("say")) and bool(shutil.which("afconvert"))


@lru_cache(maxsize=1)
def _voices() -> tuple[dict, ...]:
    if not _available():
        return ()
    import subprocess

    out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True, timeout=10).stdout
    voices = []
    for line in out.splitlines():
        m = _LINE.match(line)
        if not m:
            continue
        name, locale = m["name"].strip(), m["locale"]
        if not locale.startswith("en_") or name.split(" (")[0] in NOVELTY:
            continue
        if any(v["name"] == name for v in voices):
            continue
        voices.append({"name": name, "locale": locale})
    return tuple(voices)


def _default_voice() -> str:
    names = [v["name"] for v in _voices()]
    for pref in PREFERRED:
        for name in names:
            if name == pref or name.startswith(pref + " ("):
                return name
    return names[0] if names else ""


@router.get("/voices")
def list_voices(user=Depends(get_current_user)):
    return {"available": _available(), "default": _default_voice(), "voices": list(_voices())}


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    voice: str = ""
    rate: int = Field(default=185, ge=120, le=260)  # words per minute


@router.post("/tts")
async def tts(payload: TTSRequest, user=Depends(get_current_user)):
    if not _available():
        raise HTTPException(501, "macOS text-to-speech is not available on this server.")
    names = {v["name"] for v in _voices()}
    voice = payload.voice if payload.voice in names else _default_voice()
    text = re.sub(r"\*\*|[`#>_]", "", payload.text).strip()
    if not text:
        raise HTTPException(400, "Nothing to speak.")
    with tempfile.TemporaryDirectory(prefix="rm-tts-") as tmp:
        src, aiff, wav = Path(tmp, "in.txt"), Path(tmp, "out.aiff"), Path(tmp, "out.wav")
        src.write_text(text, encoding="utf-8")  # read from file: no text ever reaches argv
        args = ["say", "-r", str(payload.rate), "-f", str(src), "-o", str(aiff)]
        if voice:
            args[1:1] = ["-v", voice]
        for cmd in (args, ["afconvert", "-f", "WAVE", "-d", "LEI16@22050", str(aiff), str(wav)]):
            proc = await asyncio.create_subprocess_exec(
                *cmd, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE
            )
            try:
                _, err = await asyncio.wait_for(proc.communicate(), timeout=30)
            except asyncio.TimeoutError:
                proc.kill()
                raise HTTPException(504, "Speech synthesis timed out.")
            if proc.returncode != 0:
                raise HTTPException(500, f"Speech synthesis failed: {err.decode()[:200]}")
        audio = wav.read_bytes()
    return Response(content=audio, media_type="audio/wav", headers={"X-Voice": voice, "Cache-Control": "no-store"})
