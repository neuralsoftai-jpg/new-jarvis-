# new-jarves-frontend

The official modern Cyberpunk / Iron Man HUD React Frontend for JARVIS AI Assistant.

## 🚀 Features
- **Arc Reactor Login Page**: Username `golu` and password `golu0000` with Remember Me persistence.
- **Real-Time Telemetry**: Live WebSocket connection to JARVIS backend for voice visualizer, CPU/RAM stats, and instant messaging.
- **Voice Control & Audio**: Edge-TTS streaming playback with live interruption capability.
- **Skill & Connector Management**: Manage tools, connectors, and personality directly from the UI.

## 🛠️ Quick Start

```bash
# Install dependencies
npm install

# Run development server
npm run dev
```

## ⚙️ Environment Variables (Optional)
Create `.env` or set in Vercel:
```env
VITE_API_URL=https://nural001-jarves.hf.space
VITE_WS_URL=wss://nural001-jarves.hf.space/ws
```

## 🔐 Credentials
- **Username:** `golu`
- **Password:** `golu0000`
