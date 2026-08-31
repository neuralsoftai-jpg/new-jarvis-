"""
JARVIS API — Chat Routes

Endpoints for text chat, voice chat, image analysis, and conversation history.
"""

import base64
import logging
import time
from typing import Optional

from fastapi import APIRouter, File, Form, UploadFile, HTTPException
from pydantic import BaseModel

logger = logging.getLogger("jarvis.api.chat")

router = APIRouter(prefix="/api/chat", tags=["Chat"])


# =============================================================================
# Request/Response Models
# =============================================================================

class ChatRequest(BaseModel):
    """Text chat request."""
    message: str
    image_base64: Optional[str] = None
    image_mime_type: Optional[str] = "image/jpeg"


class ChatResponse(BaseModel):
    """Chat response."""
    text: str
    audio_base64: Optional[str] = None
    intent: Optional[str] = None
    provider: Optional[str] = None
    latency_ms: Optional[float] = None
    tool_calls: Optional[list] = None


# =============================================================================
# Dependency — these get injected from main.py
# =============================================================================

# These will be set by the app on startup
_brain = None
_tts = None
_stt = None
_db = None
_vision = None
_personality = None
_tool_executor = None


def set_dependencies(brain, tts, stt, db, vision=None, personality=None, tool_executor=None):
    """Called from main.py to inject dependencies."""
    global _brain, _tts, _stt, _db, _vision, _personality, _tool_executor
    _brain = brain
    _tts = tts
    _stt = stt
    _db = db
    _vision = vision
    _personality = personality
    _tool_executor = tool_executor


# =============================================================================
# Routes
# =============================================================================

@router.post("/text", response_model=ChatResponse)
async def chat_text(request: ChatRequest):
    """
    Send a text message and get a response.
    Optionally include a base64-encoded image for vision analysis.
    """
    if not _brain:
        raise HTTPException(status_code=503, detail="Brain not initialized")

    if _personality:
        _brain.set_system_prompt(_personality.get_system_prompt())

    from api.websocket import broadcast_transcript, broadcast_status_update

    # Broadcast that we're processing
    await broadcast_status_update("thinking")
    await broadcast_transcript("user", request.message)

    # Prepare image if provided
    image_bytes = None
    if request.image_base64:
        image_bytes = base64.b64decode(request.image_base64)

    # Generate response from brain
    response = await _brain.generate_response(
        prompt=request.message,
        image=image_bytes,
        image_mime_type=request.image_mime_type or "image/jpeg",
    )

    # Execute tool calls if requested by LLM
    if response.tool_calls and _tool_executor:
        logger.info(f"Executing {len(response.tool_calls)} tool calls...")
        response = await _brain.execute_tool_calls(response.tool_calls, _tool_executor)

    # Generate TTS audio
    audio_base64 = None
    if _tts and response.text:
        await broadcast_status_update("speaking")
        audio_bytes = await _tts.synthesize(response.text)
        if audio_bytes:
            audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")

    # Save to database
    if _db:
        _db.add_message("user", request.message)
        _db.add_message(
            "assistant",
            response.text,
            provider=response.provider,
            latency_ms=int(response.latency_ms) if response.latency_ms else None,
            metadata={"intent": response.intent, "tool_calls": response.tool_calls} if response.tool_calls else None,
        )

    # Self-learning: Learn user's style, preferences, and keywords
    if _personality:
        try:
            _personality.learn_from_interaction(request.message, response.text)
        except Exception as e:
            logger.debug(f"Learning error: {e}")

    # Broadcast response
    await broadcast_transcript("assistant", response.text, {
        "provider": response.provider,
        "latency_ms": response.latency_ms,
    })
    await broadcast_status_update("idle")

    return ChatResponse(
        text=response.text,
        audio_base64=audio_base64,
        intent=response.intent,
        provider=response.provider,
        latency_ms=response.latency_ms,
        tool_calls=response.tool_calls or None,
    )


