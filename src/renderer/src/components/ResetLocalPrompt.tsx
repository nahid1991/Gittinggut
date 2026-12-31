import type { ResetBranchPrompt } from '../../../shared/git'
import { PromptStrip } from './PromptStrip'

interface ResetLocalPromptProps {
  prompt: ResetBranchPrompt
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Top-bar prompt shown before an existing local branch is reset to the chosen
 * remote branch. A soft reset is used when the local branch is ahead (or
 * diverged), and a hard reset when it is only behind.
 */
export function ResetLocalPrompt({
  prompt,
  busy,
  onConfirm,
  onCancel
}: ResetLocalPromptProps): React.JSX.Element {
  const hardReset = prompt.localAhead === 0

  return (
    <PromptStrip title={`Reset local branch "${prompt.localName}" to "${prompt.remoteName}"?`}>
      <button
        type="button"
        className="prompt-strip__button prompt-strip__button--cancel"
        onClick={onCancel}
        disabled={busy}
        autoFocus
      >
        Cancel
      </button>
      <button
        type="button"
        className={`prompt-strip__button prompt-strip__button--${hardReset ? 'danger' : 'primary'}`}
        onClick={onConfirm}
        disabled={busy}
      >
        {busy ? 'Resetting…' : 'Reset local here'}
      </button>
    </PromptStrip>
  )
}
