"""
JARVIS API — WebSocket Manager

Manages real-time WebSocket connections to the dashboard frontend.
Broadcasts events like transcript updates, skill changes, and system stats.
"""

import asyncio
import json
import logging
import time
from datetime import datetime
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

logger = logging.getLogger("jarvis.websocket")


class ConnectionManager:
    """
    Manages WebSocket connections to all connected dashboard clients.
    
    Features:
    - Multi-client support
    - Event broadcasting
    - Heartbeat/ping-pong
    - Auto-cleanup of dead connections
    """

    def __init__(self):
        self.active_connections: list[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket):
        """Accept a new WebSocket connection."""
        await websocket.accept()
        async with self._lock:
            self.active_connections.append(websocket)
        logger.info(f"WebSocket client connected ({len(self.active_connections)} total)")

        # Send initial status
        await self.send_personal(websocket, {
            "type": "connection_established",
            "data": {
                "timestamp": datetime.utcnow().isoformat(),
                "clients_connected": len(self.active_connections),
            },
        })

    async def disconnect(self, websocket: WebSocket):
        """Remove a WebSocket connection."""
        async with self._lock:
            if websocket in self.active_connections:
                self.active_connections.remove(websocket)
        logger.info(f"WebSocket client disconnected ({len(self.active_connections)} remaining)")

    async def send_personal(self, websocket: WebSocket, message: dict):
        """Send a message to a specific client."""
        try:
            await websocket.send_json(message)
        except Exception as e:
            logger.debug(f"Failed to send to client: {e}")

    async def broadcast(self, message: dict):
        """Broadcast a message to all connected clients."""
        if not self.active_connections:
            return

        dead_connections = []
        async with self._lock:
            for connection in self.active_connections:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_connections.append(connection)

        # Cleanup dead connections
        if dead_connections:
            async with self._lock:
                for conn in dead_connections:
                    if conn in self.active_connections:
                        self.active_connections.remove(conn)
            logger.debug(f"Cleaned up {len(dead_connections)} dead connections")

    @property
    def client_count(self) -> int:
        return len(self.active_connections)


# Global connection manager instance
ws_manager = ConnectionManager()


# =============================================================================
# Event Broadcasting Helpers
# =============================================================================

async def broadcast_status_update(status: str, data: dict = None):
    """Broadcast a system status update."""
    await ws_manager.broadcast({
        "type": "status_update",
        "data": {"status": status, **(data or {})},
        "timestamp": datetime.utcnow().isoformat(),
    })


async def broadcast_transcript(role: str, content: str, metadata: dict = None):
    """Broadcast a new transcript entry (user message or JARVIS response)."""
    await ws_manager.broadcast({
        "type": "transcript_update",
        "data": {
            "role": role,
            "content": content,
            "metadata": metadata or {},
        },
        "timestamp": datetime.utcnow().isoformat(),
    })


async def broadcast_skill_event(event: str, skill_data: dict):
    """Broadcast a skill-related event (added, updated, deleted)."""
    await ws_manager.broadcast({
        "type": f"skill_{event}",
        "data": skill_data,
        "timestamp": datetime.utcnow().isoformat(),
    })


async def broadcast_connector_event(event: str, connector_data: dict):
    """Broadcast a connector-related event."""
    await ws_manager.broadcast({
        "type": f"connector_{event}",
        "data": connector_data,
        "timestamp": datetime.utcnow().isoformat(),
    })


async def broadcast_error(error: str, details: dict = None):
    """Broadcast an error event."""
    await ws_manager.broadcast({
        "type": "error",
        "data": {"error": error, **(details or {})},
        "timestamp": datetime.utcnow().isoformat(),
    })


async def broadcast_system_stats(stats: dict):
    """Broadcast system stats (CPU, RAM, etc.)."""
    await ws_manager.broadcast({
        "type": "system_stats",
        "data": stats,
        "timestamp": datetime.utcnow().isoformat(),
    })
