---
title: JARVIS AI Assistant
emoji: 🤖
colorFrom: blue
colorTo: indigo
sdk: gradio
sdk_version: 4.44.0
app_file: app.py
pinned: false
---

# new-jarvis-

A futuristic, voice-controlled, self-evolving AI assistant with modern React dashboard, dual-LLM auto-failover (Groq + Gemini), and proactive memory recall.

## 🚀 Features

- **Dual-LLM Intelligent Orchestration**: Primary ultra-fast text reasoning via **Groq** (`qwen/qwen3.8-27b`) with seamless automatic failover to **Google Gemini** (`gemini-2.5-flash`).
- **Persistent Memory & Workspace Awareness**: Automatic file indexing and SQLite conversation persistence.
- **Continuous Behavioral Self-Learning**: Learns communication tone, Hinglish/Hindi phrasing, topics of interest, and user directives in real-time.
- **Voice STT & TTS Pipeline**: Fast Whisper speech-to-text with Edge-TTS voice generation.
- **Cyberpunk / Iron Man HUD Dashboard**: React + Tailwind CSS dashboard with Arc Reactor login clearance, real-time WebSocket telemetry, skill management, and system monitors.
- **Self-Updating Python Capabilities**: Capability sandbox for creating and managing dynamically validated tools.

---

## 🛠️ Setup & Installation

### 1. Clone the Repository
```bash
git clone https://github.com/neuralsoftai-jpg/new-jarvis-.git
cd new-jarvis-
```

### 2. Configure Environment Variables
Copy the example environment file and add your API keys:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GROQ_API_KEY=your_groq_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
```

### 3. Backend Setup
```bash
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
python main.py
```

### 4. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 🔐 Default Access Clearance
- **Username:** `golu`
- **Password:** `golu0000`

---

## 📄 License
MIT License
