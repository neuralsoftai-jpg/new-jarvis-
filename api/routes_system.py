"""
JARVIS API — System Routes

Endpoints for system status, health checks, and server metrics.
"""

import logging
import platform
import time
from datetime import datetime

import psutil
from fastapi import APIRouter

logger = logging.getLogger("jarvis.api.system")

router = APIRouter(prefix="/api/system", tags=["System"])

# Track server start time
_start_time = time.time()


@router.get("/status")
async def get_status():
    """
    Get comprehensive system status.
    Used by the Dashboard page for system stats.
    """
    uptime_seconds = time.time() - _start_time
    cpu_percent = psutil.cpu_percent(interval=0.1)
    memory = psutil.virtual_memory()

    return {
        "status": "online",
        "uptime_seconds": int(uptime_seconds),
        "uptime_human": _format_uptime(uptime_seconds),
        "timestamp": datetime.utcnow().isoformat(),
        "system": {
            "cpu_percent": cpu_percent,
            "memory_total_gb": round(memory.total / (1024**3), 2),
            "memory_used_gb": round(memory.used / (1024**3), 2),
            "memory_percent": memory.percent,
            "platform": platform.system(),
            "python_version": platform.python_version(),
        },
    }


@router.get("/health")
async def health_check():
    """Simple health check endpoint for monitoring."""
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


@router.get("/components")
async def get_component_status():
    """
    Get the status of all JARVIS components.
    Reports which subsystems are online/offline.
    """
    from api.routes_chat import _brain, _tts, _stt, _vision, _db

    components = {
        "stt": {
            "name": "Speech-to-Text",
            "status": "online" if _stt and _stt.is_loaded else "standby",
            "engine": "faster-whisper",
        },
        "tts": {
            "name": "Text-to-Speech",
            "status": "online" if _tts and _tts.active_engine else "offline",
            "engine": _tts.active_engine if _tts else None,
        },
        "brain": {
            "name": "Brain (LLM)",
            "status": "online" if _brain else "offline",
            "details": _brain.status if _brain else None,
        },
        "vision": {
            "name": "Vision Analyzer",
            "status": "online" if _vision and _vision.is_available else "offline",
        },
        "database": {
            "name": "Database",
            "status": "online" if _db else "offline",
        },
    }

    return {"components": components}


def _format_uptime(seconds: float) -> str:
    """Format seconds into a human-readable uptime string."""
    days = int(seconds // 86400)
    hours = int((seconds % 86400) // 3600)
    minutes = int((seconds % 3600) // 60)

    parts = []
    if days > 0:
        parts.append(f"{days}d")
    if hours > 0:
        parts.append(f"{hours}h")
    parts.append(f"{minutes}m")

    return " ".join(parts)
