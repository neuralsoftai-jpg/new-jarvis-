"""
JARVIS Skills — Base Skill Interface

All self-generated and modular skills implement this base class.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict


class BaseSkill(ABC):
    """Abstract Base Class for all JARVIS Skills."""

    name: str = "base_skill"
    description: str = "Base skill description"
    version: int = 1

    @abstractmethod
    async def execute(self, **kwargs) -> Any:
        """Execute the skill functionality."""
        pass

    def get_tool_schema(self) -> Dict[str, Any]:
        """Return the OpenAI/Groq function calling schema for this skill."""
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": {
                    "type": "object",
                    "properties": {},
                },
            },
        }
