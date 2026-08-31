import { useState, useEffect } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import EmptyState from '../components/shared/EmptyState'

/* ============================================================
   Logs & History Page — Timeline of self-update events, errors,
   rollbacks, connector changes. Filterable, live-updating.
   ============================================================ */

const FILTERS = [
  { value: 'all',          label: 'All Events' },
  { value: 'self_update',  label: 'Self-Updates' },
  { value: 'error',        label: 'Errors' },
  { value: 'connector',    label: 'Connectors' },
  { value: 'skill',        label: 'Skills' },
  { value: 'system',       label: 'System' },
]

const severityConfig = {
  info:     { dot: 'bg-jarvis-blue',   text: 'text-jarvis-blue',   bg: 'bg-jarvis-blue/5' },
  success:  { dot: 'bg-jarvis-green',  text: 'text-jarvis-green',  bg: 'bg-jarvis-green/5' },
  warning:  { dot: 'bg-jarvis-amber',  text: 'text-jarvis-amber',  bg: 'bg-jarvis-amber/5' },
  error:    { dot: 'bg-jarvis-red',    text: 'text-jarvis-red',    bg: 'bg-jarvis-red/5' },
  critical: { dot: 'bg-jarvis-red',    text: 'text-jarvis-red',    bg: 'bg-jarvis-red/10' },
}

export default function Logs() {
  const { logs, dispatch } = useJarvis()
  const { get } = useApi()
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)

  // Fetch logs on mount
  useEffect(() => {
    get('/logs').then(data => {
      const logList = Array.isArray(data) ? data : data?.events || data?.logs || []
      dispatch({ type: 'SET_LOGS', payload: logList })
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  // Filter logs
  const filteredLogs = filter === 'all'
    ? logs
    : logs.filter(log => {
        const type = (log.event_type || log.type || '').toLowerCase()
        if (filter === 'self_update') return type.includes('skill') || type.includes('update')
        if (filter === 'error') return (log.severity || '') === 'error' || type.includes('error')
        if (filter === 'connector') return type.includes('connector')
        if (filter === 'skill') return type.includes('skill')
        if (filter === 'system') return type.includes('system') || type.includes('start') || type.includes('stop')
        return true
      })

  const formatTimestamp = (ts) => {
    if (!ts) return '–'
    const d = new Date(ts)
    const today = new Date()
    if (d.toDateString() === today.toDateString()) {
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    }
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    })
  }

  if (loading) {
    return (
      <PageWrapper title="Logs & History" subtitle="System events and self-update timeline">
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-jarvis-cyan/30 border-t-jarvis-cyan rounded-full animate-spin" />
        </div>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper title="Logs & History" subtitle="System events, self-updates, errors, and rollbacks">

      {/* Filter Bar */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-inter font-medium transition-all
                       border ${
              filter === f.value
                ? 'bg-jarvis-cyan/15 border-jarvis-cyan/30 text-jarvis-cyan'
                : 'bg-transparent border-jarvis-border text-jarvis-text-dim hover:text-jarvis-text-secondary hover:border-jarvis-text-dim'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Timeline */}
      {filteredLogs.length === 0 ? (
        <EmptyState
          icon="◫"
          title="No Events"
          message={filter === 'all'
            ? 'Events will appear here as JARVIS operates — self-updates, errors, and system changes.'
            : 'No events match the selected filter.'}
        />
      ) : (
        <div className="space-y-1 max-w-3xl">
          {filteredLogs.map((log, i) => {
            const severity = log.severity || 'info'
            const sc = severityConfig[severity] || severityConfig.info
            const eventType = log.event_type || log.type || 'event'
            const message = log.description || log.message || log.text || ''

            return (
              <div
                key={log.id || i}
                className={`flex items-start gap-3 px-4 py-3 rounded-lg border border-transparent
                          hover:border-jarvis-border transition-all animate-fade-in ${sc.bg}`}
              >
                {/* Timeline dot + line */}
                <div className="flex flex-col items-center pt-1 flex-shrink-0">
                  <div className={`w-2 h-2 rounded-full ${sc.dot}`} />
                  {i < filteredLogs.length - 1 && (
                    <div className="w-px h-full bg-jarvis-border mt-1 min-h-[16px]" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-inter font-medium uppercase tracking-wider ${sc.text}`}>
                      {eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] text-jarvis-text-dim font-inter">
                      {formatTimestamp(log.timestamp)}
                    </span>
                  </div>
                  {message && (
                    <p className="text-sm text-jarvis-text-secondary font-inter mt-0.5 leading-relaxed">
                      {message}
                    </p>
                  )}
                </div>

                {/* Severity badge */}
                <span className={`text-[10px] px-2 py-0.5 rounded ${sc.bg} ${sc.text} border border-current/10
                                font-inter font-medium uppercase tracking-wider flex-shrink-0`}>
                  {severity}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </PageWrapper>
  )
}
