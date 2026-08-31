"""
JARVIS Security — Lock Core Files Script

Applies OS-level read-only permissions on all protected architecture files.
Run after deployment or update to ensure immutability.
"""

import os
import stat
import sys
from pathlib import Path

# Paths that must remain strictly read-only
PROTECTED_PATHS = [
    "main.py",
    "config.py",
    "requirements.txt",
    "core/brain.py",
    "core/stt.py",
    "core/tts.py",
    "core/vision.py",
    "core/executor.py",
    "core/backup_manager.py",
    "core/notifier.py",
    "core/tools.py",
    "data/database.py",
    "skills/base_skill.py",
    "personality/personality_core.json",
]


def lock_files(base_dir: Path):
    """Set read-only permissions on protected files."""
    locked = 0
    for rel_path in PROTECTED_PATHS:
        file_path = base_dir / rel_path
        if file_path.exists():
            try:
                # Read-only permission
                mode = file_path.stat().st_mode
                # Remove write permission for user, group, and others
                read_only_mode = mode & ~(stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH)
                file_path.chmod(read_only_mode)
                locked += 1
            except Exception as e:
                print(f"Warning: Could not lock {rel_path}: {e}")

    print(f"[OK] Locked {locked} core architecture files with read-only permissions.")


def unlock_files(base_dir: Path):
    """Restore write permissions (for intentional development/maintenance)."""
    unlocked = 0
    for rel_path in PROTECTED_PATHS:
        file_path = base_dir / rel_path
        if file_path.exists():
            try:
                mode = file_path.stat().st_mode
                write_mode = mode | stat.S_IWUSR
                file_path.chmod(write_mode)
                unlocked += 1
            except Exception as e:
                print(f"Warning: Could not unlock {rel_path}: {e}")

    print(f"[OK] Unlocked {unlocked} core files.")


if __name__ == "__main__":
    root = Path(__file__).parent.parent.resolve()
    action = sys.argv[1] if len(sys.argv) > 1 else "lock"
    if action == "unlock":
        unlock_files(root)
    else:
        lock_files(root)
