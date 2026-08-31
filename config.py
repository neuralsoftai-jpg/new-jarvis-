"""
JARVIS AI Assistant — Configuration
Loads environment variables and provides typed configuration constants.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# =============================================================================
# Paths
# =============================================================================
BASE_DIR = Path(__file__).parent.resolve()
DATA_DIR = BASE_DIR / "data"
SKILLS_DIR = BASE_DIR / "skills" / "generated"
PERSONALITY_DIR = BASE_DIR / "personality"
FRONTEND_DIR = BASE_DIR / "frontend" / "dist"

# Ensure critical directories exist
DATA_DIR.mkdir(exist_ok=True)
SKILLS_DIR.mkdir(parents=True, exist_ok=True)

# =============================================================================
# Load .env
# =============================================================================
load_dotenv(BASE_DIR / ".env")


# =============================================================================
# LLM Providers
# =============================================================================
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

GROQ_MODEL: str = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

# =============================================================================
# Speech-to-Text
# =============================================================================
WHISPER_MODEL_SIZE: str = os.getenv("WHISPER_MODEL_SIZE", "base")

# =============================================================================
# Text-to-Speech
# =============================================================================
TTS_ENGINE: str = os.getenv("TTS_ENGINE", "auto")
TTS_VOICE: str = os.getenv("TTS_VOICE", "en-US-AriaNeural")  # edge-tts default

# =============================================================================
# Server
# =============================================================================
SERVER_HOST: str = os.getenv("SERVER_HOST", "0.0.0.0")
SERVER_PORT: int = int(os.getenv("SERVER_PORT", "8000"))

# =============================================================================
# Database
# =============================================================================
MEMORY_DB: str = str(DATA_DIR / "memory.db")
SKILL_REGISTRY_DB: str = str(DATA_DIR / "skill_registry.db")
CONNECTOR_REGISTRY_DB: str = str(DATA_DIR / "connector_registry.db")

# =============================================================================
# Telegram Notifications (optional)
# =============================================================================
TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "")

# =============================================================================
# Safety
# =============================================================================
MAX_SKILL_RETRIES: int = 3
SANDBOX_TIMEOUT_SECONDS: int = 10
MAX_CONVERSATION_CONTEXT: int = 20  # turns kept in LLM context

# =============================================================================
# Validation
# =============================================================================
def validate_config() -> list[str]:
    """Returns a list of configuration warnings (not errors — the app can still start)."""
    warnings = []
    if not GROQ_API_KEY:
        warnings.append("GROQ_API_KEY not set — primary LLM will be unavailable")
    if not GEMINI_API_KEY:
        warnings.append("GEMINI_API_KEY not set — vision and fallback LLM will be unavailable")
    return warnings
