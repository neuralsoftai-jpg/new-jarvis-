import { createContext, useContext, useReducer, useEffect, useCallback, useRef } from 'react'
import { useWebSocket } from '../hooks/useWebSocket'

/* ============================================================
   JARVIS Global Context
   Manages: connection status, voice state, system stats,
   live events (skills, connectors, logs), user profile, audio playback.
   ============================================================ */

const JarvisContext = createContext(null)

// --- Initial State ---
const initialState = {
  connected: false,
  voiceState: 'idle', // 'idle' | 'listening' | 'thinking' | 'speaking'
  systemStats: { cpu: 0, ram: 0, uptime: '0m' },
  messages: [],
  skills: [],
  connectors: [],
  logs: [],
  activityFeed: [],
  personality: { core: null, profile: null },
  components: {},
}

// --- Reducer ---
function jarvisReducer(state, action) {
  switch (action.type) {
    case 'SET_CONNECTED':
      return { ...state, connected: action.payload }

    case 'SET_VOICE_STATE':
      return { ...state, voiceState: action.payload }

    case 'SET_SYSTEM_STATS':
      return { ...state, systemStats: action.payload }

    case 'SET_COMPONENTS':
      return { ...state, components: action.payload }

    // Messages
    case 'ADD_MESSAGE':
      return { ...state, messages: [...state.messages, action.payload] }
    case 'SET_MESSAGES':
      return { ...state, messages: action.payload }

    // Skills
    case 'SET_SKILLS':
      return { ...state, skills: action.payload }
    case 'ADD_SKILL':
      return { ...state, skills: [...state.skills, action.payload] }
    case 'REMOVE_SKILL':
      return { ...state, skills: state.skills.filter(s => s.id !== action.payload) }
    case 'UPDATE_SKILL':
      return {
        ...state,
        skills: state.skills.map(s =>
          s.id === action.payload.id ? { ...s, ...action.payload } : s
        ),
      }

    // Connectors
    case 'SET_CONNECTORS':
      return { ...state, connectors: action.payload }
    case 'UPDATE_CONNECTOR':
      return {
        ...state,
        connectors: state.connectors.map(c =>
          c.id === action.payload.id ? { ...c, ...action.payload } : c
        ),
      }

    // Logs
    case 'SET_LOGS':
      return { ...state, logs: action.payload }
    case 'ADD_LOG':
      return { ...state, logs: [action.payload, ...state.logs].slice(0, 200) }

    // Activity Feed (max 15 items)
    case 'ADD_ACTIVITY':
      return {
        ...state,
        activityFeed: [action.payload, ...state.activityFeed].slice(0, 15),
      }

    // Personality
    case 'SET_PERSONALITY':
      return { ...state, personality: { ...state.personality, ...action.payload } }

    default:
      return state
  }
}

