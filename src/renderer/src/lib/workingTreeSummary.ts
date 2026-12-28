import type { GitFileChange, GitFileStatus, GitWorkingTree } from '../../../shared/git'

export interface WorkingTreeSummary {
  /** Unique paths with a staged or unstaged change. */
  total: number
  staged: number
  unstaged: number
  added: number
  modified: number
  deleted: number
  conflicted: number
}

const ADDED: ReadonlySet<GitFileStatus> = new Set(['added', 'untracked'])
const MODIFIED: ReadonlySet<GitFileStatus> = new Set([
  'modified',
  'renamed',
  'copied',
  'typechange'
])

export function hasWorkingTreeChanges(workingTree: GitWorkingTree | undefined): boolean {
  return Boolean(workingTree && (workingTree.staged.length > 0 || workingTree.unstaged.length > 0))
}

/**
 * Count a working tree once per path. When a path appears on both sides of
 * the index, the unstaged entry is used for its status bucket.
 */
export function summarizeWorkingTree(workingTree: GitWorkingTree | undefined): WorkingTreeSummary {
  if (!workingTree) {
    return { total: 0, staged: 0, unstaged: 0, added: 0, modified: 0, deleted: 0, conflicted: 0 }
  }

  const byPath = new Map<string, GitFileChange>()
  for (const change of workingTree.staged) byPath.set(change.path, change)
  for (const change of workingTree.unstaged) byPath.set(change.path, change)

  let added = 0
  let modified = 0
  let deleted = 0
  let conflicted = 0

  for (const change of byPath.values()) {
    if (ADDED.has(change.status)) added += 1
    else if (change.status === 'deleted') deleted += 1
    else if (change.status === 'conflicted') conflicted += 1
    else if (MODIFIED.has(change.status)) modified += 1
  }

  return {
    total: byPath.size,
    staged: workingTree.staged.length,
    unstaged: workingTree.unstaged.length,
    added,
    modified,
    deleted,
    conflicted
  }
}
