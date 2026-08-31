"""
JARVIS Data — Database Models and Session Management

SQLAlchemy models for:
- memory.db — conversation history
- skill_registry.db — self-generated skills metadata
- connector_registry.db — connector configurations
"""

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Optional

from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, Boolean
from sqlalchemy.orm import declarative_base, sessionmaker, Session

logger = logging.getLogger("jarvis.database")

Base = declarative_base()


# =============================================================================
# Models
# =============================================================================

class Conversation(Base):
    """A single message in conversation history."""
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    role = Column(String(20), nullable=False)  # 'user', 'assistant', 'system'
    content = Column(Text, nullable=False)
    audio_duration_ms = Column(Integer, nullable=True)
    sentiment = Column(String(20), nullable=True)  # 'positive', 'negative', 'neutral'
    provider = Column(String(20), nullable=True)  # 'groq', 'gemini'
    latency_ms = Column(Integer, nullable=True)
    metadata_json = Column(Text, nullable=True)  # JSON: tool calls, image refs, etc.

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "role": self.role,
            "content": self.content,
            "audio_duration_ms": self.audio_duration_ms,
            "sentiment": self.sentiment,
            "provider": self.provider,
            "latency_ms": self.latency_ms,
            "metadata": json.loads(self.metadata_json) if self.metadata_json else None,
        }


class SkillRecord(Base):
    """Metadata for a self-generated skill."""
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    filename = Column(String(200), nullable=False)
    date_added = Column(DateTime, default=datetime.utcnow)
    date_modified = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    status = Column(String(20), default="active")  # 'active', 'disabled'
    code_hash = Column(String(64), nullable=True)
    created_by = Column(String(50), default="self-update")
    version = Column(Integer, default=1)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "filename": self.filename,
            "date_added": self.date_added.isoformat() if self.date_added else None,
            "date_modified": self.date_modified.isoformat() if self.date_modified else None,
            "status": self.status,
            "code_hash": self.code_hash,
            "created_by": self.created_by,
            "version": self.version,
        }


class ConnectorRecord(Base):
    """Configuration for a connector."""
    __tablename__ = "connectors"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100), unique=True, nullable=False)
    display_name = Column(String(200), nullable=True)
    api_key_encrypted = Column(Text, nullable=True)
    config_json = Column(Text, nullable=True)  # JSON: connector-specific settings
    status = Column(String(20), default="disconnected")  # 'connected', 'disconnected', 'error'
    last_tested = Column(DateTime, nullable=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "display_name": self.display_name,
            "has_api_key": bool(self.api_key_encrypted),
            "config": json.loads(self.config_json) if self.config_json else None,
            "status": self.status,
            "last_tested": self.last_tested.isoformat() if self.last_tested else None,
        }


class EventLog(Base):
    """Audit log for self-update events, errors, and rollbacks."""
    __tablename__ = "event_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    event_type = Column(String(50), nullable=False)  # 'skill_created', 'skill_deleted', 'error', 'rollback', etc.
    description = Column(Text, nullable=True)
    details_json = Column(Text, nullable=True)  # JSON: additional event data
    severity = Column(String(20), default="info")  # 'info', 'warning', 'error', 'critical'

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "event_type": self.event_type,
            "description": self.description,
            "details": json.loads(self.details_json) if self.details_json else None,
            "severity": self.severity,
        }


# =============================================================================
# Database Manager
# =============================================================================

