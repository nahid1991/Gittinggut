import { useEffect, useState } from 'react'
import { ArrowLeft, FileWarning, LoaderCircle, Minus, Plus, TriangleAlert, X } from 'lucide-react'
import type {
  FileDiffHunk,
  FileDiffLine,
  FilePreviewResult,
  FilePreviewTarget,
  FilePreviewUnavailableReason,
  StagingAction
} from '../../../shared/git'
import { STATUS_LABELS, changeDescription, statusIcon } from '../lib/fileChangeView'

interface FilePreviewProps {
  repoRoot: string
  target: FilePreviewTarget
  /** A snapshot/commit identity: a new value refetches the same target. */
  revision: unknown
  actionsDisabled: boolean
  onStageAction: (action: StagingAction) => void
  onBack: () => void
}

interface PreviewState {
  key: string
  revision: unknown
  result: FilePreviewResult
}

interface LineAction {
  label: string
  ariaLabel: string
  tone: 'stage' | 'unstage'
  disabled: boolean
  onClick: () => void
}

const UNAVAILABLE_MESSAGES: Record<FilePreviewUnavailableReason, string> = {
  binary: 'Binary file — a text diff cannot be shown.',
  'format-only':
    'Only the file format changed (for example UTF-8 to UTF-8 BOM) — a text diff cannot be shown.',
  'too-large': 'This diff is too large to show.',
  unsupported: 'A text diff is not available for this file.'
}

function splitPath(path: string): { directory: string; fileName: string } {
  const separator = path.lastIndexOf('/')
  if (separator === -1) return { directory: '', fileName: path }
  return { directory: path.slice(0, separator), fileName: path.slice(separator + 1) }
}

function sourceLabel(target: FilePreviewTarget): string {
  if (target.source.kind === 'commit') return `Commit ${target.source.hash.slice(0, 7)}`
  return target.source.side === 'staged' ? 'Staged' : 'Unstaged'
}

function DiffLine({
  line,
  action
}: {
  line: FileDiffLine
  action?: LineAction
}): React.JSX.Element {
  if (line.kind === 'no-newline') {
    return (
      <li className="file-preview__line file-preview__line--meta">
        <span className="file-preview__meta">{line.text}</span>
      </li>
    )
  }

  const marker = line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '
  const content = (
    <>
      <span className="file-preview__num file-preview__num--old">{line.oldLine ?? ''}</span>
      <span className="file-preview__num file-preview__num--new">{line.newLine ?? ''}</span>
      <span className="file-preview__marker">{marker}</span>
      <span className="file-preview__code">{line.text || '\u00a0'}</span>
    </>
  )

  return (
    <li
      className={`file-preview__line file-preview__line--${line.kind}${action ? ' file-preview__line--actionable' : ''}`}
    >
      <span className="file-preview__line-action-slot">
        {action && (
          <button
            type="button"
            className={`file-preview__line-action file-preview__line-action--${action.tone}`}
            aria-label={action.ariaLabel}
            data-tooltip={action.label}
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.tone === 'stage' ? (
              <Plus size={12} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Minus size={12} strokeWidth={2.5} aria-hidden="true" />
            )}
          </button>
        )}
      </span>
      {action ? (
        <button
          type="button"
          className="file-preview__line-main"
          aria-label={action.ariaLabel}
          disabled={action.disabled}
          onClick={action.onClick}
        >
          {content}
        </button>
      ) : (
        <span className="file-preview__line-main">{content}</span>
      )}
    </li>
  )
}

function hunkLineCount(hunk: FileDiffHunk): string {
  const added = hunk.lines.filter((line) => line.kind === 'added').length
  const removed = hunk.lines.filter((line) => line.kind === 'removed').length
  return `+${added} −${removed}`
}

