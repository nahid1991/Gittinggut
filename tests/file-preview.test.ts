import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import {
  buildNewFilePreview,
  isBinaryBlob,
  isFormatOnlyChange,
  loadFilePreview,
  parseUnifiedDiff,
  RepositoryError
} from '../src/main/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'preview-test@example.com')
  git(dir, 'config', 'user.name', 'Preview Test')
  return dir
}

function commitAll(cwd: string, message: string): string {
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-qm', message)
  return git(cwd, 'rev-parse', 'HEAD').trim()
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('parses unified diff lines with old/new line numbers and counts', () => {
  const parsed = parseUnifiedDiff(
    [
      'diff --git a/a.txt b/a.txt',
      '--- a/a.txt',
      '+++ b/a.txt',
      '@@ -1,3 +1,4 @@',
      ' one',
      '-two',
      '+TWO',
      '+three',
      ' four'
    ].join('\n')
  )

  assert.equal(parsed.additions, 2)
  assert.equal(parsed.deletions, 1)
  assert.deepEqual(
    parsed.lines.filter((line) => line.kind !== 'meta'),
    [
      { kind: 'hunk', text: '@@ -1,3 +1,4 @@', oldLine: null, newLine: null },
      { kind: 'context', text: 'one', oldLine: 1, newLine: 1 },
      { kind: 'removed', text: 'two', oldLine: 2, newLine: null },
      { kind: 'added', text: 'TWO', oldLine: null, newLine: 2 },
      { kind: 'added', text: 'three', oldLine: null, newLine: 3 },
      { kind: 'context', text: 'four', oldLine: 3, newLine: 4 }
    ]
  )
})

test('classifies BOM and line-ending-only changes as format-only', () => {
  assert.equal(isFormatOnlyChange(Buffer.from('\uFEFFa\r\nb\r\n'), Buffer.from('a\nb\n')), true)
  assert.equal(isFormatOnlyChange(Buffer.from('a\r\n'), Buffer.from('a\n')), true)
  assert.equal(isFormatOnlyChange(Buffer.from('a\n'), Buffer.from('b\n')), false)
  assert.equal(isFormatOnlyChange(Buffer.from('a\n'), Buffer.from('a\n')), false)
  assert.equal(isBinaryBlob(Buffer.from([0x61, 0x00, 0x62])), true)
  assert.equal(isBinaryBlob(Buffer.from('plain text')), false)

  const added = buildNewFilePreview('first\nsecond\n')
  assert.equal(added.additions, 2)
  assert.deepEqual(
    added.lines.filter((line) => line.kind === 'added').map((line) => line.newLine),
    [1, 2]
  )
})

test('loads commit previews relative to the first parent and handles root commits and renames', async () => {
  const dir = newRepo('kraken-file-preview-commit-')
  writeFileSync(join(dir, 'a.txt'), 'one\ntwo\n')
  writeFileSync(join(dir, 'bom.txt'), 'same\n')
  writeFileSync(join(dir, 'bin.dat'), Buffer.from([0, 1, 2, 3]))
  const root = commitAll(dir, 'base')

  writeFileSync(join(dir, 'a.txt'), 'one\nTWO\nthree\n')
  const changed = commitAll(dir, 'change')
  const changedPreview = await loadFilePreview(dir, {
    source: { kind: 'commit', hash: changed },
    path: 'a.txt',
    oldPath: null,
    status: 'modified'
  })
  assert.equal(changedPreview.status, 'ok')
  if (changedPreview.status === 'ok') {
    assert.equal(changedPreview.preview.additions, 2)
    assert.equal(changedPreview.preview.deletions, 1)
    assert.ok(changedPreview.preview.lines.some((line) => line.text === 'TWO'))
  }

  const rootPreview = await loadFilePreview(dir, {
    source: { kind: 'commit', hash: root },
    path: 'a.txt',
    oldPath: null,
    status: 'added'
  })
  assert.equal(rootPreview.status, 'ok')
  if (rootPreview.status === 'ok') assert.equal(rootPreview.preview.additions, 2)

  writeFileSync(join(dir, 'bom.txt'), '\uFEFFsame\n')
  writeFileSync(join(dir, 'bin.dat'), Buffer.from([0, 9, 2, 3]))
  const formatCommit = commitAll(dir, 'format and binary')
  assert.deepEqual(
    await loadFilePreview(dir, {
      source: { kind: 'commit', hash: formatCommit },
      path: 'bom.txt',
      oldPath: null,
      status: 'modified'
    }),
    { status: 'unavailable', reason: 'format-only' }
  )
  assert.deepEqual(
    await loadFilePreview(dir, {
      source: { kind: 'commit', hash: formatCommit },
      path: 'bin.dat',
      oldPath: null,
      status: 'modified'
    }),
    { status: 'unavailable', reason: 'binary' }
  )

  renameSync(join(dir, 'a.txt'), join(dir, 'renamed.txt'))
  const renamed = commitAll(dir, 'rename')
  const renamePreview = await loadFilePreview(dir, {
    source: { kind: 'commit', hash: renamed },
    path: 'renamed.txt',
    oldPath: 'a.txt',
    status: 'renamed'
  })
  assert.equal(renamePreview.status, 'ok')
  if (renamePreview.status === 'ok') {
    assert.ok(renamePreview.preview.lines.some((line) => line.text.includes('rename to')))
  }
})

test('loads staged, unstaged and untracked previews and rejects unsafe paths', async () => {
  const dir = newRepo('kraken-file-preview-worktree-')
  writeFileSync(join(dir, 'a.txt'), 'one\ntwo\n')
  commitAll(dir, 'base')

  writeFileSync(join(dir, 'a.txt'), 'one\nTWO\nthree\nfour\n')
  const unstaged = await loadFilePreview(dir, {
    source: { kind: 'working', side: 'unstaged' },
    path: 'a.txt',
    oldPath: null,
    status: 'modified'
  })
  assert.equal(unstaged.status, 'ok')
  if (unstaged.status === 'ok') assert.equal(unstaged.preview.deletions, 1)

  git(dir, 'add', 'a.txt')
  const staged = await loadFilePreview(dir, {
    source: { kind: 'working', side: 'staged' },
    path: 'a.txt',
    oldPath: null,
    status: 'modified'
  })
  assert.equal(staged.status, 'ok')

  writeFileSync(join(dir, 'fresh.txt'), 'a\nb\n')
  const untracked = await loadFilePreview(dir, {
    source: { kind: 'working', side: 'unstaged' },
    path: 'fresh.txt',
    oldPath: null,
    status: 'untracked'
  })
  assert.equal(untracked.status, 'ok')
  if (untracked.status === 'ok') assert.equal(untracked.preview.additions, 2)

  writeFileSync(join(dir, 'fresh.bin'), Buffer.from([0, 1, 2]))
  assert.deepEqual(
    await loadFilePreview(dir, {
      source: { kind: 'working', side: 'unstaged' },
      path: 'fresh.bin',
      oldPath: null,
      status: 'untracked'
    }),
    { status: 'unavailable', reason: 'binary' }
  )

  await assert.rejects(
    () =>
      loadFilePreview(dir, {
        source: { kind: 'working', side: 'unstaged' },
        path: '../outside.txt',
        oldPath: null,
        status: 'modified'
      }),
    RepositoryError
  )
})
