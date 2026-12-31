import { useEffect, useRef } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import type { ToastMessage } from '../lib/useToasts'

interface ToastStackProps {
  toasts: ToastMessage[]
  onDismiss: (id: number) => void
}

/**
 * Transient notifications anchored to the bottom-right of the window. The stack
 * is a manual popover so it lives in the top layer and stays visible over modal
 * dialogs; it is re-shown whenever the list changes to sit above a newer dialog.
 */
export function ToastStack({ toasts, onDismiss }: ToastStackProps): React.JSX.Element {
  const stackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const stack = stackRef.current
    if (!stack) return
    if (stack.matches(':popover-open')) stack.hidePopover()
    if (toasts.length > 0) stack.showPopover()
  }, [toasts])

  return (
    <div ref={stackRef} popover="manual" className="toast-stack">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.tone}`}
          role={toast.tone === 'error' ? 'alert' : 'status'}
        >
          {toast.tone === 'success' ? (
            <CircleCheck size={15} aria-hidden="true" />
          ) : (
            <CircleAlert size={15} aria-hidden="true" />
          )}
          <span className="toast__message">{toast.message}</span>
          <button
            type="button"
            className="toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
