import { useState, useRef, useCallback, useEffect } from 'react'
import { useApi } from '../../hooks/useApi'
import { useJarvis } from '../../context/JarvisContext'

/* ============================================================
   InputBar — Unified voice + text + image + document input.
   Shared between Home page and Chat page.
   
   Layout: [🎤 Mic] [📎 Attach] [Text Input...] [Send →]
   ============================================================ */

export default function InputBar({ onResponse, compact = false }) {
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([]) // { type, file, preview }
  const [isRecording, setIsRecording] = useState(false)
  const [showAttachMenu, setShowAttachMenu] = useState(false)
  const [sending, setSending] = useState(false)

  const { dispatch, playAudio, stopAudio, voiceState, isSpeaking } = useJarvis()
  const { postFormData, post } = useApi()

  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const docInputRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const speechRecognitionRef = useRef(null)
  const audioChunksRef = useRef([])
  const attachMenuRef = useRef(null)

  // Close attach menu on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setShowAttachMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px'
    }
  }, [text])

  // Handle paste for images
  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault()
        const file = item.getAsFile()
        addAttachment(file, 'image')
        break
      }
    }
  }, [])

  // Add attachment
  const addAttachment = (file, type) => {
    if (!file) return
    const preview = type === 'image' ? URL.createObjectURL(file) : null
    setAttachments(prev => [...prev, { type, file, preview, name: file.name }])
    setShowAttachMenu(false)
  }

  // Remove attachment
  const removeAttachment = (index) => {
    setAttachments(prev => {
      const updated = [...prev]
      if (updated[index].preview) URL.revokeObjectURL(updated[index].preview)
      updated.splice(index, 1)
      return updated
    })
  }

  // Fallback MediaRecorder implementation
  const startMediaRecorderFallback = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      let mimeType = ''
      if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          mimeType = 'audio/webm;codecs=opus'
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          mimeType = 'audio/webm'
        } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
          mimeType = 'audio/ogg;codecs=opus'
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4'
        }
      }

      const options = mimeType ? { mimeType } : {}
      const mediaRecorder = new MediaRecorder(stream, options)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        const recordedMime = mediaRecorder.mimeType || mimeType || 'audio/webm'
        const audioBlob = new Blob(audioChunksRef.current, { type: recordedMime })
        
        if (audioBlob.size < 100) {
          dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
          return
        }

        dispatch({ type: 'SET_VOICE_STATE', payload: 'thinking' })

        try {
          const ext = recordedMime.includes('ogg') ? 'ogg' : recordedMime.includes('mp4') ? 'mp4' : 'webm'
          const formData = new FormData()
          formData.append('audio', audioBlob, `recording.${ext}`)
          const response = await postFormData('/chat/voice', formData)

          if (response?.text) {
            onResponse?.(response)
            if (response.audio_base64) {
              playAudio(response.audio_base64)
            }
          }
        } catch (err) {
          console.error('Voice transcription failed:', err)
        } finally {
          dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
        }
      }

      mediaRecorder.start(200)
      setIsRecording(true)
      dispatch({ type: 'SET_VOICE_STATE', payload: 'listening' })
    } catch (err) {
      console.error('Microphone access denied:', err)
      alert('Microphone access is required for voice commands.')
    }
  }

  // Toggle voice recording with high-accuracy browser speech recognition + fallback
  const toggleRecording = async () => {
    if (isRecording) {
      // Stop recording
      try {
        if (speechRecognitionRef.current) {
          speechRecognitionRef.current.stop()
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop()
        }
      } catch (e) {
        console.error('Error stopping recorder:', e)
      }
      setIsRecording(false)
      return
    }

    // Stop any ongoing JARVIS speech when user starts talking
    stopAudio()

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition()
        speechRecognitionRef.current = recognition
        recognition.continuous = false
        recognition.interimResults = true
        recognition.lang = 'hi-IN' // Fluent in Hindi, Hinglish and English

        let capturedTranscript = ''

        recognition.onstart = () => {
          setIsRecording(true)
          dispatch({ type: 'SET_VOICE_STATE', payload: 'listening' })
        }

        recognition.onresult = (event) => {
          let interim = ''
          let currentFinal = ''
          for (let i = 0; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              currentFinal += event.results[i][0].transcript + ' '
            } else {
              interim += event.results[i][0].transcript
            }
          }
          const spoken = (currentFinal || interim).trim()
          if (spoken) {
            capturedTranscript = spoken
            setText(spoken)
          }
        }

        recognition.onerror = (e) => {
          console.warn('Speech recognition error:', e.error)
          setIsRecording(false)
          dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
          if (e.error !== 'no-speech' && e.error !== 'aborted') {
            startMediaRecorderFallback()
          }
        }

        recognition.onend = async () => {
          setIsRecording(false)
          const messageToSend = (capturedTranscript || text).trim()
          if (messageToSend) {
            // Auto send the cleanly recognized text
            sendMessageText(messageToSend)
          } else {
            dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
          }
        }

        recognition.start()
        return
      } catch (err) {
        console.warn('Native speech recognition init failed, using fallback:', err)
      }
    }

    // Fallback: MediaRecorder + Whisper
    startMediaRecorderFallback()
  }

  // Send plain text helper
  const sendMessageText = async (messageText) => {
    if (!messageText) return
    setSending(true)
    dispatch({ type: 'SET_VOICE_STATE', payload: 'thinking' })
    try {
      const response = await post('/chat/text', { message: messageText })
      if (response?.text) {
        onResponse?.(response)
        if (response.audio_base64) {
          playAudio(response.audio_base64)
        }
      }
      setText('')
    } catch (err) {
      console.error('Send message failed:', err)
    } finally {
      setSending(false)
      dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
    }
  }

  // Send message
  const handleSend = async () => {
    const hasText = text.trim().length > 0
    const hasAttachments = attachments.length > 0
    if ((!hasText && !hasAttachments) || sending) return

    // Immediately stop any previous JARVIS audio when user sends new input
    stopAudio()

    setSending(true)
    dispatch({ type: 'SET_VOICE_STATE', payload: 'thinking' })

    try {
      let response

      if (hasAttachments) {
        // Multipart form data with attachments
        const formData = new FormData()
        if (hasText) formData.append('prompt', text.trim())

        for (const att of attachments) {
          if (att.type === 'image') {
            formData.append('image', att.file)
          } else {
            formData.append('document', att.file)
          }
        }

        // Use image endpoint if image attached, otherwise generic chat
        const hasImage = attachments.some(a => a.type === 'image')
        response = await postFormData(
          hasImage ? '/chat/image' : '/chat/text',
          formData
        )
      } else {
        // Text-only
        response = await post('/chat/text', { message: text.trim() })
      }

      if (response?.text) {
        onResponse?.(response)
        if (response.audio_base64) {
          playAudio(response.audio_base64)
        }
      }

      // Clear input
      setText('')
      attachments.forEach(a => a.preview && URL.revokeObjectURL(a.preview))
      setAttachments([])
    } catch (err) {
      console.error('Send failed:', err)
    } finally {
      setSending(false)
      dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
    }
  }

  // Handle Enter key
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending

  return (
    <div className={`w-full ${compact ? '' : 'max-w-2xl mx-auto'}`}>
      {/* Attachment Previews */}
      {attachments.length > 0 && (
        <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
          {attachments.map((att, i) => (
            <div key={i} className="relative group animate-slide-up">
              {att.type === 'image' ? (
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-jarvis-border">
                  <img src={att.preview} alt="" className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-jarvis-bg-card border border-jarvis-border
                              rounded-lg px-3 py-2 text-xs text-jarvis-text-secondary">
                  <span>📄</span>
                  <span className="max-w-[120px] truncate">{att.name}</span>
                </div>
              )}
              {/* Remove button */}
              <button
                onClick={() => removeAttachment(i)}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-jarvis-red/80
                         text-white text-xs flex items-center justify-center
                         opacity-0 group-hover:opacity-100 transition-opacity hover:bg-jarvis-red"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input Bar */}
      <div className="flex items-end gap-2 bg-jarvis-bg-card border border-jarvis-border rounded-xl
                      px-3 py-2 transition-all duration-200
                      focus-within:border-jarvis-cyan/30 focus-within:shadow-glow-cyan">
        {/* Mic Button */}
        <button
          onClick={toggleRecording}
          className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center
                     transition-all duration-200 ${
            isRecording
              ? 'bg-jarvis-red/20 border border-jarvis-red/40 text-jarvis-red animate-pulse-fast'
              : 'bg-jarvis-bg-hover border border-jarvis-border text-jarvis-text-secondary hover:text-jarvis-cyan hover:border-jarvis-cyan/30'
          }`}
          title={isRecording ? 'Stop recording (Send)' : 'Start voice input'}
        >
          {isRecording ? '⏹' : '🎤'}
        </button>

        {/* Stop Voice Button (instant cancel when JARVIS is speaking) */}
        {voiceState === 'speaking' && (
          <button
            onClick={stopAudio}
            className="flex-shrink-0 px-2.5 h-9 rounded-lg flex items-center gap-1.5
                       bg-jarvis-red/25 border border-jarvis-red/60 text-jarvis-red hover:bg-jarvis-red/40
                       transition-all duration-200 animate-pulse font-rajdhani text-xs font-semibold shadow-glow-sm"
            title="Stop JARVIS speaking"
          >
            <span>⏹</span>
            <span className="hidden xs:inline sm:inline">Stop Voice</span>
          </button>
        )}

        {/* Attach Button */}
        <div className="relative flex-shrink-0" ref={attachMenuRef}>
          <button
            onClick={() => setShowAttachMenu(!showAttachMenu)}
            className="w-9 h-9 rounded-lg bg-jarvis-bg-hover border border-jarvis-border
                     text-jarvis-text-secondary hover:text-jarvis-cyan hover:border-jarvis-cyan/30
                     flex items-center justify-center transition-all duration-200"
            title="Attach file"
          >
            📎
          </button>

          {/* Attach Menu */}
          {showAttachMenu && (
            <div className="absolute bottom-12 left-0 bg-jarvis-bg-card border border-jarvis-border
                          rounded-lg shadow-xl py-1 w-44 animate-slide-up z-10">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full text-left px-4 py-2.5 text-sm text-jarvis-text-secondary
                         hover:bg-jarvis-bg-hover hover:text-jarvis-text-primary transition-colors
                         flex items-center gap-2"
              >
                🖼️ Upload Image
              </button>
              <button
                onClick={() => docInputRef.current?.click()}
                className="w-full text-left px-4 py-2.5 text-sm text-jarvis-text-secondary
                         hover:bg-jarvis-bg-hover hover:text-jarvis-text-primary transition-colors
                         flex items-center gap-2"
              >
                📄 Upload Document
              </button>
            </div>
          )}

          {/* Hidden file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files[0] && addAttachment(e.target.files[0], 'image')}
          />
          <input
            ref={docInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.txt,.csv"
            className="hidden"
            onChange={(e) => e.target.files[0] && addAttachment(e.target.files[0], 'document')}
          />
        </div>

        {/* Text Input */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={isRecording ? 'Listening...' : 'Message JARVIS...'}
          rows={1}
          disabled={isRecording}
          className="flex-1 bg-transparent text-jarvis-text-primary font-rajdhani text-sm
                   placeholder:text-jarvis-text-dim resize-none outline-none py-1.5
                   min-h-[36px] max-h-[120px] disabled:opacity-50"
        />

        {/* Send Button */}
        <button
          onClick={handleSend}
          disabled={!canSend}
          className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center
                     transition-all duration-200 ${
            canSend
              ? 'bg-jarvis-cyan/20 border border-jarvis-cyan/40 text-jarvis-cyan hover:bg-jarvis-cyan/30 active:scale-90'
              : 'bg-jarvis-bg-hover border border-jarvis-border text-jarvis-text-dim cursor-not-allowed'
          }`}
          title="Send message"
        >
          {sending ? (
            <span className="animate-spin-slow">⟳</span>
          ) : (
            '→'
          )}
        </button>
      </div>
    </div>
  )
}
