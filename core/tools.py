"""
JARVIS Core — Tool Executor and Built-in Tools

Provides tool definitions and execution capabilities for:
- File creation & writing (Notepad, Python, Markdown, etc.)
- Conversation history exporting
- File reading & directory inspection
"""

import json
import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import config

logger = logging.getLogger("jarvis.tools")


# Available tools definitions (OpenAI / Groq function calling schema)
TOOL_DEFINITIONS = [
    {
        "type": "function",
        "function": {
            "name": "create_skill",
            "description": "Create a new self-updating Python skill/capability for JARVIS. Code is automatically validated in an isolated sandbox before registration.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name of the skill, e.g. 'get_weather', 'crypto_tracker', 'daily_quote'.",
                    },
                    "description": {
                        "type": "string",
                        "description": "Brief summary of what the skill does.",
                    },
                    "functionality_prompt": {
                        "type": "string",
                        "description": "Detailed requirements of the skill.",
                    },
                },
                "required": ["name", "description", "functionality_prompt"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_file",
            "description": "Create a new file on the local computer (such as a notepad .txt file, python script, or document) and write content to it.",
            "parameters": {
                "type": "object",
                "properties": {
                    "filename": {
                        "type": "string",
                        "description": "The name or relative path of the file to create, e.g., 'conversation_history.txt', 'notes.txt', 'test.py'.",
                    },
                    "content": {
                        "type": "string",
                        "description": "The text or code content to write into the file.",
                    },
                },
                "required": ["filename", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "export_history_to_file",
            "description": "Export all past conversation history and memories from the database into a notepad .txt file.",
            "parameters": {
                "type": "object",
                "properties": {
                    "filename": {
                        "type": "string",
                        "description": "Optional name for the history file, defaults to 'jarvis_history.txt'.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Read and return the text contents of a local file (such as crypto_project_idea.txt, notes.txt, or python files).",
            "parameters": {
                "type": "object",
                "properties": {
                    "filename": {
                        "type": "string",
                        "description": "The path or name of the file to read, e.g., 'crypto_project_idea.txt', 'notes.txt'.",
                    },
                },
                "required": ["filename"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_memory_and_notes",
            "description": "Search saved project notes, idea files (.txt, .md), and past conversation memory in database for any topic or keyword.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The keyword or topic to search for (e.g., 'crypto', 'project idea', 'trading bot', 'notes').",
                    },
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_files",
            "description": "List files in the project or data directory.",
            "parameters": {
                "type": "object",
                "properties": {
                    "directory": {
                        "type": "string",
                        "description": "Directory to list, defaults to project root.",
                    },
                },
            },
        },
    },
]


class ToolExecutor:
    """Executes tool function calls on behalf of JARVIS."""

    def __init__(self, db_manager=None, skill_manager=None):
        self.db = db_manager
        self.skill_manager = skill_manager
        self.base_dir = config.BASE_DIR

    async def execute(self, name: str, arguments: dict) -> dict:
        """Execute a tool by name with arguments."""
        logger.info(f"Executing tool '{name}' with args: {arguments}")

        try:
            if name == "create_skill":
                if not self.skill_manager:
                    return {"status": "error", "message": "Skill manager not initialized"}
                return await self.skill_manager.create_skill(
                    name=arguments.get("name", ""),
                    description=arguments.get("description", ""),
                    request_prompt=arguments.get("functionality_prompt", ""),
                )
            elif name == "create_file":
                return await self._create_file(
                    filename=arguments.get("filename", "notes.txt"),
                    content=arguments.get("content", ""),
                )
            elif name == "export_history_to_file":
                return await self._export_history(
                    filename=arguments.get("filename", "jarvis_history.txt")
                )
            elif name == "read_file":
                return await self._read_file(filename=arguments.get("filename", ""))
            elif name == "search_memory_and_notes":
                return await self._search_memory_and_notes(query=arguments.get("query", ""))
            elif name == "list_files":
                return await self._list_files(directory=arguments.get("directory", "."))
            else:
                return {"status": "error", "message": f"Unknown tool '{name}'"}
        except Exception as e:
            logger.error(f"Error executing tool '{name}': {e}")
            return {"status": "error", "error": str(e)}

    async def _create_file(self, filename: str, content: str) -> dict:
        """Create or update a file."""
        file_path = self.base_dir / filename
        # Ensure parent folder exists
        file_path.parent.mkdir(parents=True, exist_ok=True)

        file_path.write_text(content, encoding="utf-8")
        logger.info(f"File created successfully: {file_path.resolve()}")

        return {
            "status": "success",
            "message": f"File '{filename}' created successfully.",
            "absolute_path": str(file_path.resolve()),
            "size_bytes": len(content.encode("utf-8")),
        }

    async def _export_history(self, filename: str) -> dict:
        """Export all conversation history from database to a notepad file."""
        if not self.db:
            return {"status": "error", "message": "Database not available"}

        history = self.db.get_history(limit=500, offset=0)
        lines = [
            "=" * 60,
            f"  JARVIS CONVERSATION HISTORY EXPORT",
            f"  Export Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
            f"  Total Messages: {len(history)}",
            "=" * 60,
            "",
        ]

        for msg in reversed(history):
            role_label = "USER" if msg.get("role") == "user" else "JARVIS"
            time_str = msg.get("timestamp", "")
            lines.append(f"[{time_str}] {role_label}:")
            lines.append(f"{msg.get('content', '')}")
            lines.append("-" * 40)

        export_content = "\n".join(lines)
        file_path = self.base_dir / filename
        file_path.write_text(export_content, encoding="utf-8")

        return {
            "status": "success",
            "message": f"Exported {len(history)} messages to '{filename}'",
            "path": str(file_path.resolve()),
        }

    async def _resolve_file(self, filename: str) -> Optional[Path]:
        """Find a file even if only partial name or extension is given."""
        if not filename:
            return None
        target = self.base_dir / filename
        if target.exists() and target.is_file():
            return target

        clean_name = filename.lower().replace(" ", "_").replace("-", "_")
        for f in self.base_dir.rglob("*"):
            if f.is_file() and not any(p.startswith(".") for p in f.parts):
                f_name = f.name.lower().replace(" ", "_").replace("-", "_")
                if clean_name in f_name or f.stem.lower() in clean_name:
                    return f
        return None

    async def _read_file(self, filename: str) -> dict:
        """Read a file with fuzzy resolution."""
        file_path = await self._resolve_file(filename)
        if not file_path or not file_path.exists():
            return {"status": "error", "message": f"File '{filename}' not found."}

        try:
            content = file_path.read_text(encoding="utf-8", errors="ignore")
            return {
                "status": "success",
                "filename": file_path.name,
                "path": str(file_path.relative_to(self.base_dir)),
                "content": content[:6000],
            }
        except Exception as e:
            return {"status": "error", "message": f"Error reading '{filename}': {e}"}

    async def _search_memory_and_notes(self, query: str) -> dict:
        """Search both workspace note files (.txt, .md) and database conversation history."""
        results = {"workspace_files": [], "conversation_memory": []}
        q = query.lower()

        # 1. Search text & markdown files in workspace
        for ext in ["*.txt", "*.md", "*.json"]:
            for f in self.base_dir.glob(ext):
                if f.is_file() and not f.name.startswith("."):
                    try:
                        content = f.read_text(encoding="utf-8", errors="ignore")
                        if q in content.lower() or any(term in f.name.lower() for term in q.split()):
                            # Take matching excerpt
                            lines = [line.strip() for line in content.splitlines() if line.strip()]
                            excerpt = "\n".join(lines[:25])
                            results["workspace_files"].append({
                                "filename": f.name,
                                "preview": excerpt[:2000],
                            })
                    except Exception:
                        pass

        # 2. Search database messages
        if self.db:
            try:
                history = self.db.get_history(limit=100)
                matched_msgs = []
                for msg in history:
                    c = (msg.get("content") or "").lower()
                    if any(term in c for term in q.split() if len(term) > 2):
                        matched_msgs.append({
                            "role": msg.get("role"),
                            "content": msg.get("content")[:300],
                            "timestamp": msg.get("timestamp"),
                        })
                results["conversation_memory"] = matched_msgs[-5:]
            except Exception as e:
                logger.debug(f"DB search error: {e}")

        return {
            "status": "success",
            "query": query,
            "results": results,
            "summary": f"Found {len(results['workspace_files'])} matching files and {len(results['conversation_memory'])} memory entries.",
        }

    async def _list_files(self, directory: str) -> dict:
        """List files in directory."""
        dir_path = self.base_dir / directory
        if not dir_path.exists() or not dir_path.is_dir():
            return {"status": "error", "message": f"Directory '{directory}' not found."}

        files = [f.name for f in dir_path.iterdir() if not f.name.startswith(".")]
        return {
            "status": "success",
            "directory": str(dir_path.name),
            "files": files[:50],
        }