@router.post("/voice")
async def chat_voice(audio: UploadFile = File(...)):
    """
    Send voice audio and get a text + audio response.
    Accepts WAV, WebM, or raw audio files.
    """
    if not _brain or not _stt:
        raise HTTPException(status_code=503, detail="STT/Brain not initialized")

    if _personality:
        _brain.set_system_prompt(_personality.get_system_prompt())

    from api.websocket import broadcast_transcript, broadcast_status_update

    await broadcast_status_update("listening")

    # Read audio file
    audio_bytes = await audio.read()

    # Transcribe
    await broadcast_status_update("thinking")
    transcript = _stt.transcribe(audio_bytes)

    if not transcript:
        return ChatResponse(text="I didn't catch that. Could you try again?")

    # Broadcast user's transcribed text
    await broadcast_transcript("user", transcript)

    # Generate response
    response = await _brain.generate_response(prompt=transcript)

    # Execute tool calls if requested by LLM
    if response.tool_calls and _tool_executor:
        logger.info(f"Executing {len(response.tool_calls)} tool calls...")
        response = await _brain.execute_tool_calls(response.tool_calls, _tool_executor)

    # Generate TTS
    audio_base64 = None
    if _tts and response.text:
        await broadcast_status_update("speaking")
        audio_bytes = await _tts.synthesize(response.text)
        if audio_bytes:
            audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")

    # Save to database
    if _db:
        _db.add_message("user", transcript)
        _db.add_message(
            "assistant",
            response.text,
            provider=response.provider,
            latency_ms=int(response.latency_ms) if response.latency_ms else None,
        )

    # Self-learning: Learn from voice interaction
    if _personality:
        try:
            _personality.learn_from_interaction(transcript, response.text)
        except Exception as e:
            logger.debug(f"Learning error: {e}")

    # Broadcast response
    await broadcast_transcript("assistant", response.text, {
        "provider": response.provider,
        "latency_ms": response.latency_ms,
    })
    await broadcast_status_update("idle")

    return ChatResponse(
        text=response.text,
        audio_base64=audio_base64,
        intent=response.intent,
        provider=response.provider,
        latency_ms=response.latency_ms,
    )


@router.post("/image")
async def chat_image(
    image: UploadFile = File(...),
    prompt: str = Form(default="Analyze this image in detail."),
):
    """
    Upload an image for analysis via Gemini vision.
    """
    if not _vision:
        raise HTTPException(status_code=503, detail="Vision analyzer not available")

    from api.websocket import broadcast_transcript, broadcast_status_update

    await broadcast_status_update("thinking")

    image_bytes = await image.read()
    mime_type = _vision.detect_mime_type(image_bytes)

    # Analyze image
    result = await _vision.analyze_image(image_bytes, prompt=prompt, mime_type=mime_type)

    # Generate TTS for the result
    audio_base64 = None
    if _tts and result:
        await broadcast_status_update("speaking")
        audio_bytes = await _tts.synthesize(result)
        if audio_bytes:
            audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")

    # Save to database
    if _db:
        _db.add_message("user", f"[Image uploaded] {prompt}")
        _db.add_message("assistant", result, provider="gemini")

    await broadcast_transcript("assistant", result, {"provider": "gemini", "type": "vision"})
    await broadcast_status_update("idle")

    return ChatResponse(
        text=result,
        audio_base64=audio_base64,
        provider="gemini",
        intent="vision",
    )


@router.get("/history")
async def get_history(limit: int = 50, offset: int = 0):
    """Get paginated conversation history."""
    if not _db:
        raise HTTPException(status_code=503, detail="Database not initialized")

    messages = _db.get_history(limit=limit, offset=offset)
    total = _db.get_message_count()

    return {
        "messages": messages,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.delete("/history")
async def clear_history():
    """Clear conversation history and brain context."""
    if _brain:
        _brain.clear_history()
    # Note: database history is preserved for safety — only brain context is cleared
    return {"status": "ok", "message": "Conversation context cleared"}
