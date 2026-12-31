import type { PushPrompt } from '../../../shared/git'
import { PromptStrip } from './PromptStrip'

interface PushPromptStripProps {
  prompt: PushPrompt
  pushing: boolean
  pulling: boolean
  onFastForward: () => void
  onForcePush: () => void
  onCancel: () => void
}

/** Top-bar prompt shown when a push finds the remote branch ahead of the local branch. */
export function PushPromptStrip({
  prompt,
  pushing,
  pulling,
  onFastForward,
  onForcePush,
  onCancel
}: PushPromptStripProps): React.JSX.Element {
  const busy = pushing || pulling
  const diverged = prompt.localAhead > 0
  const title = diverged
    ? `${prompt.branch} and ${prompt.upstreamName} have diverged`
    : `${prompt.upstreamName} is ahead of ${prompt.branch}`

  return (
    <PromptStrip title={title}>
      <button
        type="button"
        className="prompt-strip__button prompt-strip__button--cancel"
        onClick={onCancel}
        disabled={busy}
        autoFocus
      >
        Cancel
      </button>
      {prompt.canFastForward && (
        <button
          type="button"
          className="prompt-strip__button prompt-strip__button--primary"
          onClick={onFastForward}
          disabled={busy}
        >
          {pulling ? 'Fast-forwarding…' : 'Fast-forward'}
        </button>
      )}
      <button
        type="button"
        className="prompt-strip__button prompt-strip__button--danger"
        onClick={onForcePush}
        disabled={busy}
      >
        {pushing ? 'Force pushing…' : 'Force push'}
      </button>
    </PromptStrip>
  )
}
