import { createElement } from 'react'
import {
  ArrowRightLeft,
  Copy,
  FileWarning,
  Minus,
  PencilLine,
  Plus,
  TriangleAlert
} from 'lucide-react'
import type { GitFileChange, GitFileStatus } from '../../../shared/git'

export const STATUS_LABELS: Record<GitFileStatus, string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
  renamed: 'Renamed',
  copied: 'Copied',
  typechange: 'Type changed',
  untracked: 'Untracked',
  conflicted: 'Conflicted'
}

export function changeDescription(change: GitFileChange): string {
  const origin = change.oldPath ? ` (from ${change.oldPath})` : ''
  return `${STATUS_LABELS[change.status]}: ${change.path}${origin}`
}

export function statusIcon(status: GitFileStatus): React.JSX.Element {
  switch (status) {
    case 'added':
    case 'untracked':
      return createElement(Plus, { size: 13, strokeWidth: 2.4, 'aria-hidden': true })
    case 'deleted':
      return createElement(Minus, { size: 13, strokeWidth: 2.4, 'aria-hidden': true })
    case 'renamed':
      return createElement(ArrowRightLeft, { size: 12, strokeWidth: 2.2, 'aria-hidden': true })
    case 'copied':
      return createElement(Copy, { size: 12, strokeWidth: 2.2, 'aria-hidden': true })
    case 'typechange':
      return createElement(FileWarning, { size: 12, strokeWidth: 2.2, 'aria-hidden': true })
    case 'conflicted':
      return createElement(TriangleAlert, { size: 12, strokeWidth: 2.2, 'aria-hidden': true })
    case 'modified':
    default:
      return createElement(PencilLine, { size: 12, strokeWidth: 2.2, 'aria-hidden': true })
  }
}
