"""
JARVIS Core — Vision (Gemini Multimodal Image Analysis)

Handles image analysis via Google Gemini's multimodal API.
Accepts image bytes + optional text prompt, returns natural language description.
"""

import logging
from typing import Optional

logger = logging.getLogger("jarvis.vision")


class VisionAnalyzer:
    """
    Image analysis engine using Google Gemini multimodal API.
    
    Accepts images in common formats (JPEG, PNG, WebP, GIF) 
    and returns natural language analysis/descriptions.
    """

    def __init__(self, api_key: str = "", model: str = "gemini-2.5-flash"):
        """
        Initialize the Vision Analyzer.
        
        Args:
            api_key: Google AI Studio / Gemini API key
            model: Gemini model to use (must support multimodal input)
        """
        self.api_key = api_key
        self.model = model
        self._mode = None
        if api_key:
            self._init_client()

    def _init_client(self):
        """Initialize the Gemini client."""
        try:
            from google import genai
            self._client = genai.Client(api_key=self.api_key)
            self._mode = "genai"
            logger.info(f"Vision analyzer initialized via google-genai (model: {self.model})")
        except Exception:
            try:
                import google.generativeai as genai_legacy
                genai_legacy.configure(api_key=self.api_key)
                self._client = genai_legacy.GenerativeModel(self.model)
                self._mode = "generativeai"
                logger.info(f"Vision analyzer initialized via google-generativeai (model: {self.model})")
            except Exception as e:
                self._mode = "rest"
                logger.info(f"Vision analyzer initialized via HTTP REST API (model: {self.model})")

    async def analyze_image(
        self,
        image_bytes: bytes,
        prompt: Optional[str] = None,
        mime_type: str = "image/jpeg",
    ) -> str:
        """
        Analyze an image and return a natural language description.
        
        Args:
            image_bytes: Raw image file bytes (JPEG, PNG, WebP, GIF)
            prompt: Optional specific question about the image
            mime_type: MIME type of the image (auto-detected if not specified)
            
        Returns:
            Analysis text from Gemini, or error message
        """
        if not self.api_key and not self._client:
            return "Vision analysis is unavailable — Gemini API key not configured."

        if not image_bytes:
            return "No image data provided."

        # Default prompt if none specified
        if not prompt:
            prompt = (
                "Analyze this image in detail. Describe what you see, including any text, "
                "objects, people, colors, and notable elements. Be concise but thorough."
            )

        try:
            if self._mode == "genai":
                from google.genai.types import Part
                image_part = Part.from_bytes(data=image_bytes, mime_type=mime_type)
                response = self._client.models.generate_content(
                    model=self.model,
                    contents=[image_part, prompt],
                )
                result = response.text or "I couldn't analyze this image."
            elif self._mode == "generativeai":
                image_part = {"mime_type": mime_type, "data": image_bytes}
                response = self._client.generate_content([prompt, image_part])
                result = response.text or "I couldn't analyze this image."
            else:
                import base64, requests
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
                payload = {
                    "contents": [{
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": mime_type, "data": base64.b64encode(image_bytes).decode("utf-8")}}
                        ]
                    }]
                }
                resp = requests.post(url, json=payload, timeout=20)
                resp.raise_for_status()
                data = resp.json()
                result = data["candidates"][0]["content"]["parts"][0]["text"]

            logger.info(f"Vision analysis complete: {result[:80]}...")
            return result

        except Exception as e:
            error_msg = f"Image analysis failed: {e}"
            logger.error(error_msg)
            return error_msg

    def detect_mime_type(self, image_bytes: bytes) -> str:
        """
        Detect the MIME type of image bytes from magic bytes.
        
        Args:
            image_bytes: Raw image file bytes
            
        Returns:
            MIME type string
        """
        if image_bytes[:8] == b'\x89PNG\r\n\x1a\n':
            return "image/png"
        elif image_bytes[:2] == b'\xff\xd8':
            return "image/jpeg"
        elif image_bytes[:4] == b'RIFF' and image_bytes[8:12] == b'WEBP':
            return "image/webp"
        elif image_bytes[:6] in (b'GIF87a', b'GIF89a'):
            return "image/gif"
        else:
            return "image/jpeg"  # default fallback

    @property
    def is_available(self) -> bool:
        """Check if vision analysis is available."""
        return self._client is not None
