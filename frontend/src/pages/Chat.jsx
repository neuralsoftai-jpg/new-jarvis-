import { useState, useEffect, useRef, useCallback } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import InputBar from '../components/shared/InputBar'

/* ============================================================
   Chat / Transcript Page
   - Message bubbles (user right, JARVIS left)
   - Search bar
   - Shared InputBar at bottom
   - Auto-scroll, live WebSocket updates
   ============================================================ */

export default function Chat() {
  const { messages, dispatch } = useJarvis()
  const { get } = useApi()
  const [search, setSearch] = useState('')
  const [filteredMessages, setFilteredMessages] = useState([])
  const messagesEndRef = useRef(null)
  const containerRef = useRef(null)
  const isNearBottom = useRef(true)

  // Fetch history on mount
  useEffect(() => {
    get('/chat/history').then(data => {
      if (data?.messages) {
        dispatch({ type: 'SET_MESSAGES', payload: data.messages })
      }
    }).catch(() => {})
  }, [])

  // Filter messages by search
  useEffect(() => {
    if (!search.trim()) {
      setFilteredMessages(messages)
    } else {
      const q = search.toLowerCase()
      setFilteredMessages(
        messages.filter(m =>
          (m.content || m.text || '').toLowerCase().includes(q)
        )
      )
    }
  }, [messages, search])

  // Auto-scroll when new messages arrive (if user is near bottom)
  useEffect(() => {
    if (isNearBottom.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [filteredMessages])

  // Track scroll position
  const handleScroll = useCallback(() => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    isNearBottom.current = scrollHeight - scrollTop - clientHeight < 100
  }, [])

  // Handle response from InputBar
  const handleResponse = (response) => {
    // Messages already added via WebSocket events in JarvisContext
  }

  const formatTime = (timestamp) => {
    if (!timestamp) return ''
    try {
      return new Date(timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return ''
    }
  }

  return (
    <PageWrapper noPadding>
      <div className="flex flex-col h-[calc(100vh-57px)]">
        {/* Search Bar */}
        <div className="px-4 pt-4 pb-2">
          <div className="relative max-w-2xl mx-auto">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-jarvis-text-dim text-sm">
              ⌕
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversation..."
              className="input-glow w-full pl-9 text-sm"
            />
          </div>
        </div>

        {/* Messages */}
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
        >
          <div className="max-w-2xl mx-auto space-y-3">
            {filteredMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="w-16 h-16 rounded-full bg-jarvis-bg-hover border border-jarvis-border
                              flex items-center justify-center mb-4">
                  <span className="text-2xl text-jarvis-text-dim">◉</span>
                </div>
                <p className="text-sm text-jarvis-text-dim font-inter">
                  {search ? 'No messages match your search' : 'Start a conversation with JARVIS'}
                </p>
              </div>
            ) : (
              filteredMessages.map((msg, i) => {
                const isUser = msg.role === 'user'
                const text = msg.content || msg.text || ''

                return (
                  <div
                    key={msg.id || i}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-slide-up`}
                  >
                    <div
                      className={`max-w-[80%] sm:max-w-[70%] rounded-2xl px-4 py-3 text-sm font-inter
                                 leading-relaxed ${
                        isUser
                          ? 'bg-jarvis-cyan/15 border border-jarvis-cyan/20 text-jarvis-text-primary rounded-br-md'
                          : 'bg-jarvis-bg-card border border-jarvis-border text-jarvis-text-primary rounded-bl-md'
                      }`}
                    >
                      {/* Sender label */}
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-orbitron uppercase tracking-wider ${
                          isUser ? 'text-jarvis-cyan' : 'text-jarvis-blue'
                        }`}>
                          {isUser ? 'You' : 'JARVIS'}
                        </span>
                        {msg.provider && (
                          <span className="text-[9px] text-jarvis-text-dim bg-jarvis-bg rounded px-1.5 py-0.5">
                            {msg.provider}
                          </span>
                        )}
                      </div>

                      {/* Image thumbnail if present */}
                      {msg.image_url && (
                        <div className="mb-2 rounded-lg overflow-hidden border border-jarvis-border">
                          <img src={msg.image_url} alt="" className="max-w-full max-h-48 object-cover" />
                        </div>
                      )}

                      {/* Text content */}
                      <p className="whitespace-pre-wrap break-words">{text}</p>

                      {/* Metadata */}
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] text-jarvis-text-dim">
                          {formatTime(msg.timestamp)}
                        </span>
                        {msg.latency_ms && (
                          <span className="text-[10px] text-jarvis-text-dim">
                            · {Math.round(msg.latency_ms)}ms
                          </span>
                        )}
                        {msg.metadata?.type === 'vision' && (
                          <span className="text-[9px] text-jarvis-amber bg-jarvis-amber/10 rounded px-1.5 py-0.5">
                            🖼 Vision
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* InputBar */}
        <div className="px-4 py-3 border-t border-jarvis-border bg-jarvis-bg-light/50 backdrop-blur-sm">
          <InputBar onResponse={handleResponse} />
        </div>
      </div>
    </PageWrapper>
  )
}