// --- Provider ---
export function JarvisProvider({ children }) {
  const [state, dispatch] = useReducer(jarvisReducer, initialState)

  // WebSocket event handler
  const handleWSEvent = useCallback((event) => {
    const { type, data, timestamp } = event

    switch (type) {
      case 'connection_established':
        dispatch({ type: 'SET_CONNECTED', payload: true })
        break

      case 'voice_state':
      case 'status_update':
        dispatch({ type: 'SET_VOICE_STATE', payload: data?.state || data?.status || 'idle' })
        break

      case 'system_stats':
        dispatch({
          type: 'SET_SYSTEM_STATS',
          payload: {
            cpu: data.cpu_percent ?? data.cpu ?? 0,
            ram: data.memory_percent ?? data.ram ?? 0,
            uptime: data.uptime ?? '0m',
            wsClients: data.ws_clients ?? 0,
          },
        })
        break

      case 'new_message':
      case 'transcript_update':
        dispatch({ type: 'ADD_MESSAGE', payload: { ...data, timestamp } })
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: {
            type: 'message',
            text: `${data.role === 'user' ? 'You' : 'JARVIS'}: ${(data.text || data.content || '').slice(0, 60)}...`,
            timestamp,
            severity: 'info',
          },
        })
        break

      case 'skill_added':
        dispatch({ type: 'ADD_SKILL', payload: data })
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: { type: 'skill', text: `Skill added: ${data.name}`, timestamp, severity: 'success' },
        })
        break

      case 'skill_removed':
        dispatch({ type: 'REMOVE_SKILL', payload: data.id })
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: { type: 'skill', text: `Skill removed: ${data.name || data.id}`, timestamp, severity: 'warning' },
        })
        break

      case 'skill_updated':
        dispatch({ type: 'UPDATE_SKILL', payload: data })
        break

      case 'connector_updated':
        dispatch({ type: 'UPDATE_CONNECTOR', payload: data })
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: { type: 'connector', text: `Connector updated: ${data.name || data.id}`, timestamp, severity: 'info' },
        })
        break

      case 'log_entry':
        dispatch({ type: 'ADD_LOG', payload: { ...data, timestamp } })
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: { type: data.type, text: data.message || data.description, timestamp, severity: data.severity },
        })
        break

      case 'personality_updated':
        dispatch({ type: 'SET_PERSONALITY', payload: { profile: data.user_profile } })
        break

      case 'error':
        dispatch({
          type: 'ADD_ACTIVITY',
          payload: { type: 'error', text: data.error, timestamp, severity: 'error' },
        })
        dispatch({
          type: 'ADD_LOG',
          payload: { type: 'error', message: data.error, timestamp, severity: 'error' },
        })
        break

      default:
        console.log('[WS] Unhandled event:', type, data)
    }
  }, [])

  const currentAudioRef = useRef(null)
  const currentAudioUrlRef = useRef(null)

  // Stop currently playing audio immediately
  const stopAudio = useCallback(() => {
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause()
        currentAudioRef.current.currentTime = 0
        currentAudioRef.current.onended = null
        currentAudioRef.current.onerror = null
      } catch (e) {
        console.error('Error stopping audio:', e)
      }
      currentAudioRef.current = null
    }
    if (currentAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(currentAudioUrlRef.current)
      } catch {}
      currentAudioUrlRef.current = null
    }
    dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
  }, [])

  // Play audio response — cancels previous audio, handles format cleanly
  const playAudio = useCallback((base64) => {
    if (!base64) return

    // Stop any existing audio first to prevent overlapping / stuttering
    stopAudio()

    try {
      dispatch({ type: 'SET_VOICE_STATE', payload: 'speaking' })

      // Decode base64 to binary
      const binaryString = atob(base64)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }

      // Detect MIME type from magic bytes
      let mimeType = 'audio/mpeg' // default to mp3
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
        mimeType = 'audio/wav'
      } else if (bytes[0] === 0x4F && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
        mimeType = 'audio/ogg'
      }

      const blob = new Blob([bytes], { type: mimeType })
      const url = URL.createObjectURL(blob)
      currentAudioUrlRef.current = url

      const audio = new Audio(url)
      currentAudioRef.current = audio

      const cleanup = () => {
        if (currentAudioRef.current === audio) {
          currentAudioRef.current = null
        }
        if (currentAudioUrlRef.current === url) {
          URL.revokeObjectURL(url)
          currentAudioUrlRef.current = null
        }
        dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
      }

      audio.onended = cleanup
      audio.onerror = (e) => {
        console.error('Audio playback error:', e)
        cleanup()
      }

      audio.play().catch((err) => {
        console.warn('Audio play blocked or failed:', err.message)
        cleanup()
      })
    } catch (err) {
      console.error('playAudio error:', err)
      dispatch({ type: 'SET_VOICE_STATE', payload: 'idle' })
    }
  }, [stopAudio])

  // Determine WebSocket URL (supports local dev and remote Vercel/Render deployments)
  const getWsUrl = () => {
    if (import.meta.env.VITE_WS_URL) {
      return import.meta.env.VITE_WS_URL
    }
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${wsProto}//${window.location.hostname}:8000/ws`
  }

  // Connect WebSocket
  const { isConnected, sendMessage } = useWebSocket(
    getWsUrl(),
    handleWSEvent
  )

  // Sync connection status
  useEffect(() => {
    dispatch({ type: 'SET_CONNECTED', payload: isConnected })
  }, [isConnected])

  const value = {
    ...state,
    dispatch,
    sendMessage,
    isConnected,
    playAudio,
    stopAudio,
    isSpeaking: state.voiceState === 'speaking',
  }

  return (
    <JarvisContext.Provider value={value}>
      {children}
    </JarvisContext.Provider>
  )
}

// --- Hook ---
export function useJarvis() {
  const context = useContext(JarvisContext)
  if (!context) {
    throw new Error('useJarvis must be used within a JarvisProvider')
  }
  return context
}
