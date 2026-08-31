import { useEffect, useRef, useState, useCallback } from 'react'

/* ============================================================
   useWebSocket — Manages WebSocket connection with:
   - Auto-reconnect with exponential backoff
   - Heartbeat (ping/pong)
   - Event routing via callback
   ============================================================ */

export function useWebSocket(url, onEvent) {
  const [isConnected, setIsConnected] = useState(false)
  const wsRef = useRef(null)
  const reconnectAttempts = useRef(0)
  const reconnectTimeout = useRef(null)
  const heartbeatInterval = useRef(null)
  const onEventRef = useRef(onEvent)
  const urlRef = useRef(url)
  const unmountedRef = useRef(false)

  // Keep refs up to date
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    urlRef.current = url
  }, [url])

  const cleanup = useCallback(() => {
    if (heartbeatInterval.current) {
      clearInterval(heartbeatInterval.current)
      heartbeatInterval.current = null
    }
  }, [])

  // Single effect for the entire WebSocket lifecycle
  useEffect(() => {
    unmountedRef.current = false

    function scheduleReconnect() {
      if (unmountedRef.current) return
      const attempts = reconnectAttempts.current
      const delay = Math.min(1000 * Math.pow(2, attempts), 30000)
      const jitter = delay * (0.75 + Math.random() * 0.5)

      console.log(`[WS] Reconnecting in ${Math.round(jitter / 1000)}s (attempt ${attempts + 1})`)

      reconnectTimeout.current = setTimeout(() => {
        reconnectAttempts.current++
        connect()
      }, jitter)
    }

    function connect() {
      if (unmountedRef.current) return

      // Cleanup existing connection
      if (wsRef.current) {
        wsRef.current.onclose = null // Prevent triggering reconnect
        wsRef.current.close()
        wsRef.current = null
      }

      try {
        const ws = new WebSocket(urlRef.current)
        wsRef.current = ws

        ws.onopen = () => {
          if (unmountedRef.current) { ws.close(); return }
          console.log('[WS] Connected to JARVIS')
          setIsConnected(true)
          reconnectAttempts.current = 0

          // Start heartbeat
          if (heartbeatInterval.current) clearInterval(heartbeatInterval.current)
          heartbeatInterval.current = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('ping')
            }
          }, 30000)
        }

        ws.onmessage = (event) => {
          if (event.data === 'pong') return

          try {
            const data = JSON.parse(event.data)
            onEventRef.current?.(data)
          } catch (e) {
            console.warn('[WS] Failed to parse message:', event.data)
          }
        }

        ws.onclose = (event) => {
          console.log('[WS] Disconnected', event.code, event.reason)
          setIsConnected(false)
          if (heartbeatInterval.current) {
            clearInterval(heartbeatInterval.current)
            heartbeatInterval.current = null
          }
          if (!unmountedRef.current) {
            scheduleReconnect()
          }
        }

        ws.onerror = (error) => {
          console.error('[WS] Error:', error)
        }
      } catch (e) {
        console.error('[WS] Failed to connect:', e)
        if (!unmountedRef.current) {
          scheduleReconnect()
        }
      }
    }

    connect()

    return () => {
      unmountedRef.current = true
      if (heartbeatInterval.current) {
        clearInterval(heartbeatInterval.current)
        heartbeatInterval.current = null
      }
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current)
        reconnectTimeout.current = null
      }
      if (wsRef.current) {
        wsRef.current.onclose = null
        wsRef.current.close()
        wsRef.current = null
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const sendMessage = useCallback((message) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(typeof message === 'string' ? message : JSON.stringify(message))
      return true
    }
    console.warn('[WS] Cannot send — not connected')
    return false
  }, [])

  return { isConnected, sendMessage }
}
