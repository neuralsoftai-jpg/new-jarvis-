"""
JARVIS Core — Text-to-Speech

Multi-engine TTS with automatic fallback:
  1. Piper TTS (offline, neural, fast) — best quality, Linux-preferred
  2. edge-tts (free Microsoft neural TTS) — excellent quality, works on Windows
  3. pyttsx3 (offline, system voices) — last resort

The engine auto-detects available backends on startup.
"""

import asyncio
import io
import logging
import tempfile
import wave
from pathlib import Path
from typing import Optional

logger = logging.getLogger("jarvis.tts")


import re

def clean_text_for_tts(text: str) -> str:
    """Clean markdown and formatting from text before speech synthesis."""
    if not text:
        return ""
    # Replace code blocks with spoken note
    cleaned = re.sub(r'```[\s\S]*?```', ' Here is the code snippet. ', text)
    # Replace inline code
    cleaned = re.sub(r'`([^`]+)`', r'\1', cleaned)
    # Replace markdown links [text](url) with just text
    cleaned = re.sub(r'\[([^\]]+)\]\([^\)]+\)', r'\1', cleaned)
    # Remove raw URLs
    cleaned = re.sub(r'https?://\S+', '', cleaned)
    # Remove markdown formatting characters (headers, bold, italics, blockquotes)
    cleaned = re.sub(r'[#*_~`>]+', ' ', cleaned)
    # Remove bullet points and numbered list markers at start of lines
    cleaned = re.sub(r'^\s*[-*+]\s+', '', cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r'^\s*\d+\.\s+', '', cleaned, flags=re.MULTILINE)
    # Remove table vertical lines
    cleaned = re.sub(r'\|', ' ', cleaned)
    # Remove excessive symbols/emojis that cause TTS stutter
    cleaned = re.sub(r'[^\w\s.,?!:;\'"–—\-\(\)]', ' ', cleaned, flags=re.UNICODE)
    # Normalize whitespaces
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    return cleaned


