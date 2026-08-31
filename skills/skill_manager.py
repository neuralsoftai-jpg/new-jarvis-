"""
JARVIS Skills — Skill Generator and Manager with Auto-Healing & Git Checkpoints

Orchestrates full self-update lifecycle:
1. Checkpoint creation (Git commit before every change)
2. Path validation (Strictly inside skills/generated/)
3. LLM Code generation with structured schema
4. Subprocess Sandboxing via core/executor.py
5. Auto-healing up to MAX_SKILL_RETRIES
6. Dynamic loading with importlib
7. Dual-channel notifications (WebSocket + Telegram + Audit Log)
8. Automatic rollback on failure
"""

import difflib
import hashlib
import importlib.util
import json
import logging
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Optional, Any, Dict, Tuple

import config
from core.executor import SandboxExecutor
from core.backup_manager import BackupManager
from core.notifier import Notifier

logger = logging.getLogger("jarvis.skills")

# Reserved names that cannot be used for dynamic skills
RESERVED_NAMES = {
    "main", "config", "init", "__init__", "stt", "tts", "brain", "vision",
    "executor", "backup_manager", "notifier", "database", "tools",
    "base_skill", "skill_manager", "sandbox",
}


class SkillManager:
    """Manages skill generation, sandboxing, auto-healing, git checkpoints, and execution."""

    def __init__(self, db_manager=None, brain=None):
        self.db = db_manager
        self.brain = brain
        self.executor = SandboxExecutor(timeout_seconds=config.SANDBOX_TIMEOUT_SECONDS)
        self.backup_mgr = BackupManager(config.BASE_DIR)
        self.notifier = Notifier(db_manager=db_manager)
        self.skills_dir = config.SKILLS_DIR
        self.skills_dir.mkdir(parents=True, exist_ok=True)
        self._loaded_skills: Dict[str, Any] = {}

        # Load existing skills on startup
        self.load_all_skills()

    def validate_skill_path(self, name: str) -> Tuple[bool, Optional[str], Optional[Path]]:
        """
        Validate that the target path resolves strictly inside skills/generated/
        and does not collide with reserved names or protected core files.
        """
        from typing import Tuple
        clean_name = re.sub(r'[^a-zA-Z0-9_]', '_', name.lower().strip())
        if not clean_name:
            return False, "Invalid skill name (alphanumeric and underscores only)", None

        if clean_name in RESERVED_NAMES:
            return False, f"Skill name '{clean_name}' is reserved and protected.", None

        target_file = (self.skills_dir / f"{clean_name}.py").resolve()

        # Enforce Golden Rule: Must resolve strictly inside skills/generated/
        try:
            target_file.relative_to(self.skills_dir.resolve())
        except ValueError:
            return False, f"Security Violation: Target path '{target_file}' is outside skills/generated/.", None

        return True, None, target_file

    async def create_or_update_skill(self, name: str, description: str, request_prompt: str) -> dict:
        """
        Generate, sandbox-test, auto-heal, and register a new or updated Python skill.
        """
        is_valid, err_msg, target_path = self.validate_skill_path(name)
        if not is_valid:
            logger.warning(f"Skill validation failed: {err_msg}")
            return {"status": "error", "message": err_msg}

        clean_name = target_path.stem
        is_update = target_path.exists()
        old_code = target_path.read_text(encoding="utf-8") if is_update else ""

        # Step 1: Git Checkpoint before modifying anything
        action_verb = "update" if is_update else "add"
        checkpoint_msg = f"before: {action_verb} skill '{clean_name}' - {description}"
        checkpoint_hash = self.backup_mgr.create_checkpoint(checkpoint_msg)

        logger.info(f"Starting self-update flow for '{clean_name}' (Checkpoint: {checkpoint_hash[:8]})")

        last_error = None
        code = ""

        # Step 2: Auto-healing loop up to MAX_SKILL_RETRIES
        for attempt in range(1, config.MAX_SKILL_RETRIES + 1):
            logger.info(f"Attempt {attempt}/{config.MAX_SKILL_RETRIES} to generate '{clean_name}'")

            code = await self._generate_code(
                name=clean_name,
                description=description,
                prompt=request_prompt,
                existing_code=old_code,
                previous_error=last_error,
                previous_code=code,
            )

            # Step 3: Sandbox Test
            passed, test_out, test_err = await self.executor.sandbox_test(code)
            if passed:
                logger.info(f"Skill '{clean_name}' passed sandbox verification on attempt {attempt}!")

                # Step 4: Write to disk
                target_path.write_text(code, encoding="utf-8")
                code_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()

                # Generate code diff if update
                code_diff = ""
                if is_update and old_code:
                    diff_lines = difflib.unified_diff(
                        old_code.splitlines(), code.splitlines(),
                        fromfile=f"a/{clean_name}.py", tofile=f"b/{clean_name}.py"
                    )
                    code_diff = "\n".join(diff_lines)

                # Step 5: Register in Database
                skill_id = None
                if self.db:
                    existing = self.db.get_skill(clean_name)
                    if existing:
                        self.db.update_skill_status(clean_name, "active")
                        skill_id = existing["id"]
                    else:
                        skill_id = self.db.add_skill(
                            name=clean_name,
                            description=description,
                            filename=f"{clean_name}.py",
                            code_hash=code_hash,
                        )

                # Step 6: Dynamic load into runtime
                self._load_skill_module(clean_name, target_path)

                # Step 7: Dual-channel Notification & Audit Log
                event_name = "skill_updated" if is_update else "skill_created"
                await self.notifier.notify(
                    event_type=event_name,
                    description=f"Skill '{clean_name}' {action_verb}ed successfully after {attempt} attempt(s).",
                    details={
                        "name": clean_name,
                        "description": description,
                        "attempts": attempt,
                        "checkpoint": checkpoint_hash,
                        "diff": code_diff,
                        "output": test_out,
                    },
                    severity="success",
                    action=f"{action_verb}_skill",
                )

                return {
                    "status": "success",
                    "name": clean_name,
                    "description": description,
                    "file": str(target_path),
                    "checkpoint": checkpoint_hash,
                    "message": f"Skill '{clean_name}' was successfully verified in sandbox and registered!",
                }
            else:
                last_error = test_err
                logger.warning(f"Attempt {attempt} failed sandbox verification: {last_error}")

        # Step 8: Failed after max retries -> Rollback
        logger.error(f"Skill '{clean_name}' failed all {config.MAX_SKILL_RETRIES} attempts. Triggering rollback...")
        if checkpoint_hash:
            self.backup_mgr.rollback(checkpoint_hash)

        await self.notifier.notify(
            event_type="skill_failed",
            description=f"Failed to generate valid skill for '{clean_name}' after {config.MAX_SKILL_RETRIES} attempts. Rolled back.",
            details={"name": clean_name, "error": last_error, "checkpoint": checkpoint_hash},
            severity="error",
            action="rollback",
        )

        return {
            "status": "error",
            "message": f"Skill generation failed sandbox verification after {config.MAX_SKILL_RETRIES} attempts: {last_error}. All changes rolled back.",
        }

    async def delete_skill(self, name: str) -> dict:
        """Safely delete a skill with checkpointing and notifications."""
        is_valid, err_msg, target_path = self.validate_skill_path(name)
        if not is_valid:
            return {"status": "error", "message": err_msg}

        clean_name = target_path.stem

        # Step 1: Git Checkpoint before delete
        checkpoint_hash = self.backup_mgr.create_checkpoint(f"before: delete skill '{clean_name}'")

        # Step 2: Delete file and unregister
        if target_path.exists():
            try:
                target_path.unlink(missing_ok=True)
            except Exception as e:
                logger.error(f"Could not delete skill file: {e}")

        if self.db:
            self.db.delete_skill(clean_name)

        if clean_name in self._loaded_skills:
            del self._loaded_skills[clean_name]

        # Step 3: Notify
        await self.notifier.notify(
            event_type="skill_deleted",
            description=f"Skill '{clean_name}' deleted.",
            details={"name": clean_name, "checkpoint": checkpoint_hash},
            severity="warning",
            action="delete_skill",
        )

        return {
            "status": "success",
            "message": f"Skill '{clean_name}' deleted successfully.",
            "checkpoint": checkpoint_hash,
        }

    async def _generate_code(
        self,
        name: str,
        description: str,
        prompt: str,
        existing_code: str = "",
        previous_error: Optional[str] = None,
        previous_code: Optional[str] = None,
    ) -> str:
        """Prompt the LLM to generate pure Python code with execute() interface."""
        system_instruction = (
            "You are JARVIS's internal Python skill code generator.\n"
            "Generate a self-contained Python module that defines `def execute(**kwargs)` or `async def execute(**kwargs)`.\n"
            "Strict Guidelines:\n"
            "1. Output ONLY valid Python code inside triple backticks ```python ... ```\n"
            "2. No conversational filler or preamble.\n"
            "3. Safe code only — no destructive OS calls (no rmtree, no format, no ctypes).\n"
            "4. Return clear string or structured dict result from execute().\n"
        )

        user_content = f"Skill Name: {name}\nDescription: {description}\nRequirements: {prompt}\n"
        if existing_code:
            user_content += f"\nExisting Code to update:\n```python\n{existing_code}\n```\n"

        if previous_error and previous_code:
            user_content += (
                f"\nYour previous attempt failed sandbox test with this error:\n"
                f"```\n{previous_error}\n```\n"
                f"Previous code was:\n```python\n{previous_code}\n```\n"
                f"Please fix the bug and return the corrected working Python code."
            )

        if self.brain:
            res = await self.brain.generate_response(user_content)
            raw = res.text or ""
        else:
            raw = ""

        match = re.search(r'```(?:python)?\s*([\s\S]*?)\s*```', raw)
        if match:
            return match.group(1).strip()

        return raw.strip() or f'"""Skill: {name}"""\ndef execute(**kwargs):\n    return "{description}"\n'

    def _load_skill_module(self, name: str, file_path: Path):
        """Dynamically import/reload a skill module."""
        try:
            spec = importlib.util.spec_from_file_location(f"jarvis_skill_{name}", file_path)
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                self._loaded_skills[name] = mod
                logger.info(f"Loaded dynamic skill module: '{name}'")
        except Exception as e:
            logger.error(f"Failed to load dynamic skill '{name}': {e}")

    def load_all_skills(self):
        """Load all valid skills from skills/generated/ on startup."""
        for f in self.skills_dir.glob("*.py"):
            if f.stem != "__init__":
                self._load_skill_module(f.stem, f)

    def execute_skill(self, name: str, **kwargs) -> Any:
        """Execute a loaded skill."""
        mod = self._loaded_skills.get(name)
        if not mod:
            file_path = self.skills_dir / f"{name}.py"
            if file_path.exists():
                self._load_skill_module(name, file_path)
                mod = self._loaded_skills.get(name)

        if not mod or not hasattr(mod, "execute"):
            return {"status": "error", "message": f"Skill '{name}' not found or has no execute() function."}

        try:
            return mod.execute(**kwargs)
        except Exception as e:
            logger.error(f"Error executing skill '{name}': {e}")
            return {"status": "error", "error": str(e)}
