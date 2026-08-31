import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import VoiceVisualizer from '../components/voice/VoiceVisualizer'
import InputBar from '../components/shared/InputBar'
import SystemStatsChart from '../components/charts/SystemStatsChart'
import StatusDot from '../components/shared/StatusDot'

/* ============================================================
   Home / Dashboard Page
   - Voice Visualizer front and center
   - InputBar below the visualizer
   - Quick stats, recent activity feed, connector status strip
   ============================================================ */

export default function Home() {
  const { systemStats, activityFeed, connectors, connected, dispatch } = useJarvis()
  const { get } = useApi()
  const navigate = useNavigate()

  // Fetch connectors on mount
  useEffect(() => {
    get('/connectors').then(data => {
      if (data) dispatch({ type: 'SET_CONNECTORS', payload: Array.isArray(data) ? data : data.connectors || [] })
    }).catch(() => {})
  }, [])

  // Fetch initial system status
  useEffect(() => {
    get('/system/status').then(data => {
      if (data?.system) {
        dispatch({
          type: 'SET_SYSTEM_STATS',
          payload: {
            cpu: data.system.cpu_percent,
            ram: data.system.memory_percent,
            uptime: data.uptime_human,
          },
        })
      }
    }).catch(() => {})
  }, [])

  const severityColor = {
    info: 'text-jarvis-blue',
    success: 'text-jarvis-green',
    warning: 'text-jarvis-amber',
    error: 'text-jarvis-red',
  }

  return (
    <PageWrapper>
      <div className="max-w-4xl mx-auto space-y-8">

        {/* Voice Visualizer — Hero Section */}
        <section className="relative flex flex-col items-center pt-4 pb-6 hud-grid rounded-2xl">
          <VoiceVisualizer size="lg" />

          {/* InputBar below visualizer */}
          <div className="mt-8 w-full max-w-xl px-4">
            <InputBar />
          </div>
        </section>

        {/* Stats + Activity Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* System Stats Chart */}
          <SystemStatsChart />

          {/* Recent Activity Feed */}
          <div className="card-glow p-4">
            <h3 className="font-rajdhani font-semibold text-jarvis-text-primary text-sm mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-jarvis-amber" />
              Recent Activity
            </h3>
            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
              {activityFeed.length === 0 ? (
                <p className="text-xs text-jarvis-text-dim font-inter py-4 text-center">
                  No recent activity
                </p>
              ) : (
                activityFeed.map((item, i) => (
                  <div key={i} className="flex items-start gap-2 py-1.5 animate-fade-in">
                    <div className={`w-1 h-1 rounded-full mt-1.5 flex-shrink-0 ${
                      item.severity === 'error' ? 'bg-jarvis-red' :
                      item.severity === 'warning' ? 'bg-jarvis-amber' :
                      item.severity === 'success' ? 'bg-jarvis-green' :
                      'bg-jarvis-blue'
                    }`} />
                    <div className="min-w-0">
                      <p className={`text-xs font-inter truncate ${severityColor[item.severity] || 'text-jarvis-text-secondary'}`}>
                        {item.text}
                      </p>
                      {item.timestamp && (
                        <p className="text-[10px] text-jarvis-text-dim mt-0.5">
                          {new Date(item.timestamp).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Connector Status Strip */}
        {connectors.length > 0 && (
          <div className="card-glow p-4">
            <h3 className="font-rajdhani font-semibold text-jarvis-text-primary text-sm mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-jarvis-green" />
              Connected Services
            </h3>
            <div className="flex flex-wrap gap-3">
              {connectors.map((conn) => (
                <button
                  key={conn.id || conn.name}
                  onClick={() => navigate('/connectors')}
                  className="flex items-center gap-2 bg-jarvis-bg border border-jarvis-border rounded-lg
                           px-3 py-2 text-xs font-inter text-jarvis-text-secondary
                           hover:border-jarvis-cyan/30 hover:text-jarvis-text-primary transition-all group"
                >
                  <StatusDot status={conn.status === 'connected' ? 'online' : 'offline'} size="sm" />
                  <span className="group-hover:text-jarvis-cyan transition-colors">
                    {conn.display_name || conn.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick Info Bar */}
        <div className="flex items-center justify-center gap-6 text-xs text-jarvis-text-dim font-inter py-2">
          <span>Status: {connected ? '🟢 Online' : '🔴 Offline'}</span>
          <span>·</span>
          <span>Uptime: {systemStats.uptime || '–'}</span>
          <span>·</span>
          <span>CPU: {Math.round(systemStats.cpu)}%</span>
          <span>·</span>
          <span>RAM: {Math.round(systemStats.ram)}%</span>
        </div>
      </div>
    </PageWrapper>
  )
}
