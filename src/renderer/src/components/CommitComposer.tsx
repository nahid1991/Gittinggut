import { useState } from 'react'
import type { CommitMessageInput } from '../../../shared/git'

const SUMMARY_LIMIT = 72

interface CommitComposerProps {
  stagedCount: number
  committing: boolean
  disabled: boolean
  onCommit: (message: CommitMessageInput) => Promise<boolean>
}

export function CommitComposer({
  stagedCount,
  committing,
  disabled,
  onCommit
}: CommitComposerProps): React.JSX.Element {
  const [summary, setSummary] = useState('')
  const [description, setDescription] = useState('')
  const hasSummary = summary.trim().length > 0
  const canCommit = stagedCount > 0 && hasSummary && !disabled

  const buttonLabel =
    stagedCount === 0
      ? 'Stage Changes to Commit'
      : hasSummary
        ? 'Commit Staged Changes'
        : 'Type a message to commit'

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!canCommit) return

    const committed = await onCommit({
      summary: summary.trim(),
      description: description.trim()
    })
    if (committed) {
      setSummary('')
      setDescription('')
    }
  }

  const onDescriptionKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <form className="commit-composer" onSubmit={(event) => void submit(event)}>
      <div className="commit-composer__summary-row">
        <input
          type="text"
          className="commit-composer__summary"
          aria-label="Commit summary"
          placeholder="Commit summary"
          value={summary}
          maxLength={SUMMARY_LIMIT}
          disabled={disabled}
          autoComplete="off"
          onChange={(event) => setSummary(event.target.value)}
        />
        <span
          className="commit-composer__count"
          aria-label={`${SUMMARY_LIMIT - summary.length} characters remaining`}
        >
          {SUMMARY_LIMIT - summary.length}
        </span>
      </div>

      <textarea
        className="commit-composer__description"
        aria-label="Commit description"
        placeholder="Description"
        value={description}
        rows={3}
        disabled={disabled}
        onChange={(event) => setDescription(event.target.value)}
        onKeyDown={onDescriptionKeyDown}
      />

      <button
        type="submit"
        className={`commit-composer__submit${canCommit ? ' is-ready' : ''}`}
        disabled={!canCommit || committing}
      >
        {committing ? 'Committing…' : buttonLabel}
      </button>
    </form>
  )
}
