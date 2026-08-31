"""
JARVIS Core — Multi-Channel Notifier

Broadcasts self-update and security events across:
1. WebSocket (Live Frontend Dashboard)
2. Telegram Bot (Unattended/remote alert)
3. Audit Log in Database
"""

import asyncio
import logging
from typing import Optional, Any
import aiohttp

import config

logger = logging.getLogger("jarvis.notifier")


class Notifier:
    """Manages notifications across WebSockets, Telegram, and Database audit logs."""

    def __init__(self, db_manager=None):
        self.db = db_manager
        self.telegram_bot_token = config.TELEGRAM_BOT_TOKEN
        self.telegram_chat_id = config.TELEGRAM_CHAT_ID

    async def notify(
        self,
        event_type: str,
        description: str,
        details: Optional[dict] = None,
        severity: str = "info",
        action: Optional[str] = None,
    ):
        """
        Send notification through all channels simultaneously.
        
        Args:
            event_type: 'skill_created', 'skill_updated', 'skill_deleted', 'skill_failed', 'rollback', 'error'
            description: Plain-language summary
            details: Extra metadata, code diff, reasoning, or errors
            severity: 'info', 'success', 'warning', 'error'
            action: Specific action descriptor
        """
        details = details or {}

        # 1. Audit Log in Database
        if self.db:
            try:
                self.db.log_event(
                    event_type=event_type,
                    description=description,
                    details={**details, "action": action or event_type},
                    severity=severity,
                )
            except Exception as e:
                logger.error(f"Audit log failed: {e}")

        # 2. WebSocket Live Broadcast
        try:
            from api.websocket import broadcast_event
            await broadcast_event(event_type, {
                "description": description,
                "details": details,
                "severity": severity,
                "action": action or event_type,
            })
        except Exception as e:
            logger.debug(f"WebSocket broadcast error: {e}")

        # 3. Telegram Bot Alert
        if self.telegram_bot_token and self.telegram_chat_id:
            asyncio.create_task(self._send_telegram(event_type, description, severity))

    async def _send_telegram(self, event_type: str, message: str, severity: str):
        """Send message via Telegram Bot API."""
        icon = {
            "success": "✅",
            "warning": "⚠️",
            "error": "🚨",
            "info": "ℹ️",
        }.get(severity, "🤖")

        text = f"{icon} *[JARVIS {event_type.upper()}]*\n{message}"
        url = f"https://api.telegram.org/bot{self.telegram_bot_token}/sendMessage"

        try:
            async with aiohttp.ClientSession() as session:
                payload = {
                    "chat_id": self.telegram_chat_id,
                    "text": text,
                    "parse_mode": "Markdown",
                }
                async with session.post(url, json=payload, timeout=5) as resp:
                    if resp.status != 200:
                        logger.warning(f"Telegram alert failed: status {resp.status}")
        except Exception as e:
            logger.debug(f"Telegram notification error: {e}")
