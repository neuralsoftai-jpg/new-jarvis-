import { useJarvis } from '../../context/JarvisContext'
import { useAuth } from '../../context/AuthContext'
import StatusDot from '../shared/StatusDot'

/* ============================================================
   TopBar — Shows connection status, quick system stats & logout.
   ============================================================ */

export default function TopBar() {
  const { connected, systemStats, voiceState, stopAudio } = useJarvis()
  const { logout } = useAuth()

  return (
    <header className="sticky top-0 z-30 bg-jarvis-bg/80 backdrop-blur-md border-b border-jarvis-border px-6 py-3">
      <div className="flex items-center justify-between">
        {/* Left — Page context */}
        <div className="flex items-center gap-3 md:hidden">
          <h1 className="font-orbitron text-lg font-bold text-gradient-cyan">JARVIS</h1>
          <StatusDot status={connected ? 'online' : 'offline'} />
        </div>

        {/* Center — Voice state (desktop) */}
        <div className="hidden md:flex items-center gap-2">
          {voiceState === 'speaking' ? (
            <button
              onClick={stopAudio}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-jarvis-red/20 border border-jarvis-red/50
                         text-jarvis-red hover:bg-jarvis-red/30 transition-all text-xs font-orbitron animate-pulse shadow-glow-sm cursor-pointer"
              title="Click to stop JARVIS speaking"
            >
              <span>⏹</span>
              <span>STOP VOICE</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className={`w-1.5 h-1.5 rounded-full transition-colors ${
                voiceState === 'idle' ? 'bg-jarvis-text-dim' :
                voiceState === 'listening' ? 'bg-jarvis-green animate-pulse' :
                voiceState === 'thinking' ? 'bg-jarvis-amber animate-pulse' :
                'bg-jarvis-cyan animate-pulse'
              }`} />
              <span className="text-xs text-jarvis-text-dim font-inter uppercase tracking-widest">
                {voiceState === 'idle' ? 'Standing By' : voiceState}
              </span>
            </div>
          )}
        </div>

        {/* Right — Quick stats & User Info */}
        <div className="flex items-center gap-4 text-xs font-inter text-jarvis-text-secondary">
          <div className="flex items-center gap-1.5" title="CPU Usage">
            <span className="text-jarvis-text-dim">CPU</span>
            <span className={`font-medium ${
              systemStats.cpu > 80 ? 'text-jarvis-red' :
              systemStats.cpu > 50 ? 'text-jarvis-amber' :
              'text-jarvis-green'
            }`}>
              {Math.round(systemStats.cpu)}%
            </span>
          </div>
          <div className="w-px h-3 bg-jarvis-border" />
          <div className="flex items-center gap-1.5" title="RAM Usage">
            <span className="text-jarvis-text-dim">RAM</span>
            <span className={`font-medium ${
              systemStats.ram > 85 ? 'text-jarvis-red' :
              systemStats.ram > 60 ? 'text-jarvis-amber' :
              'text-jarvis-green'
            }`}>
              {Math.round(systemStats.ram)}%
            </span>
          </div>
          <div className="w-px h-3 bg-jarvis-border hidden sm:block" />
          <div className="hidden sm:flex items-center gap-1.5">
            <StatusDot status={connected ? 'online' : 'offline'} size="sm" />
            <span className="text-jarvis-text-dim">{connected ? 'Online' : 'Offline'}</span>
          </div>
          <div className="w-px h-3 bg-jarvis-border" />

          {/* User Badge & Logout */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-jarvis-cyan/10 border border-jarvis-cyan/30 text-jarvis-cyan font-mono text-[11px]">
              <span>🛡</span>
              <span className="font-semibold">golu</span>
            </div>
            <button
              onClick={logout}
              className="px-2 py-1 rounded bg-jarvis-red/10 border border-jarvis-red/30 hover:bg-jarvis-red/20 text-jarvis-red font-rajdhani text-xs transition-colors cursor-pointer"
              title="Log Out of JARVIS"
            >
              Exit
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
