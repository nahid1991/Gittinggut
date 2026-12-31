import type { GitFileChange } from '../../../shared/git'
import { STATUS_LABELS, changeDescription, statusIcon } from '../lib/fileChangeView'

function splitPath(path: string): { directory: string; fileName: string } {
  const separator = path.lastIndexOf('/')
  if (separator === -1) return { directory: '', fileName: path }
  return { directory: path.slice(0, separator), fileName: path.slice(separator + 1) }
}

interface FileChangeRowProps {
  change: GitFileChange
  onSelect?: (change: GitFileChange) => void
  action?: FileChangeRowAction
  /** True while this file's diff is open in the preview pane. */
  selected?: boolean
  /** Tree-view indentation level, matching the folder rows above it. */
  depth?: number
  /** Tree-view leaves already sit below their folder, so hide the parent path. */
  nameOnly?: boolean
}

export interface FileChangeRowAction {
  label: 'Stage File' | 'Unstage File'
  tone: 'stage' | 'unstage'
  disabled?: boolean
  onClick: () => void
}

export function FileChangeRow({
  change,
  onSelect,
  action,
  selected = false,
  depth,
  nameOnly = false
}: FileChangeRowProps): React.JSX.Element {
  const { directory, fileName } = splitPath(change.path)
  const selectable = Boolean(onSelect)
  const style = depth === undefined ? undefined : { paddingLeft: `${12 + depth * 14}px` }

  const content = (
    <>
      <span className="file-change__status">{statusIcon(change.status)}</span>
      <span className="file-change__path">
        <span className="sr-only">{STATUS_LABELS[change.status]}: </span>
        {!nameOnly && directory && <span className="file-change__directory">{directory}/</span>}
        <span className="file-change__name">{fileName}</span>
      </span>
    </>
  )

  return (
    <li
      className={`file-change${selectable ? ' file-change--selectable' : ''}${selected ? ' file-change--selected' : ''}`}
      data-status={change.status}
      title={changeDescription(change)}
      style={style}
    >
      {selectable ? (
        <button
          type="button"
          className="file-change__main"
          aria-current={selected ? 'true' : undefined}
          onClick={() => onSelect?.(change)}
        >
          {content}
        </button>
      ) : (
        <span className="file-change__main">{content}</span>
      )}

      {action && (
        <button
          type="button"
          className={`file-change__action file-change__action--${action.tone}`}
          aria-label={`${action.label}: ${change.path}`}
          disabled={action.disabled}
          onClick={(event) => {
            event.stopPropagation()
            action.onClick()
          }}
        >
          {action.label}
        </button>
      )}
    </li>
  )
}
