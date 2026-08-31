"""
JARVIS API — Skills Routes

Endpoints for viewing, toggling, inspecting code, and deleting self-generated skills.
"""

import logging
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config

logger = logging.getLogger("jarvis.api.skills")

router = APIRouter(prefix="/api/skills", tags=["Skills"])

# Injected from main.py
_db = None
_skill_mgr = None


def set_dependencies(db, skill_manager=None):
    global _db, _skill_mgr
    _db = db
    _skill_mgr = skill_manager


class ToggleSkillRequest(BaseModel):
    status: str  # 'active' or 'disabled'


class RollbackRequest(BaseModel):
    commit_hash: str


class GenerateSkillRequest(BaseModel):
    name: str
    description: str
    prompt: str


@router.get("")
@router.get("/")
async def get_skills():
    """Get all registered self-generated skills."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")
    return _db.get_skills()


@router.get("/checkpoints")
async def get_checkpoints():
    """Get git checkpoint history for self-updates."""
    from core.backup_manager import BackupManager
    bm = BackupManager(config.BASE_DIR)
    history = bm.get_history(limit=30)
    return {"checkpoints": history}


@router.post("/rollback")
async def rollback_checkpoint(request: RollbackRequest):
    """Rollback repository to a specific checkpoint."""
    from core.backup_manager import BackupManager
    bm = BackupManager(config.BASE_DIR)
    success = bm.rollback(request.commit_hash)
    if not success:
        raise HTTPException(status_code=400, detail="Rollback failed")
    
    if _db:
        _db.log_event(
            "rollback_applied",
            f"Manually rolled back codebase to checkpoint {request.commit_hash[:8]}",
            {"commit_hash": request.commit_hash},
            severity="warning"
        )
    return {"status": "ok", "message": f"Rolled back to {request.commit_hash[:8]}"}


@router.post("/generate")
async def generate_skill(request: GenerateSkillRequest):
    """Trigger self-update skill generation."""
    if not _skill_mgr:
        raise HTTPException(status_code=503, detail="Skill manager not initialized")
    result = await _skill_mgr.create_or_update_skill(
        name=request.name,
        description=request.description,
        request_prompt=request.prompt,
    )
    return result


@router.get("/{name}/code")
async def get_skill_code(name: str):
    """Get the python source code of a skill."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    skill = _db.get_skill(name)
    skill_file = config.SKILLS_DIR / f"{name}.py"

    if skill_file.exists():
        try:
            code = skill_file.read_text(encoding="utf-8")
            return {"name": name, "code": code}
        except Exception as e:
            logger.error(f"Failed to read skill file {skill_file}: {e}")
            raise HTTPException(status_code=500, detail="Failed to read skill source code")

    if skill:
        # Fallback generated stub if file not found on disk
        return {
            "name": name,
            "code": f'"""\nJARVIS Skill: {skill.get("name")}\nDescription: {skill.get("description", "")}\n"""\n\ndef execute(*args, **kwargs):\n    return "Skill executed successfully"\n',
        }

    raise HTTPException(status_code=404, detail=f"Skill '{name}' not found")


@router.patch("/{name}/toggle")
async def toggle_skill(name: str, request: ToggleSkillRequest):
    """Enable or disable a skill."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    from api.websocket import broadcast_skill_event

    success = _db.update_skill_status(name, request.status)
    if not success:
        raise HTTPException(status_code=404, detail="Skill not found")

    skill = _db.get_skill(name)
    _db.log_event(
        "skill_toggled",
        f"Skill {name} status changed to {request.status}",
        {"name": name, "status": request.status},
    )

    if skill:
        await broadcast_skill_event("updated", skill)

    return {"status": "ok", "skill": skill}


@router.delete("/{name}")
async def delete_skill(name: str):
    """Delete a skill record and its file."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    from api.websocket import broadcast_skill_event

    skill = _db.get_skill(name)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")

    # Delete database record
    _db.delete_skill(name)

    # Delete file from disk if it exists
    skill_file = config.SKILLS_DIR / f"{name}.py"
    if skill_file.exists():
        try:
            skill_file.unlink(missing_ok=True)
        except Exception as e:
            logger.warning(f"Could not delete skill file {skill_file}: {e}")

    _db.log_event("skill_deleted", f"Skill {name} was deleted", {"name": name})
    await broadcast_skill_event("removed", {"id": skill["id"], "name": name})

    return {"status": "ok", "message": f"Skill '{name}' deleted successfully"}
