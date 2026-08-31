import { useState, useEffect } from 'react'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'

/* ============================================================
   Settings Page — Voice, LLM, and general configuration.
   ============================================================ */

export default function Settings() {
  const { get, post } = useApi()
  const [settings, setSettings] = useState({
    stt_language: 'auto',
    tts_voice: 'en-US-AriaNeural',
    tts_engine: 'auto',
    wake_word_enabled: false,
    primary_llm: 'groq',
    groq_model: 'llama-3.3-70b-versatile',
    gemini_model: 'gemini-2.5-flash',
    response_verbosity: 'concise',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Fetch current settings
  useEffect(() => {
    get('/settings').then(data => {
      if (data) setSettings(prev => ({ ...prev, ...data }))
    }).catch(() => {}) // Settings endpoint may not exist yet
  }, [])

  const handleChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await post('/settings', settings)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      console.error('Failed to save settings:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageWrapper title="Settings" subtitle="Voice, LLM provider, and general configuration">
      <div className="max-w-2xl space-y-6">

        {/* Voice Settings */}
        <section className="card-glow p-5">
          <h2 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-4 flex items-center gap-2">
            <span>🎤</span> Voice Settings
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                STT Language
              </label>
              <select
                value={settings.stt_language}
                onChange={(e) => handleChange('stt_language', e.target.value)}
                className="input-glow w-full text-sm"
              >
                <option value="auto">Auto-detect</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                TTS Engine
              </label>
              <select
                value={settings.tts_engine}
                onChange={(e) => handleChange('tts_engine', e.target.value)}
                className="input-glow w-full text-sm"
              >
                <option value="auto">Auto (best available)</option>
                <option value="piper">Piper TTS</option>
                <option value="edge-tts">Edge TTS (Microsoft)</option>
                <option value="pyttsx3">pyttsx3 (Offline)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                TTS Voice
              </label>
              <select
                value={settings.tts_voice}
                onChange={(e) => handleChange('tts_voice', e.target.value)}
                className="input-glow w-full text-sm"
              >
                <option value="en-US-AriaNeural">Aria (US English, Female)</option>
                <option value="en-US-GuyNeural">Guy (US English, Male)</option>
                <option value="en-GB-SoniaNeural">Sonia (British English, Female)</option>
                <option value="hi-IN-SwaraNeural">Swara (Hindi, Female)</option>
                <option value="hi-IN-MadhurNeural">Madhur (Hindi, Male)</option>
              </select>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm text-jarvis-text-primary font-rajdhani font-medium">
                  Wake Word Detection
                </label>
                <p className="text-xs text-jarvis-text-dim font-inter">
                  Respond to "Hey JARVIS" automatically
                </p>
              </div>
              <button
                onClick={() => handleChange('wake_word_enabled', !settings.wake_word_enabled)}
                className={`w-12 h-6 rounded-full transition-all duration-300 relative ${
                  settings.wake_word_enabled
                    ? 'bg-jarvis-cyan/30 border border-jarvis-cyan/50'
                    : 'bg-jarvis-bg border border-jarvis-border'
                }`}
              >
                <div className={`absolute top-0.5 w-5 h-5 rounded-full transition-all duration-300 ${
                  settings.wake_word_enabled
                    ? 'left-6 bg-jarvis-cyan shadow-glow-cyan'
                    : 'left-0.5 bg-jarvis-text-dim'
                }`} />
              </button>
            </div>
          </div>
        </section>

        {/* LLM Settings */}
        <section className="card-glow p-5">
          <h2 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-4 flex items-center gap-2">
            <span>🧠</span> LLM Provider
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                Primary LLM
              </label>
              <select
                value={settings.primary_llm}
                onChange={(e) => handleChange('primary_llm', e.target.value)}
                className="input-glow w-full text-sm"
              >
                <option value="groq">Groq (Fast inference)</option>
                <option value="gemini">Google Gemini (Multimodal)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                Groq Model
              </label>
              <input
                type="text"
                value={settings.groq_model}
                onChange={(e) => handleChange('groq_model', e.target.value)}
                className="input-glow w-full text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                Gemini Model
              </label>
              <input
                type="text"
                value={settings.gemini_model}
                onChange={(e) => handleChange('gemini_model', e.target.value)}
                className="input-glow w-full text-sm"
              />
            </div>
          </div>
        </section>

        {/* General */}
        <section className="card-glow p-5">
          <h2 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-4 flex items-center gap-2">
            <span>⚙</span> General
          </h2>
          <div>
            <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
              Response Verbosity
            </label>
            <select
              value={settings.response_verbosity}
              onChange={(e) => handleChange('response_verbosity', e.target.value)}
              className="input-glow w-full text-sm"
            >
              <option value="concise">Concise — Short, direct responses</option>
              <option value="balanced">Balanced — Moderate detail</option>
              <option value="detailed">Detailed — Thorough explanations</option>
            </select>
          </div>
        </section>

        {/* Save Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary text-sm px-6"
          >
            {saving ? 'Saving...' : saved ? '✓ Saved' : 'Save Settings'}
          </button>
          {saved && (
            <span className="text-xs text-jarvis-green font-inter animate-fade-in">
              Settings saved successfully
            </span>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}