/** Read-only text diff for one file row, shared by commit details and the working tree. */
export function FilePreview({
  repoRoot,
  target,
  revision,
  actionsDisabled,
  onStageAction,
  onBack
}: FilePreviewProps): React.JSX.Element {
  const requestKey = JSON.stringify({ repoRoot, target })
  const [state, setState] = useState<PreviewState | null>(null)

  useEffect(() => {
    let cancelled = false
    const request = JSON.parse(requestKey) as { repoRoot: string; target: FilePreviewTarget }

    window.api
      .filePreview(request.repoRoot, request.target)
      .then((result) => {
        if (cancelled) return
        setState({ key: requestKey, revision, result })
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setState({
          key: requestKey,
          revision,
          result: {
            status: 'error',
            message: cause instanceof Error ? cause.message : String(cause)
          }
        })
      })

    return () => {
      cancelled = true
    }
  }, [requestKey, revision])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onBack()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onBack])

  const result =
    state && state.key === requestKey && state.revision === revision ? state.result : null
  const preview = result?.status === 'ok' ? result.preview : null
  const { directory, fileName } = splitPath(target.path)

  const workingSide = target.source.kind === 'working' ? target.source.side : null
  const canStageDiff = preview !== null && workingSide !== null && target.status === 'modified'
  const stageDirection = workingSide === 'unstaged'
  const hunkActionLabel = stageDirection ? 'Stage Hunk' : 'Unstage Hunk'
  const lineActionLabel = stageDirection ? 'Stage this line' : 'Unstage this line'

  return (
    <section
      className="file-preview"
      data-status={target.status}
      aria-label={`File preview: ${target.path}`}
    >
      <header className="file-preview__bar">
        <button
          type="button"
          className="file-preview__back"
          onClick={onBack}
          aria-label="Back to file list"
          title="Back to file list"
          autoFocus
        >
          <ArrowLeft size={13} aria-hidden="true" />
          Back
        </button>
        <span className="file-preview__context">{sourceLabel(target)}</span>
        <span className="file-preview__spacer" aria-hidden="true" />
        {result?.status === 'ok' && (
          <span className="file-preview__counts" aria-label="Diff line counts">
            <span className="file-preview__count-add">+{result.preview.additions}</span>
            <span className="file-preview__count-del">−{result.preview.deletions}</span>
          </span>
        )}
        <button
          type="button"
          className="file-preview__close"
          onClick={onBack}
          aria-label="Close file preview"
          title="Close file preview"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </header>

      <div className="file-preview__file" title={changeDescription(target)}>
        <span className="file-preview__status">{statusIcon(target.status)}</span>
        <div className="file-preview__identity">
          <span className="file-preview__name">{fileName}</span>
          <span className="file-preview__path" title={target.path}>
            {directory || 'repository root'}
          </span>
          <span className="file-preview__change">
            {STATUS_LABELS[target.status]}
            {target.oldPath && target.oldPath !== target.path ? ` from ${target.oldPath}` : ''}
          </span>
        </div>
      </div>

      <div className="file-preview__body">
        {!result && (
          <div className="file-preview__state" role="status">
            <LoaderCircle size={15} className="spin" aria-hidden="true" />
            Loading diff…
          </div>
        )}

        {result?.status === 'error' && (
          <div className="file-preview__state file-preview__state--error" role="alert">
            <TriangleAlert size={18} aria-hidden="true" />
            <strong>Could not load this file preview</strong>
            <p>{result.message}</p>
          </div>
        )}

        {result?.status === 'unavailable' && (
          <div className="file-preview__state file-preview__state--unavailable" role="status">
            <FileWarning size={20} aria-hidden="true" />
            <strong>Preview unavailable</strong>
            <p>{UNAVAILABLE_MESSAGES[result.reason]}</p>
          </div>
        )}

        {preview && preview.hunks.length === 0 && (
          <div className="file-preview__state" role="status">
            No textual changes in this file.
          </div>
        )}

        {preview && preview.hunks.length > 0 && (
          <div
            className="file-preview__scroll"
            tabIndex={0}
            role="region"
            aria-label="Unified diff"
          >
            <div className="file-preview__diff">
              {preview.headerLines.length > 0 && (
                <div className="file-preview__headers" aria-hidden="true">
                  {preview.headerLines.map((line, index) => (
                    <div className="file-preview__header-line" key={`${index}:${line}`}>
                      {line}
                    </div>
                  ))}
                </div>
              )}

              {preview.hunks.map((hunk) => {
                const noNewline = hunk.lines.some((line) => line.kind === 'no-newline')
                return (
                  <section className="file-preview__hunk" key={hunk.id}>
                    <div className="file-preview__hunk-header">
                      <span className="file-preview__hunk-label">{hunk.header}</span>
                      <span className="file-preview__hunk-count">{hunkLineCount(hunk)}</span>
                      {canStageDiff && (
                        <button
                          type="button"
                          className={`file-preview__hunk-action file-preview__hunk-action--${stageDirection ? 'stage' : 'unstage'}`}
                          aria-label={`${hunkActionLabel}: hunk at line ${hunk.oldStart} of ${target.path}`}
                          disabled={actionsDisabled}
                          onClick={() =>
                            onStageAction({
                              kind: stageDirection ? 'stage-hunk' : 'unstage-hunk',
                              target,
                              hunkId: hunk.id,
                              fingerprint: preview.fingerprint
                            })
                          }
                        >
                          {hunkActionLabel}
                        </button>
                      )}
                    </div>

                    <ol className="file-preview__hunk-lines">
                      {hunk.lines.map((line) => {
                        const action: LineAction | undefined =
                          canStageDiff &&
                          !noNewline &&
                          (line.kind === 'added' || line.kind === 'removed')
                            ? {
                                label: lineActionLabel,
                                ariaLabel: `${lineActionLabel}: ${line.kind} line ${line.newLine ?? line.oldLine ?? ''} of ${target.path}`,
                                tone: stageDirection ? 'stage' : 'unstage',
                                disabled: actionsDisabled,
                                onClick: () =>
                                  onStageAction({
                                    kind: stageDirection ? 'stage-line' : 'unstage-line',
                                    target,
                                    hunkId: hunk.id,
                                    lineId: line.id,
                                    fingerprint: preview.fingerprint
                                  })
                              }
                            : undefined

                        return <DiffLine key={line.id} line={line} action={action} />
                      })}
                    </ol>
                  </section>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
