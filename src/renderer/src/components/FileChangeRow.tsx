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
}

export function FileChangeRow({ change, onSelect }: FileChangeRowProps): React.JSX.Element {
  const { directory, fileName } = splitPath(change.path)
  const selectable = Boolean(onSelect)

  const onKeyDown = (event: React.KeyboardEvent<HTMLLIElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect?.(change)
  }

  return (
    <li
      className={`file-change${selectable ? ' file-change--selectable' : ''}`}
      data-status={change.status}
      title={changeDescription(change)}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      onClick={selectable ? () => onSelect?.(change) : undefined}
      onKeyDown={selectable ? onKeyDown : undefined}
    >
      <span className="file-change__status">{statusIcon(change.status)}</span>
      <span className="file-change__path">
        <span className="sr-only">{STATUS_LABELS[change.status]}: </span>
        {directory && <span className="file-change__directory">{directory}/</span>}
        <span className="file-change__name">{fileName}</span>
      </span>
    </li>
  )
}