class DatabaseManager:
    """
    Manages all SQLite database connections and provides
    convenience methods for common operations.
    """

    def __init__(self, db_path: str):
        """
        Initialize with a single SQLite database file.
        
        Args:
            db_path: Path to the SQLite database file
        """
        self.db_path = db_path
        self.engine = create_engine(f"sqlite:///{db_path}", echo=False)
        self.SessionLocal = sessionmaker(bind=self.engine)

        # Create all tables
        Base.metadata.create_all(self.engine)
        logger.info(f"Database initialized: {db_path}")

    def get_session(self) -> Session:
        """Get a new database session."""
        return self.SessionLocal()

    # --- Conversation History ---

    def add_message(
        self,
        role: str,
        content: str,
        audio_duration_ms: Optional[int] = None,
        sentiment: Optional[str] = None,
        provider: Optional[str] = None,
        latency_ms: Optional[int] = None,
        metadata: Optional[dict] = None,
    ) -> int:
        """Add a message to conversation history. Returns the message ID."""
        with self.get_session() as session:
            msg = Conversation(
                role=role,
                content=content,
                audio_duration_ms=audio_duration_ms,
                sentiment=sentiment,
                provider=provider,
                latency_ms=latency_ms,
                metadata_json=json.dumps(metadata) if metadata else None,
            )
            session.add(msg)
            session.commit()
            return msg.id

    def get_history(self, limit: int = 50, offset: int = 0) -> list[dict]:
        """Get conversation history (most recent first)."""
        with self.get_session() as session:
            messages = (
                session.query(Conversation)
                .order_by(Conversation.timestamp.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )
            return [m.to_dict() for m in reversed(messages)]

    def get_recent_messages(self, count: int = 20) -> list[dict]:
        """Get the N most recent messages (in chronological order)."""
        return self.get_history(limit=count)

    # --- Event Logs ---

    def log_event(
        self,
        event_type: str,
        description: str = "",
        details: Optional[dict] = None,
        severity: str = "info",
    ) -> int:
        """Log an event. Returns the event ID."""
        with self.get_session() as session:
            event = EventLog(
                event_type=event_type,
                description=description,
                details_json=json.dumps(details) if details else None,
                severity=severity,
            )
            session.add(event)
            session.commit()
            return event.id

    def get_events(self, limit: int = 50, event_type: Optional[str] = None) -> list[dict]:
        """Get event logs, optionally filtered by type."""
        with self.get_session() as session:
            query = session.query(EventLog).order_by(EventLog.timestamp.desc())
            if event_type:
                query = query.filter(EventLog.event_type == event_type)
            events = query.limit(limit).all()
            return [e.to_dict() for e in events]

    # --- Skills ---

    def add_skill(self, name: str, description: str, filename: str, code_hash: str = "") -> int:
        """Register a new skill. Returns the skill ID."""
        with self.get_session() as session:
            skill = SkillRecord(
                name=name,
                description=description,
                filename=filename,
                code_hash=code_hash,
            )
            session.add(skill)
            session.commit()
            return skill.id

    def get_skills(self) -> list[dict]:
        """Get all registered skills."""
        with self.get_session() as session:
            skills = session.query(SkillRecord).all()
            return [s.to_dict() for s in skills]

    def get_skill(self, name: str) -> Optional[dict]:
        """Get a single skill by name."""
        with self.get_session() as session:
            skill = session.query(SkillRecord).filter_by(name=name).first()
            return skill.to_dict() if skill else None

    def update_skill_status(self, name: str, status: str) -> bool:
        """Update skill status ('active' or 'disabled')."""
        with self.get_session() as session:
            skill = session.query(SkillRecord).filter_by(name=name).first()
            if skill:
                skill.status = status
                session.commit()
                return True
            return False

    def delete_skill(self, name: str) -> bool:
        """Delete a skill record by name."""
        with self.get_session() as session:
            skill = session.query(SkillRecord).filter_by(name=name).first()
            if skill:
                session.delete(skill)
                session.commit()
                return True
            return False

    # --- Connectors ---

    def get_connectors(self) -> list[dict]:
        """Get all connector records."""
        with self.get_session() as session:
            connectors = session.query(ConnectorRecord).all()
            return [c.to_dict() for c in connectors]

    def get_connector(self, name: str) -> Optional[dict]:
        """Get a single connector by name."""
        with self.get_session() as session:
            connector = session.query(ConnectorRecord).filter_by(name=name).first()
            return connector.to_dict() if connector else None

    def upsert_connector(self, name: str, display_name: str = "", **kwargs) -> int:
        """Create or update a connector record."""
        with self.get_session() as session:
            connector = session.query(ConnectorRecord).filter_by(name=name).first()
            if connector:
                for key, value in kwargs.items():
                    if hasattr(connector, key):
                        setattr(connector, key, value)
                if display_name:
                    connector.display_name = display_name
            else:
                connector = ConnectorRecord(name=name, display_name=display_name or name, **kwargs)
                session.add(connector)
            session.commit()
            return connector.id

    def disconnect_connector(self, name: str) -> bool:
        """Disconnect and clear API key for a connector."""
        with self.get_session() as session:
            connector = session.query(ConnectorRecord).filter_by(name=name).first()
            if connector:
                connector.status = "disconnected"
                connector.api_key_encrypted = None
                session.commit()
                return True
            return False

    def get_message_count(self) -> int:
        """Get total number of messages in history."""
        with self.get_session() as session:
            return session.query(Conversation).count()
