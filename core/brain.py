"""
JARVIS Core — Brain (LLM Orchestrator)

Routes requests between Groq (fast text & function calling) and Gemini (vision + robust fallback).
Handles conversation context, persistent database history preloading, tool/function calling,
personality injection, intent detection, and seamless bidirectional provider auto-failover.
"""

import json
import logging
import time
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Optional

logger = logging.getLogger("jarvis.brain")


@dataclass
class LLMResponse:
    """Structured response from the Brain."""
    text: str = ""
    tool_calls: list[dict] = field(default_factory=list)
    intent: Optional[str] = None  # 'conversation', 'tool_call', 'self_update'
    provider: str = ""  # 'groq', 'gemini', 'gemini (fallback)', 'groq (fallback)'
    latency_ms: float = 0.0
    error: Optional[str] = None


class Brain:
    """
    LLM Orchestrator — the thinking core of JARVIS.
    
    Features:
    - Primary text reasoning via Groq with sub-second latency
    - Vision & multimodal reasoning via Gemini
    - Seamless bidirectional failover: if Groq or Gemini is down/rate-limited, automatically routes to the other
    - Preloads recent conversation history from SQLite database
    - Tool/function calling with fallback handling
    """

    def __init__(
        self,
        groq_api_key: str = "",
        gemini_api_key: str = "",
        groq_model: str = "qwen/qwen3.8-27b",
        gemini_model: str = "gemini-2.5-flash",
        max_context: int = 20,
        primary_provider: str = "groq",
    ):
        self.groq_api_key = groq_api_key
        self.gemini_api_key = gemini_api_key
        self.groq_model = groq_model
        self.gemini_model = gemini_model
        self.max_context = max_context
        self.primary_provider = primary_provider

        # Conversation history
        self.conversation_history: list[dict] = []

        # System prompt (injected by personality manager)
        self.system_prompt: str = ""

        # Available tools (populated by connector/skill registries)
        self.available_tools: list[dict] = []

        # Health tracking for auto-failover
        self._groq_consecutive_failures = 0
        self._gemini_consecutive_failures = 0
        self._last_failover_time: Optional[float] = None

        # Initialize clients
        self._groq_client = None
        self._gemini_client = None
        self._init_clients()

    def _init_clients(self):
        """Initialize LLM provider clients."""
        # Groq
        if self.groq_api_key:
            try:
                from groq import Groq
                self._groq_client = Groq(api_key=self.groq_api_key)
                logger.info(f"Groq client initialized (model: {self.groq_model})")
            except ImportError:
                logger.warning("groq package not installed")
            except Exception as e:
                logger.error(f"Failed to initialize Groq client: {e}")

        # Gemini
        self._gemini_mode = None
        if self.gemini_api_key:
            try:
                from google import genai
                self._gemini_client = genai.Client(api_key=self.gemini_api_key)
                self._gemini_mode = "genai"
                logger.info(f"Gemini client initialized via google-genai (model: {self.gemini_model})")
            except Exception:
                try:
                    import google.generativeai as genai_legacy
                    genai_legacy.configure(api_key=self.gemini_api_key)
                    self._gemini_client = genai_legacy.GenerativeModel(self.gemini_model)
                    self._gemini_mode = "generativeai"
                    logger.info(f"Gemini client initialized via google-generativeai (model: {self.gemini_model})")
                except Exception as e:
                    self._gemini_mode = "rest"
                    logger.info(f"Gemini initialized via HTTP REST API (model: {self.gemini_model})")

    def load_history_from_db(self, db_manager):
        """Preload conversation history from SQLite database to preserve context."""
        if not db_manager:
            return
        try:
            recent_msgs = db_manager.get_recent_messages(count=self.max_context)
            self.conversation_history = [
                {"role": m["role"], "content": m["content"]}
                for m in recent_msgs
                if m.get("role") in ["user", "assistant"] and m.get("content")
            ]
            logger.info(f"Brain preloaded {len(self.conversation_history)} messages from memory database.")
        except Exception as e:
            logger.warning(f"Could not preload history from DB: {e}")

    def set_system_prompt(self, prompt: str):
        """Set the system prompt (called by PersonalityManager)."""
        self.system_prompt = prompt

    def set_tools(self, tools: list[dict]):
        """Update the available tools list (called by connector/skill registries)."""
        self.available_tools = tools
        logger.info(f"Brain updated with {len(tools)} available tools")

    def add_to_history(self, role: str, content: str):
        """Add a message to conversation history."""
        if not content:
            return
        self.conversation_history.append({"role": role, "content": content})
        # Trim history to max_context
        if len(self.conversation_history) > self.max_context:
            self.conversation_history = self.conversation_history[-self.max_context:]

    def clear_history(self):
        """Clear conversation history."""
        self.conversation_history.clear()

    async def generate_response(
        self,
        prompt: str,
        image: Optional[bytes] = None,
        image_mime_type: str = "image/jpeg",
        tools: Optional[list[dict]] = None,
    ) -> LLMResponse:
        """
        Generate a response from the LLM with automatic bidirectional failover.
        
        Routing logic:
        1. If image is provided → try Gemini (multimodal). If Gemini fails, notify cleanly.
        2. If text request:
           - Try primary provider (Groq by default, or Gemini if configured).
           - If primary fails (rate-limit, timeout, network error), automatically failover to secondary provider.
           - If secondary was primary and failed, automatically failover to primary.
        """
        if tools is None:
            tools = self.available_tools

        # Add user message to history
        self.add_to_history("user", prompt)

        # Image provided -> Route to Gemini
        if image is not None:
            if self._gemini_client:
                response = await self._call_gemini(prompt, image, image_mime_type)
            else:
                response = LLMResponse(
                    text="Vision is currently unavailable because Gemini API is not configured.",
                    error="Gemini not configured for vision",
                )
            response.intent = self._detect_intent(prompt, response)
            if response.text:
                self.add_to_history("assistant", response.text)
            return response

        # Text request -> Decide routing order
        primary = self.primary_provider.lower()
        if primary == "gemini" and self._gemini_client:
            # Gemini primary -> Groq fallback
            response = await self._call_gemini_text(prompt, tools)
            if response.error and self._groq_client:
                logger.warning(f"Gemini failed ({response.error}), auto-switching to Groq")
                response = await self._call_groq(prompt, tools)
                if not response.error:
                    response.provider = "groq (fallback)"
        else:
            # Groq primary -> Gemini fallback
            if self._groq_client:
                response = await self._call_groq(prompt, tools)
                if response.error and self._gemini_client:
                    logger.warning(f"Groq failed ({response.error}), auto-switching to Gemini fallback")
                    self._groq_consecutive_failures += 1
                    response = await self._call_gemini_text(prompt, tools)
                    if not response.error:
                        response.provider = "gemini (fallback)"
                elif not response.error:
                    self._groq_consecutive_failures = 0
            elif self._gemini_client:
                response = await self._call_gemini_text(prompt, tools)
            else:
                response = LLMResponse(
                    text="I'm sorry, but no LLM provider is active. Please check your GROQ_API_KEY or GEMINI_API_KEY in the .env file.",
                    error="No LLM provider available",
                )

        # Detect intent
        response.intent = self._detect_intent(prompt, response)

        # Add assistant response to history
        if response.text:
            self.add_to_history("assistant", response.text)

        return response

    async def _call_groq(self, prompt: str, tools: list[dict]) -> LLMResponse:
        """Call Groq API for text generation with optional tool calling."""
        start = time.time()
        try:
            messages = self._build_messages()
            if not messages:
                messages = [{"role": "user", "content": prompt or "Hello"}]

            kwargs: dict[str, Any] = {
                "model": self.groq_model,
                "messages": messages,
                "temperature": 0.7,
                "max_tokens": 2048,
            }

            if tools:
                kwargs["tools"] = tools
                kwargs["tool_choice"] = "auto"

            response = self._groq_client.chat.completions.create(**kwargs)

            choice = response.choices[0]
            text = choice.message.content or ""
            tool_calls = []

            if choice.message.tool_calls:
                for tc in choice.message.tool_calls:
                    try:
                        args = json.loads(tc.function.arguments) if tc.function.arguments else {}
                    except Exception:
                        args = {}
                    tool_calls.append({
                        "id": tc.id,
                        "name": tc.function.name,
                        "arguments": args,
                    })

            latency = (time.time() - start) * 1000
            return LLMResponse(
                text=text,
                tool_calls=tool_calls,
                provider="groq",
                latency_ms=latency,
            )

        except Exception as e:
            latency = (time.time() - start) * 1000
            logger.error(f"Groq API call failed: {e}")
            return LLMResponse(error=str(e), provider="groq", latency_ms=latency)

    async def _call_gemini(
        self, prompt: str, image: bytes, image_mime_type: str = "image/jpeg"
    ) -> LLMResponse:
        """Call Gemini API for multimodal (image + text) generation."""
        start = time.time()
        try:
            text = ""
            if self._gemini_mode == "genai":
                from google.genai.types import Part
                image_part = Part.from_bytes(data=image, mime_type=image_mime_type)
                contents = []
                if self.system_prompt:
                    contents.append(f"[System]: {self.system_prompt}\n\n")
                contents.append(image_part)
                contents.append(prompt)
                response = self._gemini_client.models.generate_content(
                    model=self.gemini_model, contents=contents
                )
                text = response.text or ""
            elif self._gemini_mode == "generativeai":
                image_part = {"mime_type": image_mime_type, "data": image}
                prompt_text = f"[System]: {self.system_prompt}\n\n{prompt}" if self.system_prompt else prompt
                response = self._gemini_client.generate_content([prompt_text, image_part])
                text = response.text or ""
            else:
                import base64, requests
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.gemini_model}:generateContent?key={self.gemini_api_key}"
                prompt_text = f"[System]: {self.system_prompt}\n\n{prompt}" if self.system_prompt else prompt
                payload = {
                    "contents": [{
                        "parts": [
                            {"text": prompt_text},
                            {"inline_data": {"mime_type": image_mime_type, "data": base64.b64encode(image).decode("utf-8")}}
                        ]
                    }]
                }
                resp = requests.post(url, json=payload, timeout=20)
                resp.raise_for_status()
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]

            latency = (time.time() - start) * 1000
            return LLMResponse(text=text, provider="gemini", latency_ms=latency)

        except Exception as e:
            latency = (time.time() - start) * 1000
            logger.error(f"Gemini API call failed: {e}")
            return LLMResponse(error=str(e), provider="gemini", latency_ms=latency)

    async def _call_gemini_text(self, prompt: str, tools: list[dict] = None) -> LLMResponse:
        """Call Gemini API for text-only generation with fallback support."""
        start = time.time()
        try:
            prompt_text = ""
            if self.system_prompt:
                prompt_text += f"[System]: {self.system_prompt}\n\n"

            if self.conversation_history:
                for msg in self.conversation_history:
                    role_label = "User" if msg["role"] == "user" else "JARVIS"
                    prompt_text += f"[{role_label}]: {msg['content']}\n"
            elif prompt:
                prompt_text += prompt

            if not prompt_text:
                prompt_text = prompt or "Hello"

            text = ""
            if self._gemini_mode == "genai":
                response = self._gemini_client.models.generate_content(
                    model=self.gemini_model, contents=[prompt_text]
                )
                text = response.text or ""
            elif self._gemini_mode == "generativeai":
                response = self._gemini_client.generate_content(prompt_text)
                text = response.text or ""
            else:
                import requests
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.gemini_model}:generateContent?key={self.gemini_api_key}"
                resp = requests.post(url, json={"contents": [{"parts": [{"text": prompt_text}]}]}, timeout=15)
                resp.raise_for_status()
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]

            latency = (time.time() - start) * 1000
            return LLMResponse(text=text, provider="gemini", latency_ms=latency)

        except Exception as e:
            latency = (time.time() - start) * 1000
            logger.error(f"Gemini text call failed: {e}")
            return LLMResponse(error=str(e), provider="gemini", latency_ms=latency)

    def _build_messages(self) -> list[dict]:
        """Build the messages array for Groq API (OpenAI-compatible format)."""
        messages = []
        if self.system_prompt:
            messages.append({"role": "system", "content": self.system_prompt})
        messages.extend(self.conversation_history)
        return messages

    def _detect_intent(self, prompt: str, response: LLMResponse) -> str:
        """Detect the intent of the interaction."""
        if response.tool_calls:
            return "tool_call"

        self_update_keywords = [
            "add a", "create a", "build a", "make a",
            "update the", "modify the", "change the",
            "delete the", "remove the",
            "new skill", "new feature", "add feature",
            "add skill", "update skill", "delete skill",
        ]
        prompt_lower = prompt.lower()
        for keyword in self_update_keywords:
            if keyword in prompt_lower and any(
                word in prompt_lower for word in ["skill", "feature", "ability", "function", "capability"]
            ):
                return "self_update"

        return "conversation"

    async def execute_tool_calls(
        self, tool_calls: list[dict], tool_executor: Any
    ) -> LLMResponse:
        """
        Execute tool calls and feed results back to the LLM for a final response.
        If Groq fails during tool response synthesis, automatically fallbacks to Gemini.
        """
        tool_results = []
        for tc in tool_calls:
            try:
                result = await tool_executor.execute(tc["name"], tc.get("arguments", {}))
                tool_results.append({
                    "tool_call_id": tc.get("id", "tc_1"),
                    "role": "tool",
                    "name": tc["name"],
                    "content": json.dumps(result) if not isinstance(result, str) else result,
                })
            except Exception as e:
                tool_results.append({
                    "tool_call_id": tc.get("id", "tc_1"),
                    "role": "tool",
                    "name": tc["name"],
                    "content": f"Error executing tool: {e}",
                })

        # 1. Try formulating final answer with Groq
        if self._groq_client:
            try:
                messages = self._build_messages()
                messages.append({
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        {
                            "id": tc.get("id", "tc_1"),
                            "type": "function",
                            "function": {
                                "name": tc["name"],
                                "arguments": json.dumps(tc.get("arguments", {})),
                            },
                        }
                        for tc in tool_calls
                    ],
                })
                messages.extend(tool_results)

                response = self._groq_client.chat.completions.create(
                    model=self.groq_model,
                    messages=messages,
                    temperature=0.7,
                    max_tokens=2048,
                )

                text = response.choices[0].message.content or ""
                self.add_to_history("assistant", text)
                return LLMResponse(text=text, provider="groq", intent="tool_call")

            except Exception as e:
                logger.warning(f"Groq tool synthesis failed ({e}), falling back to Gemini synthesis")

        # 2. Fallback to Gemini for synthesis
        if self._gemini_client:
            try:
                summary_prompt = (
                    f"The user requested an action which produced these tool results:\n"
                    f"{json.dumps(tool_results, indent=2)}\n\n"
                    f"Please answer the user's question directly and crisply in 1-2 sentences based on these results."
                )
                gemini_res = await self._call_gemini_text(summary_prompt)
                if gemini_res.text:
                    self.add_to_history("assistant", gemini_res.text)
                    return LLMResponse(text=gemini_res.text, provider="gemini (fallback)", intent="tool_call")
            except Exception as e:
                logger.error(f"Gemini tool fallback failed: {e}")

        # 3. Direct result summary if both fail
        summary = "\n".join(
            f"- {tr['name']}: {tr['content'][:300]}" for tr in tool_results
        )
        return LLMResponse(text=f"Here are the tool results:\n{summary}", intent="tool_call", provider="local")

    @property
    def status(self) -> dict:
        """Return current brain status."""
        return {
            "groq_available": self._groq_client is not None,
            "gemini_available": self._gemini_client is not None,
            "primary_provider": self.primary_provider,
            "groq_model": self.groq_model,
            "gemini_model": self.gemini_model,
            "conversation_length": len(self.conversation_history),
            "tools_count": len(self.available_tools),
            "groq_failures": self._groq_consecutive_failures,
        }

