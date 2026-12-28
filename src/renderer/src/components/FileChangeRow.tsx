import type { GitFileChange } from '../../../shared/git'
import { STATUS_LABELS, changeDescription, statusIcon } from '../lib/fileChangeView'

function splitPath(path: string): { directory: string; fileName: string } {
  const separator = path.lastIndexOf('/')
  if (separator === -1) return { directory: '', fileName: path }
  return { directory: path.slice(0, separator), fileName: path.slice(separator + 1) }
}

export function FileChangeRow({ change }: { change: GitFileChange }): React.JSX.Element {
  const { directory, fileName } = splitPath(change.path)

  return (
    <li className="file-change" data-status={change.status} title={changeDescription(change)}>
      <span className="file-change__status">{statusIcon(change.status)}</span>
      <span className="file-change__path">
        <span className="sr-only">{STATUS_LABELS[change.status]}: </span>
        {directory && <span className="file-change__directory">{directory}/</span>}
        <span className="file-change__name">{fileName}</span>
      </span>
    </li>
  )
}
