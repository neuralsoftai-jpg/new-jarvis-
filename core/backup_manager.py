"""
JARVIS Core — Git Backup & Rollback Manager

Manages Git checkpoints before self-update and delete operations.
Provides instant rollback capabilities on failed validations or user request.
"""

import logging
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Optional

import config

logger = logging.getLogger("jarvis.backup")


class BackupManager:
    """Manages Git checkpoints, history, and rollbacks for JARVIS codebase."""

    def __init__(self, repo_dir: Optional[Path] = None):
        self.repo_dir = Path(repo_dir or config.BASE_DIR)
        self._ensure_git_repo()

    def _ensure_git_repo(self):
        """Ensure git repo is initialized with a user config."""
        git_dir = self.repo_dir / ".git"
        if not git_dir.exists():
            try:
                subprocess.run(["git", "init"], cwd=self.repo_dir, capture_output=True, check=True)
                subprocess.run(["git", "config", "user.name", "JARVIS"], cwd=self.repo_dir, capture_output=True)
                subprocess.run(["git", "config", "user.email", "jarvis@local.ai"], cwd=self.repo_dir, capture_output=True)
                subprocess.run(["git", "add", "."], cwd=self.repo_dir, capture_output=True)
                subprocess.run(["git", "commit", "-m", "Baseline: JARVIS initialization"], cwd=self.repo_dir, capture_output=True)
                logger.info("Initialized Git repository for automated checkpoints.")
            except Exception as e:
                logger.warning(f"Git initialization warning: {e}")

    def create_checkpoint(self, message: str) -> str:
        """
        Create a full git commit of current repository state.
        
        Args:
            message: Human-readable description, e.g., 'before: add weather skill'
            
        Returns:
            commit_hash (str)
        """
        try:
            # Stage all changes
            subprocess.run(["git", "add", "."], cwd=self.repo_dir, capture_output=True, check=True)

            # Check if there is anything to commit
            status = subprocess.run(["git", "status", "--porcelain"], cwd=self.repo_dir, capture_output=True, text=True)
            if status.stdout.strip():
                # Commit
                full_message = f"[CHECKPOINT] {message} ({datetime.now().strftime('%Y-%m-%d %H:%M:%S')})"
                subprocess.run(["git", "commit", "-m", full_message], cwd=self.repo_dir, capture_output=True, check=True)

            # Get current commit hash
            rev = subprocess.run(["git", "rev-parse", "HEAD"], cwd=self.repo_dir, capture_output=True, text=True, check=True)
            commit_hash = rev.stdout.strip()
            logger.info(f"Checkpoint created: {commit_hash[:8]} — '{message}'")
            return commit_hash

        except Exception as e:
            logger.error(f"Failed to create checkpoint: {e}")
            return ""

    def rollback(self, commit_hash: str) -> bool:
        """
        Rollback the repository to a specific checkpoint commit.
        
        Args:
            commit_hash: Commit hash to restore
            
        Returns:
            True if rollback succeeded
        """
        if not commit_hash:
            logger.warning("Empty commit hash provided for rollback")
            return False

        try:
            # Reset hard to target commit
            subprocess.run(["git", "reset", "--hard", commit_hash], cwd=self.repo_dir, capture_output=True, check=True)
            # Clean untracked files
            subprocess.run(["git", "clean", "-fd"], cwd=self.repo_dir, capture_output=True, check=True)
            logger.info(f"Successfully rolled back to checkpoint: {commit_hash[:8]}")
            return True
        except Exception as e:
            logger.error(f"Rollback failed for {commit_hash}: {e}")
            return False

    def get_history(self, limit: int = 20) -> list[dict]:
        """Get the last N checkpoints with timestamp and message."""
        try:
            cmd = ["git", "log", f"-n{limit}", "--pretty=format:%H|%an|%ad|%s", "--date=iso"]
            res = subprocess.run(cmd, cwd=self.repo_dir, capture_output=True, text=True, check=True)
            
            history = []
            for line in res.stdout.strip().split("\n"):
                if not line:
                    continue
                parts = line.split("|", 3)
                if len(parts) == 4:
                    commit_hash, author, date_str, msg = parts
                    history.append({
                        "hash": commit_hash,
                        "short_hash": commit_hash[:8],
                        "author": author,
                        "timestamp": date_str,
                        "message": msg.replace("[CHECKPOINT] ", ""),
                    })
            return history
        except Exception as e:
            logger.error(f"Failed to get checkpoint history: {e}")
            return []
