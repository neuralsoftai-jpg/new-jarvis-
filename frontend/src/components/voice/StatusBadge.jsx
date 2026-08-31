import { useJarvis } from '../../context/JarvisContext'

/* ============================================================
   StatusBadge — Small pill showing current voice mode.
   ============================================================ */

const config = {
  idle:      { label: 'Standby',    bg: 'bg-jarvis-text-dim/15', text: 'text-jarvis-text-dim',     border: 'border-jarvis-text-dim/20' },
  listening: { label: 'Listening',  bg: 'bg-jarvis-green/15',    text: 'text-jarvis-green',        border: 'border-jarvis-green/20' },
  thinking:  { label: 'Thinking',   bg: 'bg-jarvis-amber/15',    text: 'text-jarvis-amber',        border: 'border-jarvis-amber/20' },
  speaking:  { label: 'Speaking',   bg: 'bg-jarvis-cyan/15',     text: 'text-jarvis-cyan',         border: 'border-jarvis-cyan/20' },
}

export default function StatusBadge() {
  const { voiceState } = useJarvis()
  const c = config[voiceState] || config.idle

  return (
    <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border
                    text-xs font-inter font-medium transition-all duration-300
                    ${c.bg} ${c.text} ${c.border}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.text.replace('text-', 'bg-')} ${
        voiceState !== 'idle' ? 'animate-pulse' : ''
      }`} />
      {c.label}
    </div>
  )
}
