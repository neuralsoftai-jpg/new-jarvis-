/* ============================================================
   StatusDot — Green/Red/Amber dot indicator with optional pulse.
   ============================================================ */

const statusConfig = {
  online:       { color: 'bg-jarvis-green',  pulse: 'pulse-green',  label: 'Online' },
  connected:    { color: 'bg-jarvis-green',  pulse: 'pulse-green',  label: 'Connected' },
  active:       { color: 'bg-jarvis-green',  pulse: 'pulse-green',  label: 'Active' },
  offline:      { color: 'bg-jarvis-red',    pulse: 'pulse-red',    label: 'Offline' },
  disconnected: { color: 'bg-jarvis-red',    pulse: 'pulse-red',    label: 'Disconnected' },
  error:        { color: 'bg-jarvis-red',    pulse: 'pulse-red',    label: 'Error' },
  disabled:     { color: 'bg-jarvis-red',    pulse: '',             label: 'Disabled' },
  warning:      { color: 'bg-jarvis-amber',  pulse: 'pulse-amber',  label: 'Warning' },
  processing:   { color: 'bg-jarvis-amber',  pulse: 'pulse-amber',  label: 'Processing' },
  standby:      { color: 'bg-jarvis-text-dim', pulse: '',           label: 'Standby' },
}

const sizes = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
}

export default function StatusDot({ status = 'offline', size = 'md', showLabel = false }) {
  const config = statusConfig[status] || statusConfig.offline

  return (
    <div className="inline-flex items-center gap-1.5">
      <span
        className={`rounded-full ${config.color} ${config.pulse} ${sizes[size] || sizes.md}`}
        title={config.label}
      />
      {showLabel && (
        <span className="text-xs text-jarvis-text-secondary font-inter">{config.label}</span>
      )}
    </div>
  )
}
