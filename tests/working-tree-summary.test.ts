import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GitFileChange, GitFileStatus } from '../src/shared/git.ts'
import {
  hasWorkingTreeChanges,
  summarizeWorkingTree
} from '../src/renderer/src/lib/workingTreeSummary.ts'

function change(path: string, status: GitFileStatus): GitFileChange {
  return { path, oldPath: null, status }
}

test('summarizes a working tree once per path and buckets statuses', () => {
  const summary = summarizeWorkingTree({
    staged: [change('src/a.ts', 'added'), change('shared.ts', 'modified')],
    unstaged: [
      change('shared.ts', 'modified'),
      change('docs/x.md', 'untracked'),
      change('gone.ts', 'deleted'),
      change('conflict.ts', 'conflicted'),
      change('old-name.ts', 'renamed')
    ]
  })

  assert.deepEqual(summary, {
    total: 6,
    staged: 2,
    unstaged: 5,
    added: 2,
    modified: 2,
    deleted: 1,
    conflicted: 1
  })
  assert.equal(hasWorkingTreeChanges({ staged: [], unstaged: [change('x', 'untracked')] }), true)
})

test('reports clean and missing working trees as empty', () => {
  assert.equal(hasWorkingTreeChanges({ staged: [], unstaged: [] }), false)
  assert.equal(hasWorkingTreeChanges(undefined), false)
  assert.deepEqual(summarizeWorkingTree(undefined), {
    total: 0,
    staged: 0,
    unstaged: 0,
    added: 0,
    modified: 0,
    deleted: 0,
    conflicted: 0
  })
})
