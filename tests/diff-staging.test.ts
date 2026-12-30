import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { parseUnifiedDiff } from '../src/main/diff.ts'
import { applyStagingAction, loadFilePreview } from '../src/main/git.ts'
import type {
  FileDiffHunk,
  FileDiffLine,
  FileDiffPreview,
  FilePreviewTarget
} from '../src/shared/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'partial-stage@example.com')
  git(dir, 'config', 'user.name', 'Partial Stage Test')
  return dir
}

function commitAll(cwd: string, message: string): void {
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-qm', message)
}

function target(side: 'staged' | 'unstaged', path = 'file.txt'): FilePreviewTarget {
  return {
    source: { kind: 'working', side },
    path,
    oldPath: null,
    status: 'modified'
  }
}

async function loadPreview(dir: string, side: 'staged' | 'unstaged'): Promise<FileDiffPreview> {
  const result = await loadFilePreview(dir, target(side))
  assert.equal(result.status, 'ok')
  if (result.status !== 'ok') throw new Error('Expected an available preview')
  return result.preview
}

function hunkWithLine(
  hunks: FileDiffHunk[],
  kind: 'added' | 'removed',
  text: string
): { hunk: FileDiffHunk; line: FileDiffLine } {
  const hunk = hunks.find((candidate) =>
    candidate.lines.some((line) => line.kind === kind && line.text === text)
  )
  assert.ok(hunk, `Expected a hunk containing ${kind} line ${text}`)
  const line = hunk.lines.find((candidate) => candidate.kind === kind && candidate.text === text)
  assert.ok(line, `Expected the ${kind} line ${text}`)
  return { hunk, line }
}

function numberedLines(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `line ${index + 1}`)
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('parses hunks with counts, headers, stable line IDs, and a fingerprint', () => {
  const diff = [
    'diff --git a/file.txt b/file.txt',
    'index 1111111..2222222 100644',
    '--- a/file.txt',
    '+++ b/file.txt',
    '@@ -1,3 +1,4 @@',
    ' one',
    '-two',
    '+TWO',
    '+added',
    ' three'
  ].join('\n')
  const parsed = parseUnifiedDiff(diff)

  assert.ok(parsed.fingerprint.length === 64)
  assert.deepEqual(parsed.headerLines, [
    'diff --git a/file.txt b/file.txt',
    'index 1111111..2222222 100644',
    '--- a/file.txt',
    '+++ b/file.txt'
  ])
  assert.equal(parsed.hunks.length, 1)
  assert.equal(parsed.hunks[0].oldStart, 1)
  assert.equal(parsed.hunks[0].oldLines, 3)
  assert.equal(parsed.hunks[0].newStart, 1)
  assert.equal(parsed.hunks[0].newLines, 4)
  assert.deepEqual(
    parsed.hunks[0].lines.map((line) => [line.kind, line.oldLine, line.newLine, line.text]),
    [
      ['context', 1, 1, 'one'],
      ['removed', 2, null, 'two'],
      ['added', null, 2, 'TWO'],
      ['added', null, 3, 'added'],
      ['context', 3, 4, 'three']
    ]
  )
  assert.ok(new Set(parsed.hunks[0].lines.map((line) => line.id)).size === 5)
})

test('stages only one added line from a replacement hunk', async () => {
  const dir = newRepo('kraken-partial-added-line-')
  writeFileSync(join(dir, 'file.txt'), 'one\ntwo\nthree\nfour\nfive\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'one\nTWO\nthree\nfour\nFIVE\n')

  const preview = await loadPreview(dir, 'unstaged')
  const { hunk, line } = hunkWithLine(preview.hunks, 'added', 'TWO')
  const after = await applyStagingAction(dir, {
    kind: 'stage-line',
    target: target('unstaged'),
    hunkId: hunk.id,
    lineId: line.id,
    fingerprint: preview.fingerprint
  })

  assert.equal(git(dir, 'show', ':file.txt').replace(/\n$/, ''), 'one\ntwo\nTWO\nthree\nfour\nfive')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), 'one\nTWO\nthree\nfour\nFIVE\n')
  assert.ok(after.workingTree.staged.some((change) => change.path === 'file.txt'))
  assert.ok(after.workingTree.unstaged.some((change) => change.path === 'file.txt'))
})

