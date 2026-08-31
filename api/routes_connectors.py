"""
JARVIS API — Connectors Routes

Endpoints for managing external service connectors (Weather, Web Search, GitHub, Gmail, etc.).
"""

import logging
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger("jarvis.api.connectors")

router = APIRouter(prefix="/api/connectors", tags=["Connectors"])

# Injected from main.py
_db = None


def set_dependencies(db):
    global _db
    _db = db


# Standard available connector catalogue
AVAILABLE_CONNECTORS = [
    {
        "type": "weather",
        "name": "Weather (OpenWeatherMap)",
        "description": "Real-time weather reports and forecasts",
        "fields": ["api_key"],
    },
    {
        "type": "web_search",
        "name": "Web Search (DuckDuckGo/Tavily)",
        "description": "Live web search and online information retrieval",
        "fields": ["api_key"],
    },
    {
        "type": "github",
        "name": "GitHub",
        "description": "Repository search, issues, and PR management",
        "fields": ["api_key"],
    },
    {
        "type": "gmail",
        "name": "Gmail",
        "description": "Read and draft emails with OAuth/App Passwords",
        "fields": ["client_id", "client_secret"],
    },
    {
        "type": "spotify",
        "name": "Spotify",
        "description": "Music playback control and track search",
        "fields": ["client_id", "client_secret"],
    },
    {
        "type": "system_controls",
        "name": "System Controls",
        "description": "OS media, volume, and app launch controls",
        "fields": [],
    },
]


class ConnectorConfigRequest(BaseModel):
    """Request payload to configure a connector."""
    api_key: Optional[str] = None
    client_id: Optional[str] = None
    client_secret: Optional[str] = None
    settings: Optional[dict[str, Any]] = None


@router.get("")
@router.get("/")
async def get_connectors():
    """Get all configured connectors."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")
    return _db.get_connectors()


@router.get("/available")
async def get_available_connectors():
    """Get catalog of available connector types that can be integrated."""
    return {"available": AVAILABLE_CONNECTORS}


@router.post("/{name}/configure")
async def configure_connector(name: str, config: ConnectorConfigRequest):
    """Configure or update a connector's API key and settings."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    from api.websocket import broadcast_connector_event

    display_name = name.replace("_", " ").title()
    for cat in AVAILABLE_CONNECTORS:
        if cat["type"] == name:
            display_name = cat["name"]
            break

    # Save to database
    connector_id = _db.upsert_connector(
        name=name,
        display_name=display_name,
        api_key_encrypted="configured" if (config.api_key or config.client_id) else None,
        status="connected",
        last_tested=datetime.utcnow(),
    )

    _db.log_event("connector_configured", f"Connector {name} was configured", {"name": name})

    payload = {
        "id": connector_id,
        "name": name,
        "display_name": display_name,
        "has_api_key": bool(config.api_key or config.client_id),
        "status": "connected",
        "last_tested": datetime.utcnow().isoformat(),
    }

    await broadcast_connector_event("updated", payload)
    return {"status": "ok", "connector": payload}


@router.delete("/{name}/disconnect")
async def disconnect_connector(name: str):
    """Disconnect a connector."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    from api.websocket import broadcast_connector_event

    success = _db.disconnect_connector(name)
    if not success:
        raise HTTPException(status_code=404, detail="Connector not found")

    _db.log_event("connector_disconnected", f"Connector {name} was disconnected", {"name": name})

    conn = _db.get_connector(name)
    if conn:
        await broadcast_connector_event("updated", conn)

    return {"status": "ok", "message": f"Connector {name} disconnected"}
