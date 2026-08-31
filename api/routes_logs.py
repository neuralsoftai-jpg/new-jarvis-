"""
JARVIS API — Logs Routes

Endpoints for retrieving event logs, error histories, and audit records.
"""

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

logger = logging.getLogger("jarvis.api.logs")

router = APIRouter(prefix="/api/logs", tags=["Logs"])

# Injected from main.py
_db = None


def set_dependencies(db):
    global _db
    _db = db


@router.get("")
@router.get("/")
async def get_logs(
    limit: int = Query(default=100, ge=1, le=500),
    event_type: Optional[str] = None,
):
    """Get system event logs."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    events = _db.get_events(limit=limit, event_type=event_type)
    return {"events": events, "total": len(events)}
