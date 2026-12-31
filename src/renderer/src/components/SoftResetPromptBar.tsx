import { useId } from 'react'
import type { SoftResetPrompt } from '../../../shared/git'

interface SoftResetPromptBarProps {
  prompt: SoftResetPrompt
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

function commitCount(count: number): string {
  return `${count} commit${count === 1 ? '' : 's'}`
}

export function SoftResetPromptBar({
  prompt,
  busy,
  onConfirm,
  onCancel
}: SoftResetPromptBarProps): React.JSX.Element {
  const titleId = useId()
  const detailId = useId()

  const detail =
    prompt.remoteAhead > 0
      ? `The branches have diverged: ${prompt.localName} has ${commitCount(prompt.localAhead)} not on ${prompt.remoteName}, and ${prompt.remoteName} has ${commitCount(prompt.remoteAhead)} not on ${prompt.localName}. A soft reset moves “${prompt.localName}” to ${prompt.remoteName}; your index and working files stay as they are.`
      : `${prompt.localName} is ${commitCount(prompt.localAhead)} ahead of ${prompt.remoteName}. A soft reset moves the branch tip back to ${prompt.remoteName}. Your index and working files stay unchanged, so those changes remain staged.`

  return (
    <section
      className="soft-reset-prompt"
      role="alertdialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={detailId}
    >
      <div className="soft-reset-prompt__copy">
        <strong className="soft-reset-prompt__title" id={titleId}>
          Soft reset local branch “{prompt.localName}” to {prompt.remoteName}?
        </strong>
        <p className="soft-reset-prompt__detail" id={detailId}>
          {detail}
        </p>
      </div>

      <div className="soft-reset-prompt__actions">
        <button
          type="button"
          className="soft-reset-prompt__cancel"
          onClick={onCancel}
          disabled={busy}
          autoFocus
        >
          Cancel
        </button>
        <button
          type="button"
          className="soft-reset-prompt__confirm"
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Soft resetting…' : 'Yes, Soft Reset'}
        </button>
      </div>
    </section>
  )
}
