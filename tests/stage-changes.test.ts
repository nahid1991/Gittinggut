import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { applyStagingAction, loadRepository, RepositoryError } from '../src/main/git.ts'
import type { GitFileChange, GitWorkingTree, RepoSnapshot } from '../src/shared/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'stage-test@example.com')
  git(dir, 'config', 'user.name', 'Stage Test')
  git(dir, 'config', 'status.renames', 'true')
  return dir
}

function commitAll(cwd: string, message: string): void {
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-qm', message)
}

function findChange(
  snapshot: RepoSnapshot,
  side: keyof GitWorkingTree,
  path: string
): GitFileChange {
  const change = snapshot.workingTree[side].find((candidate) => candidate.path === path)
  assert.ok(change, `Expected ${path} in the ${side} list`)
  return change
}

function paths(changes: GitFileChange[]): string[] {
  return changes.map((change) => change.path).sort()
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('stages a modified file and moves it to the staged list', async () => {
  const dir = newRepo('kraken-stage-modified-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  commitAll(dir, 'initial')
  writeFileSync(join(dir, 'readme.md'), 'two\n')

  const before = await loadRepository(dir)
  const change = findChange(before, 'unstaged', 'readme.md')
  const after = await applyStagingAction(dir, { kind: 'stage', change })

  assert.deepEqual(after.workingTree.unstaged, [])
  assert.deepEqual(after.workingTree.staged, [
    { path: 'readme.md', oldPath: null, status: 'modified' }
  ])
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'two\n')
})

test('stages untracked and deleted files, including a non-ASCII name', async () => {
  const dir = newRepo('kraken-stage-new-and-deleted-')
  writeFileSync(join(dir, 'gone.txt'), 'remove me\n')
  commitAll(dir, 'initial')
  writeFileSync(join(dir, 'café note.txt'), 'new file\n')
  unlinkSync(join(dir, 'gone.txt'))

  const before = await loadRepository(dir)
  const untracked = findChange(before, 'unstaged', 'café note.txt')
  const deleted = findChange(before, 'unstaged', 'gone.txt')

  const afterNew = await applyStagingAction(dir, { kind: 'stage', change: untracked })
  const afterDeleted = await applyStagingAction(dir, { kind: 'stage', change: deleted })

  assert.deepEqual(afterNew.workingTree.staged, [
    { path: 'café note.txt', oldPath: null, status: 'added' }
  ])
  assert.deepEqual(afterDeleted.workingTree.unstaged, [])
  assert.deepEqual(afterDeleted.workingTree.staged, [
    { path: 'café note.txt', oldPath: null, status: 'added' },
    { path: 'gone.txt', oldPath: null, status: 'deleted' }
  ])
  assert.equal(readFileSync(join(dir, 'café note.txt'), 'utf8'), 'new file\n')
})

test('stages the working-tree side of a file that is already partially staged', async () => {
  const dir = newRepo('kraken-stage-mixed-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  commitAll(dir, 'initial')
  writeFileSync(join(dir, 'readme.md'), 'two\n')
  git(dir, 'add', 'readme.md')
  writeFileSync(join(dir, 'readme.md'), 'three\n')

  const before = await loadRepository(dir)
  assert.ok(before.workingTree.staged.some((change) => change.path === 'readme.md'))
  const unstaged = findChange(before, 'unstaged', 'readme.md')

  const after = await applyStagingAction(dir, { kind: 'stage', change: unstaged })

  assert.deepEqual(after.workingTree.unstaged, [])
  assert.deepEqual(after.workingTree.staged, [
    { path: 'readme.md', oldPath: null, status: 'modified' }
  ])
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'three\n')
})

test('unstage leaves the working-tree file and its content untouched', async () => {
  const dir = newRepo('kraken-unstage-modified-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  commitAll(dir, 'initial')
  writeFileSync(join(dir, 'readme.md'), 'changed\n')
  git(dir, 'add', 'readme.md')

  const before = await loadRepository(dir)
  const staged = findChange(before, 'staged', 'readme.md')
  const after = await applyStagingAction(dir, { kind: 'unstage', change: staged })

  assert.deepEqual(after.workingTree.staged, [])
  assert.deepEqual(after.workingTree.unstaged, [
    { path: 'readme.md', oldPath: null, status: 'modified' }
  ])
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'changed\n')
})

test('a newly added file can be staged and then unstaged without being deleted', async () => {
  const dir = newRepo('kraken-stage-new-')
  writeFileSync(join(dir, 'tracked.txt'), 'tracked\n')
  commitAll(dir, 'initial')
  writeFileSync(join(dir, 'new.txt'), 'new file\n')

  const before = await loadRepository(dir)
  const stage = findChange(before, 'unstaged', 'new.txt')
  const stagedSnapshot = await applyStagingAction(dir, { kind: 'stage', change: stage })
  const staged = findChange(stagedSnapshot, 'staged', 'new.txt')
  assert.equal(staged.status, 'added')

  const after = await applyStagingAction(dir, { kind: 'unstage', change: staged })

  assert.deepEqual(after.workingTree.staged, [])
  assert.deepEqual(after.workingTree.unstaged, [
    { path: 'new.txt', oldPath: null, status: 'untracked' }
  ])
  assert.equal(readFileSync(join(dir, 'new.txt'), 'utf8'), 'new file\n')
})

test('a rename is staged with its old path and fully unstaged with both paths', async () => {
  const dir = newRepo('kraken-stage-rename-')
  writeFileSync(join(dir, 'old.txt'), 'rename me\n')
  commitAll(dir, 'initial')
  renameSync(join(dir, 'old.txt'), join(dir, 'new.txt'))

  const before = await loadRepository(dir)
  assert.ok(before.workingTree.unstaged.some((change) => change.path === 'new.txt'))
  assert.ok(before.workingTree.unstaged.some((change) => change.path === 'old.txt'))
  const unstaged: GitFileChange = {
    path: 'new.txt',
    oldPath: 'old.txt',
    status: 'renamed'
  }

  const stagedSnapshot = await applyStagingAction(dir, { kind: 'stage', change: unstaged })
  const staged = findChange(stagedSnapshot, 'staged', 'new.txt')
  assert.equal(staged.status, 'renamed')
  assert.equal(staged.oldPath, 'old.txt')
  assert.deepEqual(stagedSnapshot.workingTree.unstaged, [])

  const after = await applyStagingAction(dir, { kind: 'unstage', change: staged })

  assert.deepEqual(after.workingTree.staged, [])
  assert.ok(after.workingTree.unstaged.some((change) => change.path === 'new.txt'))
  assert.ok(after.workingTree.unstaged.some((change) => change.path === 'old.txt'))
  assert.equal(readFileSync(join(dir, 'new.txt'), 'utf8'), 'rename me\n')
  assert.equal(existsSync(join(dir, 'old.txt')), false)
})

test('stage-all stages every change except ignored files; unstage-all keeps working data', async () => {
  const dir = newRepo('kraken-stage-all-')
  writeFileSync(join(dir, '.gitignore'), 'ignored.log\n')
  writeFileSync(join(dir, 'keep.txt'), 'one\n')
  writeFileSync(join(dir, 'remove.txt'), 'remove\n')
  commitAll(dir, 'initial')

  writeFileSync(join(dir, 'keep.txt'), 'two\n')
  writeFileSync(join(dir, 'new.txt'), 'new\n')
  unlinkSync(join(dir, 'remove.txt'))
  writeFileSync(join(dir, 'ignored.log'), 'ignored\n')

  const before = await loadRepository(dir)
  assert.deepEqual(paths(before.workingTree.unstaged), ['keep.txt', 'new.txt', 'remove.txt'])

  const stagedSnapshot = await applyStagingAction(dir, { kind: 'stage-all' })
  assert.deepEqual(stagedSnapshot.workingTree.unstaged, [])
  assert.deepEqual(paths(stagedSnapshot.workingTree.staged), ['keep.txt', 'new.txt', 'remove.txt'])
  assert.equal(
    stagedSnapshot.workingTree.staged.some((change) => change.path === 'ignored.log'),
    false
  )

  const after = await applyStagingAction(dir, { kind: 'unstage-all' })
  assert.deepEqual(after.workingTree.staged, [])
  assert.deepEqual(paths(after.workingTree.unstaged), ['keep.txt', 'new.txt', 'remove.txt'])
  assert.equal(readFileSync(join(dir, 'keep.txt'), 'utf8'), 'two\n')
  assert.equal(readFileSync(join(dir, 'new.txt'), 'utf8'), 'new\n')
  assert.equal(existsSync(join(dir, 'remove.txt')), false)
  assert.equal(readFileSync(join(dir, 'ignored.log'), 'utf8'), 'ignored\n')
})

test('unborn repositories can stage one file, stage all, and unstage all without losing files', async () => {
  const dir = newRepo('kraken-stage-unborn-')
  writeFileSync(join(dir, 'first.txt'), 'first\n')

  const before = await loadRepository(dir)
  assert.deepEqual(before.commits, [])
  const untracked = findChange(before, 'unstaged', 'first.txt')
  const staged = await applyStagingAction(dir, { kind: 'stage', change: untracked })
  assert.deepEqual(staged.workingTree.staged, [
    { path: 'first.txt', oldPath: null, status: 'added' }
  ])

  const unstaged = await applyStagingAction(dir, {
    kind: 'unstage',
    change: staged.workingTree.staged[0]
  })
  assert.deepEqual(unstaged.workingTree.staged, [])
  assert.equal(readFileSync(join(dir, 'first.txt'), 'utf8'), 'first\n')

  writeFileSync(join(dir, 'second.txt'), 'second\n')
  const allStaged = await applyStagingAction(dir, { kind: 'stage-all' })
  assert.deepEqual(paths(allStaged.workingTree.staged), ['first.txt', 'second.txt'])
  const allUnstaged = await applyStagingAction(dir, { kind: 'unstage-all' })
  assert.deepEqual(allUnstaged.workingTree.staged, [])
  assert.deepEqual(paths(allUnstaged.workingTree.unstaged), ['first.txt', 'second.txt'])
  assert.equal(readFileSync(join(dir, 'second.txt'), 'utf8'), 'second\n')
})

test('rejects a path that could escape the repository', async () => {
  const dir = newRepo('kraken-stage-unsafe-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  commitAll(dir, 'initial')

  const unsafe: GitFileChange = {
    path: '../outside.txt',
    oldPath: null,
    status: 'modified'
  }
  await assert.rejects(applyStagingAction(dir, { kind: 'stage', change: unsafe }), RepositoryError)
})
