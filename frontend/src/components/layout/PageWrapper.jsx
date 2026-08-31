/* ============================================================
   PageWrapper — Consistent page container with padding,
   max-width, and scroll behavior.
   ============================================================ */

export default function PageWrapper({ children, title, subtitle, noPadding = false }) {
  return (
    <div className={`flex-1 overflow-y-auto ${noPadding ? '' : 'p-4 sm:p-6'}`}>
      {title && (
        <div className="mb-6">
          <h1 className="font-orbitron text-xl sm:text-2xl font-bold text-jarvis-text-primary tracking-wide">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-jarvis-text-secondary mt-1 font-inter">{subtitle}</p>
          )}
        </div>
      )}
      {children}
    </div>
  )
}
