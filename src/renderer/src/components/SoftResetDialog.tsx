import { useEffect, useId, useRef } from 'react'
import type { SoftResetPrompt } from '../../../shared/git'

interface SoftResetDialogProps {
  prompt: SoftResetPrompt
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

function commitCount(count: number): string {
  return `${count} commit${count === 1 ? '' : 's'}`
}

export function SoftResetDialog({
  prompt,
  busy,
  onConfirm,
  onCancel
}: SoftResetDialogProps): React.JSX.Element {
  const titleId = useId()
  const detailId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const detail =
    prompt.remoteAhead > 0
      ? `The branches have diverged: ${prompt.localName} has ${commitCount(prompt.localAhead)} not on ${prompt.remoteName}, and ${prompt.remoteName} has ${commitCount(prompt.remoteAhead)} not on ${prompt.localName}. A soft reset moves “${prompt.localName}” to ${prompt.remoteName}; your index and working files stay as they are.`
      : `${prompt.localName} is ${commitCount(prompt.localAhead)} ahead of ${prompt.remoteName}. A soft reset moves the branch tip back to ${prompt.remoteName}. Your index and working files stay unchanged, so those changes remain staged.`

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={detailId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel()
      }}
    >
      <div className="app-dialog__content">
        <div>
          <strong className="app-dialog__title" id={titleId}>
            Soft reset local branch “{prompt.localName}” to {prompt.remoteName}?
          </strong>
          <p className="app-dialog__detail" id={detailId}>
            {detail}
          </p>
        </div>

        <div className="app-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="app-dialog__button"
            onClick={onCancel}
            disabled={busy}
            autoFocus
          >
            Cancel
          </button>
          <button
            type="button"
            className="app-dialog__button app-dialog__button--primary"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Soft resetting…' : 'Yes, Soft Reset'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