test('stages only one removed line from a replacement hunk', async () => {
  const dir = newRepo('kraken-partial-removed-line-')
  writeFileSync(join(dir, 'file.txt'), 'one\ntwo\nthree\nfour\nfive\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'one\nTWO\nthree\nfour\nFIVE\n')

  const preview = await loadPreview(dir, 'unstaged')
  const { hunk, line } = hunkWithLine(preview.hunks, 'removed', 'two')
  await applyStagingAction(dir, {
    kind: 'stage-line',
    target: target('unstaged'),
    hunkId: hunk.id,
    lineId: line.id,
    fingerprint: preview.fingerprint
  })

  assert.equal(git(dir, 'show', ':file.txt').replace(/\n$/, ''), 'one\nthree\nfour\nfive')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), 'one\nTWO\nthree\nfour\nFIVE\n')
})

test('stages one hunk and leaves another hunk unstaged', async () => {
  const dir = newRepo('kraken-partial-hunk-')
  const baseLines = numberedLines(20)
  writeFileSync(join(dir, 'file.txt'), `${baseLines.join('\n')}\n`)
  commitAll(dir, 'base')

  const changed = [...baseLines]
  changed[1] = 'LINE TWO'
  changed[17] = 'LINE EIGHTEEN'
  writeFileSync(join(dir, 'file.txt'), `${changed.join('\n')}\n`)

  const firstPreview = await loadPreview(dir, 'unstaged')
  assert.equal(firstPreview.hunks.length, 2)
  const firstHunk = firstPreview.hunks[0]
  const after = await applyStagingAction(dir, {
    kind: 'stage-hunk',
    target: target('unstaged'),
    hunkId: firstHunk.id,
    fingerprint: firstPreview.fingerprint
  })

  const stagedLines = git(dir, 'show', ':file.txt').replace(/\n$/, '').split('\n')
  assert.equal(stagedLines[1], 'LINE TWO')
  assert.equal(stagedLines[17], 'line 18')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), `${changed.join('\n')}\n`)
  assert.ok(after.workingTree.staged.some((change) => change.path === 'file.txt'))

  const remainingPreview = await loadPreview(dir, 'unstaged')
  assert.equal(remainingPreview.hunks.length, 1)
  await applyStagingAction(dir, {
    kind: 'stage-hunk',
    target: target('unstaged'),
    hunkId: remainingPreview.hunks[0].id,
    fingerprint: remainingPreview.fingerprint
  })
  assert.equal(git(dir, 'show', ':file.txt'), `${changed.join('\n')}\n`)
})

test('unstage one line while other staged changes remain', async () => {
  const dir = newRepo('kraken-partial-unstage-line-')
  const baseLines = numberedLines(20)
  writeFileSync(join(dir, 'file.txt'), `${baseLines.join('\n')}\n`)
  commitAll(dir, 'base')

  const changed = [...baseLines]
  changed[1] = 'LINE TWO'
  changed.splice(4, 0, 'inserted')
  changed[18] = 'LINE EIGHTEEN'
  writeFileSync(join(dir, 'file.txt'), `${changed.join('\n')}\n`)
  git(dir, 'add', 'file.txt')

  const preview = await loadPreview(dir, 'staged')
  const { hunk, line } = hunkWithLine(preview.hunks, 'added', 'inserted')
  await applyStagingAction(dir, {
    kind: 'unstage-line',
    target: target('staged'),
    hunkId: hunk.id,
    lineId: line.id,
    fingerprint: preview.fingerprint
  })

  const indexLines = git(dir, 'show', ':file.txt').replace(/\n$/, '').split('\n')
  assert.equal(indexLines[1], 'LINE TWO')
  assert.equal(indexLines.includes('inserted'), false)
  assert.equal(indexLines[17], 'LINE EIGHTEEN')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), `${changed.join('\n')}\n`)
  assert.match(git(dir, 'status', '--short'), /MM file\.txt/)
})

