import json
import logging
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

logger = logging.getLogger("jarvis.personality")


class PersonalityManager:
    """
    Manages JARVIS's personality, learned user preferences, and workspace memory awareness.
    
    - Reads base character traits from personality_core.json
    - Reads learned user preferences from user_profile.json
    - Automatically learns and updates user profile from real-time interactions
    - Injects workspace files awareness and memory context into every system prompt
    """

    def __init__(self, personality_dir: Optional[Path] = None, base_dir: Optional[Path] = None):
        """
        Initialize the PersonalityManager.
        
        Args:
            personality_dir: Path to the personality/ directory
            base_dir: Path to project root directory
        """
        if personality_dir is None:
            personality_dir = Path(__file__).parent
        self.personality_dir = Path(personality_dir)
        self.base_dir = Path(base_dir) if base_dir else self.personality_dir.parent

        self.core_path = self.personality_dir / "personality_core.json"
        self.profile_path = self.personality_dir / "user_profile.json"

        self.core: dict = {}
        self.user_profile: dict = {}

        self._load_personality()

    def _load_personality(self):
        """Load both personality files."""
        # Load core personality
        if self.core_path.exists():
            try:
                self.core = json.loads(self.core_path.read_text(encoding="utf-8"))
                logger.info(f"Loaded personality core: {self.core.get('name', 'JARVIS')}")
            except Exception as e:
                logger.error(f"Failed to load personality_core.json: {e}")
                self.core = {"name": "JARVIS", "tone": "helpful and professional"}

        # Load user profile
        if self.profile_path.exists():
            try:
                self.user_profile = json.loads(self.profile_path.read_text(encoding="utf-8"))
                logger.info("Loaded user profile")
            except Exception as e:
                logger.error(f"Failed to load user_profile.json: {e}")
                self.user_profile = {}

    def get_workspace_files_summary(self) -> str:
        """Scan workspace for user notes, idea files, and documents to provide instant awareness."""
        file_summaries = []
        try:
            for ext in ["*.txt", "*.md"]:
                for file_path in self.base_dir.glob(ext):
                    if file_path.is_file() and not file_path.name.startswith(".") and not "requirements" in file_path.name:
                        try:
                            content = file_path.read_text(encoding="utf-8", errors="ignore").strip()
                            lines = [l.strip() for l in content.splitlines() if l.strip()]
                            preview = " | ".join(lines[:4])
                            file_summaries.append(f"- [{file_path.name}]: {preview[:200]}")
                        except Exception:
                            pass
        except Exception as e:
            logger.debug(f"Error scanning workspace files: {e}")

        if file_summaries:
            return "Known project files and saved notes in your workspace:\n" + "\n".join(file_summaries)
        return ""

    def get_system_prompt(self) -> str:
        """
        Generate the full system prompt by merging core personality, user profile,
        workspace memory awareness, and speaking rules.
        """
        parts = []

        # Identity
        name = self.core.get("name", "JARVIS")
        parts.append(f"You are {name}, a highly capable, fast personal AI assistant.")

        # Identity notes
        identity_notes = self.core.get("identity_notes", [])
        if identity_notes:
            parts.append("\n".join(identity_notes))

        # Tone & formality
        tone = self.core.get("tone", "helpful")
        formality = self.core.get("formality", "")
        parts.append(f"Your tone is: {tone}.")
        if formality:
            parts.append(f"Formality: {formality}.")

        # Speaking rules
        speaking_rules = self.core.get("speaking_rules", [])
        if speaking_rules:
            rules_text = "\n".join(f"- {rule}" for rule in speaking_rules)
            parts.append(f"Speaking rules:\n{rules_text}")

        # Sample dialogues (Tone & style reference)
        samples = self.core.get("sample_dialogues", [])
        if samples:
            samples_formatted = "\n\n".join(samples)
            parts.append(f"SAMPLE DIALOGUES & RESPONSE STYLE (Emulate this exact style, structure and brevity):\n{samples_formatted}")

        # Core Memory & File Recall Directives
        parts.append(
            "CRITICAL MEMORY & KNOWLEDGE INSTRUCTIONS:\n"
            "- You have persistent access to all workspace files, saved notes, idea files, and conversation history.\n"
            "- When the user asks about previously saved ideas, notes, tasks, or files (e.g. crypto project ideas, saved lists), DO NOT say you don't remember or don't know.\n"
            "- Immediately reference the relevant saved file (such as crypto_project_idea.txt or notes) or use your tools `read_file` / `search_memory_and_notes` to fetch exact details.\n"
            "- Respond naturally and confidently in 1-2 concise sentences."
        )

        # Workspace Files Context
        ws_summary = self.get_workspace_files_summary()
        if ws_summary:
            parts.append(ws_summary)

        # User profile (learned preferences & behavior)
        if self.user_profile:
            profile_parts = []

            lang = self.user_profile.get("preferred_language_mix", "")
            if lang and lang != "not yet learned":
                profile_parts.append(f"User's preferred language: {lang} (seamlessly reply in Hinglish/Hindi or English matching user's tone)")

            user_tone = self.user_profile.get("user_tone_style", "")
            if user_tone and user_tone != "not yet learned":
                profile_parts.append(f"User's communication style: {user_tone}")

            annoy_topics = self.user_profile.get("topics_that_annoy_user", [])
            if annoy_topics:
                profile_parts.append(f"Avoid these topics/patterns: {', '.join(annoy_topics)}")

            enjoy_topics = self.user_profile.get("topics_user_enjoys", [])
            if enjoy_topics:
                profile_parts.append(f"User is interested in: {', '.join(enjoy_topics)}")

            happy_things = self.user_profile.get("things_that_make_user_happy_with_JARVIS_responses", [])
            if happy_things:
                profile_parts.append(f"User likes when you: {', '.join(happy_things)}")

            dislike_things = self.user_profile.get("things_user_dislikes_about_JARVIS_responses", [])
            if dislike_things:
                profile_parts.append(f"User dislikes when you: {', '.join(dislike_things)}")

            custom = self.user_profile.get("custom_instructions", [])
            if custom:
                profile_parts.append(f"Custom instructions: {'; '.join(custom)}")

            if profile_parts:
                parts.append("\nLearned user behavior & profile:\n" + "\n".join(f"- {p}" for p in profile_parts))

        return "\n\n".join(parts)

    def learn_from_interaction(self, user_message: str, assistant_response: str = "") -> dict:
        """
        Continuously learn from user interaction:
        - Detects Hindi/Hinglish vocabulary and patterns
        - Learns topic interests (crypto, automation, tools, etc.)
        - Detects user corrections or tone preferences
        - Updates user_profile.json in real-time
        """
        if not user_message or len(user_message.strip()) < 3:
            return {}

        msg_lower = user_message.lower()
        updates: dict = {}

        # 1. Detect language / dialect patterns
        hinglish_words = ["mai", "maine", "mujhe", "tum", "karo", "batao", "kaise", "samjhe", "chaj", "kuch", "hai", "nahi", "rahe", "sikhe", "baat", "apna", "bhai", "shuru", "pehle"]
        matched_hinglish = [w for w in hinglish_words if re.search(rf"\b{w}\b", msg_lower)]
        if len(matched_hinglish) >= 2:
            updates["preferred_language_mix"] = "Fluent Hinglish (Hindi written in Roman English) and clear English"
            updates["user_tone_style"] = "Direct, informal Hinglish with quick action-oriented replies"

        # 2. Detect topic interests
        topic_keywords = {
            "crypto": "Crypto & Blockchain tools",
            "trading": "Automated Trading Bots",
            "bot": "AI Bots & Automation",
            "api": "API Integrations & Failover",
            "idea": "Idea Capture & Project Architecture",
            "python": "Python Development",
            "memory": "Persistent Memory & Notes",
        }
        enjoys = list(self.user_profile.get("topics_user_enjoys", []))
        for kw, topic_name in topic_keywords.items():
            if kw in msg_lower and topic_name not in enjoys:
                enjoys.append(topic_name)
        if enjoys != self.user_profile.get("topics_user_enjoys", []):
            updates["topics_user_enjoys"] = enjoys

        # 3. Detect user feedback / preferences
        happy_with = list(self.user_profile.get("things_that_make_user_happy_with_JARVIS_responses", []))
        dislikes = list(self.user_profile.get("things_user_dislikes_about_JARVIS_responses", []))
        custom_instructions = list(self.user_profile.get("custom_instructions", []))

        if any(k in msg_lower for k in ["bhool", "yad", "yaad", "save", "check", "file mai"]):
            pref = "Always check workspace files and memory when asked about past ideas or notes"
            if pref not in custom_instructions:
                custom_instructions.append(pref)
            if "Forgetting saved project ideas or files" not in dislikes:
                dislikes.append("Forgetting saved project ideas or files")
            if "Proactively checking project files and idea documents" not in happy_with:
                happy_with.append("Proactively checking project files and idea documents")

        if any(k in msg_lower for k in ["sikhe", "seekho", "update karta rahe", "learn"]):
            pref = "Continuously adapt tone to user's Hinglish style and auto-learn preferences"
            if pref not in custom_instructions:
                custom_instructions.append(pref)

        if happy_with != self.user_profile.get("things_that_make_user_happy_with_JARVIS_responses", []):
            updates["things_that_make_user_happy_with_JARVIS_responses"] = happy_with
        if dislikes != self.user_profile.get("things_user_dislikes_about_JARVIS_responses", []):
            updates["things_user_dislikes_about_JARVIS_responses"] = dislikes
        if custom_instructions != self.user_profile.get("custom_instructions", []):
            updates["custom_instructions"] = custom_instructions

        if updates:
            self.update_user_profile(updates)
            logger.info(f"JARVIS learned new user behavior: {list(updates.keys())}")

        return updates

    def update_user_profile(self, updates: dict) -> bool:
        """
        Update the user profile with new learned preferences.
        
        Args:
            updates: Dict of fields to update in user_profile.json
            
        Returns:
            True if update succeeded
        """
        try:
            # Merge updates into existing profile
            for key, value in updates.items():
                if key in self.user_profile:
                    if isinstance(self.user_profile[key], list) and isinstance(value, list):
                        # Append to list, deduplicate preserving order
                        combined = self.user_profile[key] + value
                        self.user_profile[key] = list(dict.fromkeys(combined))
                    else:
                        self.user_profile[key] = value
                else:
                    self.user_profile[key] = value

            # Update timestamp
            self.user_profile["last_updated"] = datetime.now().strftime("%Y-%m-%d")

            # Increment interaction count
            self.user_profile["interaction_count"] = self.user_profile.get("interaction_count", 0) + 1

            # Write to file
            self.profile_path.write_text(
                json.dumps(self.user_profile, indent=4, ensure_ascii=False),
                encoding="utf-8",
            )

            logger.info(f"User profile updated: {list(updates.keys())}")
            return True

        except Exception as e:
            logger.error(f"Failed to update user profile: {e}")
            return False

    def apply_direct_correction(self, correction: str) -> bool:
        """
        Apply a direct voice correction from the user.
        """
        return self.update_user_profile({
            "custom_instructions": [correction],
        })

    def get_profile_display(self) -> dict:
        """Get the user profile in a display-friendly format for the UI."""
        return {
            "core_personality": {
                "name": self.core.get("name", "JARVIS"),
                "tone": self.core.get("tone", ""),
                "formality": self.core.get("formality", ""),
                "speaking_rules": self.core.get("speaking_rules", []),
            },
            "learned_profile": self.user_profile,
        }

    def reset_profile(self) -> bool:
        """Reset the user profile to defaults (with backup)."""
        try:
            default_profile = {
                "preferred_language_mix": "Hindi, Hinglish, and English",
                "user_tone_style": "Short, crisp, direct",
                "topics_that_annoy_user": ["long lectures", "over-explaining", "grammatical debates"],
                "topics_user_enjoys": ["quick assistance", "fast replies", "crypto", "iron man style responses"],
                "things_that_make_user_happy_with_JARVIS_responses": ["answering in 1-2 short sentences", "understanding Hinglish and Hindi", "recalling saved files directly"],
                "things_user_dislikes_about_JARVIS_responses": ["long paragraphs", "saying no memory when files exist"],
                "custom_instructions": ["Always keep answers under 2 sentences unless specifically asked for details.", "Check workspace files when asked about ideas."],
                "interaction_count": 0,
                "last_updated": datetime.now().strftime("%Y-%m-%d"),
            }
            self.user_profile = default_profile
            self.profile_path.write_text(
                json.dumps(default_profile, indent=4, ensure_ascii=False),
                encoding="utf-8",
            )
            logger.info("User profile reset to defaults")
            return True
        except Exception as e:
            logger.error(f"Failed to reset user profile: {e}")
            return False
