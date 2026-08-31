/* ============================================================
   EmptyState — Shown when a list (Skills/Connectors/Logs) is empty.
   ============================================================ */

export default function EmptyState({
  icon = '◇',
  title = 'Nothing here yet',
  message = 'Items will appear here as they are added.',
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-jarvis-bg-hover border border-jarvis-border
                      flex items-center justify-center mb-4">
        <span className="text-2xl text-jarvis-text-dim">{icon}</span>
      </div>
      <h3 className="font-rajdhani font-semibold text-lg text-jarvis-text-secondary mb-1">
        {title}
      </h3>
      <p className="text-sm text-jarvis-text-dim font-inter text-center max-w-xs">
        {message}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