class TextToSpeech:
    """
    Text-to-Speech engine with automatic fallback chain.
    
    Produces WAV audio bytes from text. Selects the best available
    TTS engine on initialization.
    """

    def __init__(self, engine: str = "auto", voice: str = "en-US-AriaNeural"):
        """
        Initialize the TTS engine.
        
        Args:
            engine: Which engine to use: 'auto', 'piper', 'edge-tts', 'pyttsx3'
            voice: Voice identifier (interpretation depends on engine)
        """
        self.requested_engine = engine
        self.voice = voice
        self.active_engine: Optional[str] = None
        self._pyttsx3_engine = None

        self._detect_engine()

    def _detect_engine(self):
        """Detect and select the best available TTS engine."""
        engines_to_try = []

        if self.requested_engine == "auto":
            engines_to_try = ["piper", "edge-tts", "pyttsx3"]
        else:
            engines_to_try = [self.requested_engine]

        for engine in engines_to_try:
            if engine == "piper" and self._check_piper():
                self.active_engine = "piper"
                break
            elif engine == "edge-tts" and self._check_edge_tts():
                self.active_engine = "edge-tts"
                break
            elif engine == "pyttsx3" and self._check_pyttsx3():
                self.active_engine = "pyttsx3"
                break

        if self.active_engine:
            logger.info(f"TTS engine selected: {self.active_engine}")
        else:
            logger.error("No TTS engine available! Install edge-tts: pip install edge-tts")

    def _check_piper(self) -> bool:
        """Check if Piper TTS is available."""
        try:
            import subprocess
            result = subprocess.run(
                ["piper", "--help"],
                capture_output=True, timeout=5
            )
            return result.returncode == 0
        except (FileNotFoundError, subprocess.TimeoutExpired, Exception):
            logger.debug("Piper TTS not available")
            return False

    def _check_edge_tts(self) -> bool:
        """Check if edge-tts is available."""
        try:
            import edge_tts  # noqa: F401
            return True
        except ImportError:
            logger.debug("edge-tts not installed")
            return False

    def _check_pyttsx3(self) -> bool:
        """Check if pyttsx3 is available."""
        try:
            import pyttsx3
            self._pyttsx3_engine = pyttsx3.init()
            return True
        except Exception:
            logger.debug("pyttsx3 not available")
            return False

    async def synthesize(self, text: str) -> Optional[bytes]:
        """
        Convert text to speech audio (WAV/MP3 bytes).
        
        Args:
            text: Text to convert to speech
            
        Returns:
            Audio bytes, or None if synthesis fails
        """
        if not text or not text.strip():
            return None

        # Clean markdown, URLs, and code blocks for smooth speech
        clean_text = clean_text_for_tts(text)
        if not clean_text:
            return None

        if not self.active_engine:
            logger.error("No TTS engine available")
            return None

        try:
            if self.active_engine == "piper":
                return await self._synthesize_piper(clean_text)
            elif self.active_engine == "edge-tts":
                return await self._synthesize_edge_tts(clean_text)
            elif self.active_engine == "pyttsx3":
                return await self._synthesize_pyttsx3(clean_text)
        except Exception as e:
            logger.error(f"TTS synthesis failed ({self.active_engine}): {e}")
            # Try fallback
            return await self._try_fallback(clean_text)

        return None

    async def _synthesize_edge_tts(self, text: str) -> Optional[bytes]:
        """Synthesize using edge-tts (Microsoft neural TTS)."""
        import edge_tts

        communicate = edge_tts.Communicate(text, self.voice)

        # Collect all audio chunks
        audio_chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_chunks.append(chunk["data"])

        if audio_chunks:
            audio_data = b"".join(audio_chunks)
            logger.debug(f"edge-tts synthesized {len(audio_data)} bytes for: {text[:50]}...")
            return audio_data

        return None

    async def _synthesize_piper(self, text: str) -> Optional[bytes]:
        """Synthesize using Piper TTS (subprocess)."""
        import subprocess

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp_path = tmp.name

        try:
            process = await asyncio.create_subprocess_exec(
                "piper",
                "--model", self.voice,
                "--output_file", tmp_path,
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await asyncio.wait_for(
                process.communicate(input=text.encode("utf-8")),
                timeout=30
            )

            if process.returncode == 0:
                audio_data = Path(tmp_path).read_bytes()
                logger.debug(f"Piper synthesized {len(audio_data)} bytes")
                return audio_data
            else:
                logger.error(f"Piper failed: {stderr.decode()}")
                return None
        except asyncio.TimeoutError:
            logger.error("Piper TTS timed out")
            return None
        finally:
            Path(tmp_path).unlink(missing_ok=True)

    async def _synthesize_pyttsx3(self, text: str) -> Optional[bytes]:
        """Synthesize using pyttsx3 (offline, system voices)."""

        def _run_pyttsx3():
            import pyttsx3

            engine = pyttsx3.init()
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                tmp_path = tmp.name

            try:
                engine.save_to_file(text, tmp_path)
                engine.runAndWait()
                return Path(tmp_path).read_bytes()
            finally:
                Path(tmp_path).unlink(missing_ok=True)
                engine.stop()

        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _run_pyttsx3)

    async def _try_fallback(self, text: str) -> Optional[bytes]:
        """Try fallback engines if the primary engine fails."""
        fallback_order = ["edge-tts", "pyttsx3"]
        original = self.active_engine

        for engine in fallback_order:
            if engine == original:
                continue
            logger.info(f"Trying fallback TTS engine: {engine}")
            self.active_engine = engine
            try:
                result = await self.synthesize(text)
                if result:
                    logger.info(f"Fallback to {engine} succeeded")
                    return result
            except Exception:
                continue

        self.active_engine = original
        logger.error("All TTS fallback engines failed")
        return None

    def get_available_voices(self) -> list[dict]:
        """List available voices for the current engine."""
        if self.active_engine == "pyttsx3" and self._pyttsx3_engine:
            voices = self._pyttsx3_engine.getProperty("voices")
            return [{"id": v.id, "name": v.name} for v in voices]
        elif self.active_engine == "edge-tts":
            # Common edge-tts voices
            return [
                {"id": "en-US-AriaNeural", "name": "Aria (US English, Female)"},
                {"id": "en-US-GuyNeural", "name": "Guy (US English, Male)"},
                {"id": "en-GB-SoniaNeural", "name": "Sonia (British English, Female)"},
                {"id": "hi-IN-SwaraNeural", "name": "Swara (Hindi, Female)"},
                {"id": "hi-IN-MadhurNeural", "name": "Madhur (Hindi, Male)"},
            ]
        return []

    @property
    def status(self) -> dict:
        """Return current TTS engine status."""
        return {
            "engine": self.active_engine,
            "voice": self.voice,
            "available": self.active_engine is not None,
        }