test('unstage one hunk and leave the other hunk staged', async () => {
  const dir = newRepo('kraken-partial-unstage-hunk-')
  const baseLines = numberedLines(20)
  writeFileSync(join(dir, 'file.txt'), `${baseLines.join('\n')}\n`)
  commitAll(dir, 'base')

  const changed = [...baseLines]
  changed[1] = 'LINE TWO'
  changed[17] = 'LINE EIGHTEEN'
  writeFileSync(join(dir, 'file.txt'), `${changed.join('\n')}\n`)
  git(dir, 'add', 'file.txt')

  const preview = await loadPreview(dir, 'staged')
  assert.equal(preview.hunks.length, 2)
  await applyStagingAction(dir, {
    kind: 'unstage-hunk',
    target: target('staged'),
    hunkId: preview.hunks[0].id,
    fingerprint: preview.fingerprint
  })

  const indexLines = git(dir, 'show', ':file.txt').replace(/\n$/, '').split('\n')
  assert.equal(indexLines[1], 'line 2')
  assert.equal(indexLines[17], 'LINE EIGHTEEN')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), `${changed.join('\n')}\n`)
})

test('rejects a stale fingerprint, a context-line selection, and a commit preview', async () => {
  const dir = newRepo('kraken-partial-reject-')
  writeFileSync(join(dir, 'file.txt'), 'one\ntwo\nthree\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'one\nTWO\nthree\n')

  const preview = await loadPreview(dir, 'unstaged')
  const hunk = preview.hunks[0]
  const added = hunk.lines.find((line) => line.kind === 'added')
  const context = hunk.lines.find((line) => line.kind === 'context')
  assert.ok(added && context)

  writeFileSync(join(dir, 'file.txt'), 'one\nTWO AGAIN\nthree\n')
  await assert.rejects(
    applyStagingAction(dir, {
      kind: 'stage-line',
      target: target('unstaged'),
      hunkId: hunk.id,
      lineId: added.id,
      fingerprint: preview.fingerprint
    }),
    /diff changed/i
  )
  assert.equal(git(dir, 'diff', '--cached', '--name-only'), '')

  const freshPreview = await loadPreview(dir, 'unstaged')
  const freshAdded = freshPreview.hunks[0].lines.find((line) => line.kind === 'added')
  const freshContext = freshPreview.hunks[0].lines.find((line) => line.kind === 'context')
  assert.ok(freshAdded && freshContext)
  await assert.rejects(
    applyStagingAction(dir, {
      kind: 'stage-line',
      target: target('unstaged'),
      hunkId: freshPreview.hunks[0].id,
      lineId: freshContext.id,
      fingerprint: freshPreview.fingerprint
    }),
    /not a changed line/i
  )
  assert.equal(git(dir, 'diff', '--cached', '--name-only'), '')

  commitAll(dir, 'next')
  const hash = git(dir, 'rev-parse', 'HEAD').trim()
  const commitPreview = await loadFilePreview(dir, {
    source: { kind: 'commit', hash },
    path: 'file.txt',
    oldPath: null,
    status: 'modified'
  })
  assert.equal(commitPreview.status, 'ok')
  if (commitPreview.status !== 'ok') return
  const commitHunk = commitPreview.preview.hunks[0]
  await assert.rejects(
    applyStagingAction(dir, {
      kind: 'stage-hunk',
      target: {
        source: { kind: 'commit', hash },
        path: 'file.txt',
        oldPath: null,
        status: 'modified'
      },
      hunkId: commitHunk.id,
      fingerprint: commitPreview.preview.fingerprint
    }),
    /working-tree/i
  )
})

test('stages a whole hunk without losing a no-newline marker', async () => {
  const dir = newRepo('kraken-partial-no-newline-')
  writeFileSync(join(dir, 'file.txt'), 'one\ntwo')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'one\nTWO')

  const preview = await loadPreview(dir, 'unstaged')
  assert.ok(preview.hunks.some((hunk) => hunk.lines.some((line) => line.kind === 'no-newline')))
  const { hunk, line } = hunkWithLine(preview.hunks, 'added', 'TWO')
  await assert.rejects(
    applyStagingAction(dir, {
      kind: 'stage-line',
      target: target('unstaged'),
      hunkId: hunk.id,
      lineId: line.id,
      fingerprint: preview.fingerprint
    }),
    /trailing newline/i
  )
  assert.equal(git(dir, 'diff', '--cached', '--name-only'), '')

  await applyStagingAction(dir, {
    kind: 'stage-hunk',
    target: target('unstaged'),
    hunkId: hunk.id,
    fingerprint: preview.fingerprint
  })

  assert.equal(git(dir, 'show', ':file.txt'), 'one\nTWO')
  assert.equal(readFileSync(join(dir, 'file.txt'), 'utf8'), 'one\nTWO')
})
