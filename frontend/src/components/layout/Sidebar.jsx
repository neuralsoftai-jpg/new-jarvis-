import { NavLink, useLocation } from 'react-router-dom'
import { useJarvis } from '../../context/JarvisContext'

/* ============================================================
   Sidebar — Navigation menu with all pages.
   Collapses to bottom nav on mobile.
   ============================================================ */

const navItems = [
  { path: '/',             label: 'Dashboard', icon: '◈' },
  { path: '/chat',         label: 'Chat',      icon: '◉' },
  { path: '/connectors',   label: 'Connectors',icon: '⬡' },
  { path: '/skills',       label: 'Skills',    icon: '⬢' },
  { path: '/updates',      label: 'Self-Updates', icon: '⚡' },
  { path: '/logs',         label: 'Logs',      icon: '◫' },
  { path: '/personality',  label: 'Personality',icon: '◑' },
  { path: '/settings',     label: 'Settings',  icon: '⚙' },
]

export default function Sidebar() {
  const { connected, voiceState } = useJarvis()
  const location = useLocation()

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-60 h-screen bg-jarvis-bg-light border-r border-jarvis-border
                         fixed left-0 top-0 z-40 select-none">
        {/* Logo */}
        <div className="px-5 py-6 border-b border-jarvis-border">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full transition-colors duration-500 ${
              connected ? 'bg-jarvis-green pulse-green' : 'bg-jarvis-red pulse-red'
            }`} />
            <h1 className="font-orbitron text-xl font-bold text-gradient-cyan tracking-wider">
              JARVIS
            </h1>
          </div>
          <p className="text-xs text-jarvis-text-dim mt-1 font-inter pl-6">
            {connected ? 'Systems Online' : 'Offline'}
          </p>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-rajdhani font-medium
                 transition-all duration-200 group
                 ${isActive
                   ? 'bg-jarvis-cyan/10 text-jarvis-cyan border border-jarvis-cyan/20'
                   : 'text-jarvis-text-secondary hover:text-jarvis-text-primary hover:bg-jarvis-bg-hover border border-transparent'
                 }`
              }
            >
              <span className="text-base w-5 text-center group-hover:scale-110 transition-transform">
                {item.icon}
              </span>
              <span className="tracking-wide">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Voice State Indicator */}
        <div className="px-4 py-4 border-t border-jarvis-border">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${
              voiceState === 'idle' ? 'bg-jarvis-text-dim' :
              voiceState === 'listening' ? 'bg-jarvis-green animate-pulse-fast' :
              voiceState === 'thinking' ? 'bg-jarvis-amber animate-pulse-fast' :
              'bg-jarvis-cyan animate-pulse-fast'
            }`} />
            <span className="text-xs text-jarvis-text-dim font-inter capitalize">
              {voiceState === 'idle' ? 'Standing By' : voiceState}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50
                       bg-jarvis-bg-light/95 backdrop-blur-md border-t border-jarvis-border
                       flex items-center justify-around px-2 py-2 safe-area-inset">
        {navItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-xs transition-all
               ${isActive
                 ? 'text-jarvis-cyan'
                 : 'text-jarvis-text-dim hover:text-jarvis-text-secondary'
               }`
            }
          >
            <span className="text-lg">{item.icon}</span>
            <span className="font-rajdhani">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}
