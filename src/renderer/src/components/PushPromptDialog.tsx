import { useEffect, useId, useRef } from 'react'
import type { PushPrompt } from '../../../shared/git'

interface PushPromptDialogProps {
  prompt: PushPrompt
  pushing: boolean
  pulling: boolean
  error: string | null
  onFastForward: () => void
  onForcePush: () => void
  onCancel: () => void
}

function commitCount(count: number): string {
  return `${count} commit${count === 1 ? '' : 's'}`
}

/** Shown when a push finds the remote branch has commits the local branch lacks. */
export function PushPromptDialog({
  prompt,
  pushing,
  pulling,
  error,
  onFastForward,
  onForcePush,
  onCancel
}: PushPromptDialogProps): React.JSX.Element {
  const titleId = useId()
  const detailId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const busy = pushing || pulling

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const diverged = prompt.localAhead > 0
  const title = diverged
    ? `${prompt.branch} and ${prompt.upstreamName} have diverged`
    : `${prompt.upstreamName} is ahead of ${prompt.branch}`

  const detail =
    `${prompt.upstreamName} has ${commitCount(prompt.remoteAhead)} not on ${prompt.branch}.` +
    (diverged
      ? ` ${prompt.branch} has ${commitCount(prompt.localAhead)} not on ${prompt.upstreamName}.`
      : '') +
    (prompt.canFastForward
      ? ` Fast-forwarding moves ${prompt.branch} to ${prompt.upstreamName} without creating a merge commit.`
      : ' A fast-forward is not possible while the branches have diverged.') +
    ` Force pushing replaces ${prompt.upstreamName} with your local ${prompt.branch} and discards the remote commits listed above.`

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
            {title}
          </strong>
          <p className="app-dialog__detail" id={detailId}>
            {detail}
          </p>
        </div>

        {error && (
          <p className="app-dialog__error" role="alert">
            {error}
          </p>
        )}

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
          {prompt.canFastForward && (
            <button
              type="button"
              className="app-dialog__button app-dialog__button--primary"
              onClick={onFastForward}
              disabled={busy}
            >
              {pulling ? 'Fast-forwarding…' : 'Fast-forward'}
            </button>
          )}
          <button
            type="button"
            className="app-dialog__button app-dialog__button--danger"
            onClick={onForcePush}
            disabled={busy}
          >
            {pushing ? 'Force pushing…' : 'Force push'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
