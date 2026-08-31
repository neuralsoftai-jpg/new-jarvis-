"""
JARVIS AI Assistant — Main Entry Point

Initializes all subsystems, mounts FastAPI routes and WebSocket,
and starts the uvicorn server.
"""

import asyncio
import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# Safe UTF-8 output on Windows consoles
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import config
from core.stt import SpeechToText
from core.tts import TextToSpeech
from core.brain import Brain
from core.vision import VisionAnalyzer
from personality.personality_manager import PersonalityManager
from data.database import DatabaseManager
from api.websocket import ws_manager

# =============================================================================
# Logging
# =============================================================================
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-20s | %(levelname)-7s | %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger("jarvis")

# =============================================================================
# Global instances (initialized in lifespan)
# =============================================================================
stt_engine: SpeechToText = None
tts_engine: TextToSpeech = None
brain: Brain = None
vision: VisionAnalyzer = None
personality_mgr: PersonalityManager = None
db: DatabaseManager = None


# =============================================================================
# Lifespan — startup & shutdown
# =============================================================================
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize all subsystems on startup, cleanup on shutdown."""
    global stt_engine, tts_engine, brain, vision, personality_mgr, db

    logger.info("=" * 60)
    logger.info("  JARVIS AI Assistant — Starting Up")
    logger.info("=" * 60)

    # Validate config
    warnings = config.validate_config()
    for w in warnings:
        logger.warning(f"⚠  {w}")

    # --- Database ---
    db = DatabaseManager(config.MEMORY_DB)
    db.log_event("system_start", "JARVIS is starting up")
    logger.info("✓ Database initialized")

    # --- Personality ---
    personality_mgr = PersonalityManager(personality_dir=config.PERSONALITY_DIR, base_dir=config.BASE_DIR)
    logger.info("✓ Personality loaded (with workspace awareness & self-learning)")

    # --- STT ---
    stt_engine = SpeechToText(
        model_size=config.WHISPER_MODEL_SIZE,
        device="cpu",
        compute_type="int8",
    )
    # Warm up Whisper model in background so first voice request is fast
    asyncio.create_task(asyncio.to_thread(stt_engine.warmup))
    logger.info("✓ STT engine ready (warming up in background)")

    # --- TTS ---
    tts_engine = TextToSpeech(
        engine=config.TTS_ENGINE,
        voice=config.TTS_VOICE,
    )
    logger.info(f"✓ TTS engine: {tts_engine.active_engine or 'none'}")

    # --- Vision ---
    vision = VisionAnalyzer(
        api_key=config.GEMINI_API_KEY,
        model=config.GEMINI_MODEL,
    )
    logger.info(f"✓ Vision: {'available' if vision.is_available else 'unavailable'}")

    # --- Brain ---
    brain = Brain(
        groq_api_key=config.GROQ_API_KEY,
        gemini_api_key=config.GEMINI_API_KEY,
        groq_model=config.GROQ_MODEL,
        gemini_model=config.GEMINI_MODEL,
        max_context=config.MAX_CONVERSATION_CONTEXT,
    )
    brain.load_history_from_db(db)
    brain.set_system_prompt(personality_mgr.get_system_prompt())

    # --- Skill Manager & Tools ---
    from skills.skill_manager import SkillManager
    from core.tools import ToolExecutor, TOOL_DEFINITIONS
    skill_mgr = SkillManager(db_manager=db, brain=brain)
    tool_executor = ToolExecutor(db_manager=db, skill_manager=skill_mgr)
    brain.set_tools(TOOL_DEFINITIONS)
    logger.info(f"✓ Registered {len(TOOL_DEFINITIONS)} built-in tools (skill creator, file creation, memory search, history export)")

    # --- Inject dependencies into route modules ---
    from api.routes_chat import set_dependencies as set_chat_deps
    from api.routes_personality import set_dependencies as set_personality_deps
    from api.routes_connectors import set_dependencies as set_connectors_deps
    from api.routes_skills import set_dependencies as set_skills_deps
    from api.routes_logs import set_dependencies as set_logs_deps

    set_chat_deps(
        brain=brain,
        tts=tts_engine,
        stt=stt_engine,
        db=db,
        vision=vision,
        personality=personality_mgr,
        tool_executor=tool_executor,
    )
    set_personality_deps(personality_manager=personality_mgr)
    set_connectors_deps(db=db)
    set_skills_deps(db=db, skill_manager=skill_mgr)
    set_logs_deps(db=db)

    # --- Start background tasks ---
    stats_task = asyncio.create_task(_broadcast_stats_loop())

    logger.info("=" * 60)
    logger.info(f"  JARVIS is online — http://{config.SERVER_HOST}:{config.SERVER_PORT}")
    logger.info("=" * 60)

    yield  # App is running

    # Shutdown
    logger.info("JARVIS shutting down...")
    stats_task.cancel()
    db.log_event("system_stop", "JARVIS is shutting down")


async def _broadcast_stats_loop():
    """Periodically broadcast system stats to connected WebSocket clients."""
    import psutil
    from api.websocket import broadcast_system_stats

    while True:
        try:
            await asyncio.sleep(5)  # Every 5 seconds
            if ws_manager.client_count > 0:
                stats = {
                    "cpu_percent": psutil.cpu_percent(interval=0),
                    "memory_percent": psutil.virtual_memory().percent,
                    "ws_clients": ws_manager.client_count,
                }
                await broadcast_system_stats(stats)
        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.debug(f"Stats broadcast error: {e}")


# =============================================================================
# FastAPI App
# =============================================================================
app = FastAPI(
    title="JARVIS AI Assistant",
    description="Voice-controlled, self-evolving AI assistant with web dashboard",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS — allow React dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Mount API Routers ---
from api.routes_chat import router as chat_router
from api.routes_system import router as system_router
from api.routes_personality import router as personality_router
from api.routes_connectors import router as connectors_router
from api.routes_skills import router as skills_router
from api.routes_logs import router as logs_router
from api.routes_settings import router as settings_router

app.include_router(chat_router)
app.include_router(system_router)
app.include_router(personality_router)
app.include_router(connectors_router)
app.include_router(skills_router)
app.include_router(logs_router)
app.include_router(settings_router)


# --- WebSocket Endpoint ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """Main WebSocket endpoint for real-time dashboard updates."""
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection alive, handle incoming messages
            data = await websocket.receive_text()
            # Handle ping/pong
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception as e:
        logger.debug(f"WebSocket error: {e}")
        await ws_manager.disconnect(websocket)


# --- Serve React Frontend (production) ---
if config.FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(config.FRONTEND_DIR), html=True), name="frontend")
    logger.info(f"Serving frontend from {config.FRONTEND_DIR}")


# =============================================================================
# Entry Point
# =============================================================================
if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=config.SERVER_HOST,
        port=config.SERVER_PORT,
        reload=True,
        log_level="info",
    )
