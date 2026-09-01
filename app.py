"""
Hugging Face Spaces Entry Point for JARVIS AI Backend
Mounts FastAPI REST & WebSocket endpoints onto Gradio on port 7860.
"""

import os
import gradio as gr
import uvicorn

# Handle Hugging Face ZeroGPU runtime requirement if spaces is active
try:
    import spaces
    @spaces.GPU(duration=5)
    def _gpu_warmup():
        return "ZeroGPU Initialized"
    _gpu_warmup()
except Exception:
    pass

from main import app as fastapi_app

# Gradio Status Interface
with gr.Blocks(title="JARVIS AI Assistant Backend") as demo:
    gr.Markdown("# 🤖 JARVIS AI Assistant — Backend Online")
    gr.Markdown(
        """
        **Status:** All API Endpoints & WebSockets are operational.
        - **REST Endpoints:** `/api/chat/text`, `/api/chat/voice`, `/api/connectors`, `/api/skills`
        - **WebSocket:** `/ws`
        - **Frontend:** Connect your Vercel frontend using this Space URL.
        """
    )

# Mount Gradio onto the FastAPI app so both coexist
app = gr.mount_gradio_app(fastapi_app, demo, path="/")

if __name__ == "__main__":
    port = int(os.getenv("PORT", 7860))
    uvicorn.run(app, host="0.0.0.0", port=port)
