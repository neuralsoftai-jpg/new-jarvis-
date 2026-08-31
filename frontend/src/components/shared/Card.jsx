/* ============================================================
   Card — Generic glowing card used across Skills, Connectors, Logs.
   Supports header, status, actions, and hover effects.
   ============================================================ */

import StatusDot from './StatusDot'

export default function Card({
  title,
  subtitle,
  status,
  icon,
  children,
  actions,
  onClick,
  className = '',
  animate = true,
}) {
  return (
    <div
      className={`card-glow p-4 sm:p-5 ${animate ? 'animate-fade-in' : ''}
                  ${onClick ? 'cursor-pointer' : ''} ${className}`}
      onClick={onClick}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          {icon && (
            <div className="w-9 h-9 rounded-lg bg-jarvis-cyan/10 border border-jarvis-cyan/20
                          flex items-center justify-center text-jarvis-cyan text-sm flex-shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-rajdhani font-semibold text-jarvis-text-primary text-base truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-jarvis-text-secondary font-inter truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {status && <StatusDot status={status} size="md" />}
      </div>

      {/* Content */}
      {children && <div className="text-sm text-jarvis-text-secondary font-inter">{children}</div>}

      {/* Actions */}
      {actions && (
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-jarvis-border">
          {actions}
        </div>
      )}
    </div>
  )
}
