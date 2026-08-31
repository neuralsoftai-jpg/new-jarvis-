import { useEffect, useRef } from 'react'

/* ============================================================
   ConfirmModal — Used for all destructive actions.
   Dark overlay, JARVIS-styled confirmation dialog.
   ============================================================ */

export default function ConfirmModal({
  isOpen,
  onConfirm,
  onCancel,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
}) {
  const modalRef = useRef(null)

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onCancel])

  // Focus trap
  useEffect(() => {
    if (isOpen && modalRef.current) {
      modalRef.current.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" />

      {/* Modal */}
      <div
        ref={modalRef}
        tabIndex={-1}
        className="relative bg-jarvis-bg-card border border-jarvis-border rounded-xl p-6 w-full max-w-md
                   animate-slide-up shadow-2xl outline-none"
      >
        {/* Warning icon */}
        <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4
                        ${danger ? 'bg-jarvis-red/15 border border-jarvis-red/30' : 'bg-jarvis-amber/15 border border-jarvis-amber/30'}`}>
          <span className={`text-xl ${danger ? 'text-jarvis-red' : 'text-jarvis-amber'}`}>
            {danger ? '⚠' : '?'}
          </span>
        </div>

        <h2 className="font-orbitron text-lg font-bold text-jarvis-text-primary text-center mb-2">
          {title}
        </h2>
        <p className="text-sm text-jarvis-text-secondary font-inter text-center mb-6 leading-relaxed">
          {message}
        </p>

        {/* Actions */}
        <div className="flex items-center gap-3 justify-end">
          <button onClick={onCancel} className="btn-ghost text-sm">
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`${danger ? 'btn-danger' : 'btn-primary'} text-sm`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
