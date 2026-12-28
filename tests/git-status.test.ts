import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseStatusOutput } from '../src/main/git.ts'
import type { GitFileChange } from '../src/shared/git.ts'

function change(
  path: string,
  status: GitFileChange['status'],
  oldPath: string | null = null
): GitFileChange {
  return { path, oldPath, status }
}

test('splits index and working-tree codes into staged and unstaged lists', () => {
  const status = parseStatusOutput(
    [
      'M  staged.ts',
      ' M unstaged.ts',
      'AM added-then-edited.ts',
      'MM both.ts',
      'D  staged-delete.ts',
      ' D worktree-delete.ts',
      ''
    ].join('\0')
  )

  assert.deepEqual(status.staged, [
    change('staged.ts', 'modified'),
    change('added-then-edited.ts', 'added'),
    change('both.ts', 'modified'),
    change('staged-delete.ts', 'deleted')
  ])
  assert.deepEqual(status.unstaged, [
    change('unstaged.ts', 'modified'),
    change('added-then-edited.ts', 'modified'),
    change('both.ts', 'modified'),
    change('worktree-delete.ts', 'deleted')
  ])
})

test('reads a rename or copy source from the following NUL token', () => {
  const status = parseStatusOutput(
    ['R  src/new.ts', 'src/old.ts', 'C  copy.ts', 'original.ts', ' M next.ts', ''].join('\0')
  )

  assert.deepEqual(status.staged, [
    change('src/new.ts', 'renamed', 'src/old.ts'),
    change('copy.ts', 'copied', 'original.ts')
  ])
  // The token after a rename must be consumed, not mistaken for another record.
  assert.deepEqual(status.unstaged, [change('next.ts', 'modified')])
})

test('handles an unstaged edit to a staged rename without carrying oldPath over', () => {
  const status = parseStatusOutput(['RM renamed.ts', 'original.ts', ''].join('\0'))

  assert.deepEqual(status.staged, [change('renamed.ts', 'renamed', 'original.ts')])
  assert.deepEqual(status.unstaged, [change('renamed.ts', 'modified')])
})

test('reports untracked paths raw and skips ignored entries', () => {
  const status = parseStatusOutput(
    [
      '?? docs/phase-1-technical-guide.pdf',
      '?? dir with spaces/file name.txt',
      '?? line\nbreak.txt',
      '?? docs/café.md',
      '!! node_modules/ignored.js',
      ''
    ].join('\0')
  )

  assert.deepEqual(status.staged, [])
  assert.deepEqual(status.unstaged, [
    change('docs/phase-1-technical-guide.pdf', 'untracked'),
    change('dir with spaces/file name.txt', 'untracked'),
    change('line\nbreak.txt', 'untracked'),
    change('docs/café.md', 'untracked')
  ])
})

test('maps every unmerged code to a conflict in the unstaged list only', () => {
  const codes = ['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']
  const output = codes.map((code, index) => `${code} conflicted-${index}.ts`).join('\0') + '\0'
  const status = parseStatusOutput(output)

  assert.deepEqual(status.staged, [])
  assert.deepEqual(
    status.unstaged,
    codes.map((_, index) => change(`conflicted-${index}.ts`, 'conflicted'))
  )
})

test('handles a type change and an empty or malformed output', () => {
  assert.deepEqual(parseStatusOutput(' T link.txt\0'), {
    staged: [],
    unstaged: [change('link.txt', 'typechange')]
  })
  assert.deepEqual(parseStatusOutput(''), { staged: [], unstaged: [] })
  assert.deepEqual(parseStatusOutput('\0\0bad\0'), { staged: [], unstaged: [] })
})
