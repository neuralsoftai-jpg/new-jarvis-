"""
JARVIS API — Settings Routes

Endpoints for viewing and updating runtime settings (voice, models, preferences).
"""

import json
import logging
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config

logger = logging.getLogger("jarvis.api.settings")

router = APIRouter(prefix="/api/settings", tags=["Settings"])

SETTINGS_FILE = config.DATA_DIR / "settings.json"

# In-memory settings state with defaults from config
_current_settings = {
    "stt_language": "auto",
    "tts_voice": config.TTS_VOICE,
    "tts_engine": config.TTS_ENGINE,
    "wake_word_enabled": False,
    "primary_llm": "groq" if config.GROQ_API_KEY else "gemini",
    "groq_model": config.GROQ_MODEL,
    "gemini_model": config.GEMINI_MODEL,
    "response_verbosity": "concise",
}

# Load saved settings if they exist
if SETTINGS_FILE.exists():
    try:
        saved = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
        _current_settings.update(saved)
    except Exception as e:
        logger.warning(f"Failed to load settings.json: {e}")


class SettingsUpdateRequest(BaseModel):
    stt_language: Optional[str] = None
    tts_voice: Optional[str] = None
    tts_engine: Optional[str] = None
    wake_word_enabled: Optional[bool] = None
    primary_llm: Optional[str] = None
    groq_model: Optional[str] = None
    gemini_model: Optional[str] = None
    response_verbosity: Optional[str] = None


@router.get("")
@router.get("/")
async def get_settings():
    """Get current configuration settings."""
    return _current_settings


@router.post("")
@router.post("/")
async def update_settings(updates: SettingsUpdateRequest):
    """Update configuration settings."""
    data = {k: v for k, v in updates.model_dump().items() if v is not None}
    _current_settings.update(data)

    try:
        SETTINGS_FILE.write_text(
            json.dumps(_current_settings, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception as e:
        logger.error(f"Failed to save settings.json: {e}")
        raise HTTPException(status_code=500, detail="Failed to persist settings")

    return {"status": "ok", "settings": _current_settings}
