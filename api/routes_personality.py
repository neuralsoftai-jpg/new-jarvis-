"""
JARVIS API — Personality Routes

Endpoints for viewing and managing JARVIS personality and user profile.
"""

import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

logger = logging.getLogger("jarvis.api.personality")

router = APIRouter(prefix="/api/personality", tags=["Personality"])

# Injected from main.py
_personality_manager = None


def set_dependencies(personality_manager):
    global _personality_manager
    _personality_manager = personality_manager


class ProfileUpdateRequest(BaseModel):
    """Request to update user profile fields."""
    preferred_language_mix: Optional[str] = None
    user_tone_style: Optional[str] = None
    topics_that_annoy_user: Optional[list[str]] = None
    topics_user_enjoys: Optional[list[str]] = None
    custom_instructions: Optional[list[str]] = None


@router.get("")
@router.get("/")
async def get_personality():
    """Get the full personality configuration (core + learned profile)."""
    if not _personality_manager:
        raise HTTPException(status_code=503, detail="Personality manager not initialized")
    return _personality_manager.get_profile_display()


@router.get("/prompt")
async def get_system_prompt():
    """Get the current system prompt (for debugging)."""
    if not _personality_manager:
        raise HTTPException(status_code=503, detail="Personality manager not initialized")
    return {"system_prompt": _personality_manager.get_system_prompt()}


@router.put("/profile")
async def update_profile(request: ProfileUpdateRequest):
    """Manually update the user profile."""
    if not _personality_manager:
        raise HTTPException(status_code=503, detail="Personality manager not initialized")

    updates = {k: v for k, v in request.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No updates provided")

    success = _personality_manager.update_user_profile(updates)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to update profile")

    return {"status": "ok", "updated_fields": list(updates.keys())}


@router.post("/reset")
async def reset_profile():
    """Reset the learned user profile to defaults."""
    if not _personality_manager:
        raise HTTPException(status_code=503, detail="Personality manager not initialized")

    success = _personality_manager.reset_profile()
    if not success:
        raise HTTPException(status_code=500, detail="Failed to reset profile")

    return {"status": "ok", "message": "User profile reset to defaults"}
