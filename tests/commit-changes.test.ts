import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { commitStagedChanges, loadRepository, RepositoryError } from '../src/main/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'commit-test@example.com')
  git(dir, 'config', 'user.name', 'Commit Test')
  return dir
}

function stageAll(cwd: string): void {
  git(cwd, 'add', '-A')
}

function commitAll(cwd: string, message: string): void {
  stageAll(cwd)
  git(cwd, 'commit', '-qm', message)
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('commits staged changes with a summary and multiline description', async () => {
  const dir = newRepo('kraken-commit-message-')
  writeFileSync(join(dir, 'a.txt'), 'old a\n')
  writeFileSync(join(dir, 'c.txt'), 'old c\n')
  commitAll(dir, 'base')

  writeFileSync(join(dir, 'a.txt'), 'new a\n')
  writeFileSync(join(dir, 'c.txt'), 'staged c\n')
  writeFileSync(join(dir, 'new.txt'), 'new file\n')
  stageAll(dir)
  writeFileSync(join(dir, 'c.txt'), 'unstaged c\n')

  const snapshot = await commitStagedChanges(dir, {
    summary: 'Add feature',
    description: 'First line of details.\n\n# Keep this heading'
  })

  assert.equal(snapshot.head.commit, git(dir, 'rev-parse', 'HEAD').trim())
  assert.equal(git(dir, 'log', '-1', '--format=%s'), 'Add feature\n')
  assert.equal(
    git(dir, 'log', '-1', '--format=%B').trimEnd(),
    'Add feature\n\nFirst line of details.\n\n# Keep this heading'
  )
  assert.equal(git(dir, 'show', 'HEAD:a.txt'), 'new a\n')
  assert.equal(git(dir, 'show', 'HEAD:new.txt'), 'new file\n')
  assert.equal(readFileSync(join(dir, 'c.txt'), 'utf8'), 'unstaged c\n')
  assert.deepEqual(snapshot.workingTree.staged, [])
  assert.equal(git(dir, 'status', '--short'), ' M c.txt\n')
})

test('summary-only messages do not add an empty description paragraph', async () => {
  const dir = newRepo('kraken-commit-summary-only-')
  writeFileSync(join(dir, 'file.txt'), 'one\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'two\n')
  stageAll(dir)

  await commitStagedChanges(dir, { summary: '  Update file  ', description: '  ' })

  assert.equal(git(dir, 'log', '-1', '--format=%s'), 'Update file\n')
  assert.equal(git(dir, 'log', '-1', '--format=%b'), '\n')
})

test('rejects an empty summary without moving HEAD or changing the index', async () => {
  const dir = newRepo('kraken-commit-empty-summary-')
  writeFileSync(join(dir, 'file.txt'), 'one\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'two\n')
  stageAll(dir)
  const head = git(dir, 'rev-parse', 'HEAD').trim()

  await assert.rejects(
    commitStagedChanges(dir, { summary: '   ', description: 'ignored' }),
    /commit summary/i
  )
  assert.equal(git(dir, 'rev-parse', 'HEAD').trim(), head)
  assert.equal(git(dir, 'status', '--short'), 'M  file.txt\n')
})

test('rejects a multiline summary and a repository with nothing staged', async () => {
  const dir = newRepo('kraken-commit-validation-')
  writeFileSync(join(dir, 'file.txt'), 'one\n')
  commitAll(dir, 'base')
  writeFileSync(join(dir, 'file.txt'), 'two\n')
  stageAll(dir)

  await assert.rejects(
    commitStagedChanges(dir, { summary: 'first line\nsecond line', description: '' }),
    /single line/i
  )
  assert.equal(git(dir, 'status', '--short'), 'M  file.txt\n')

  git(dir, 'reset', '-q')
  await assert.rejects(
    commitStagedChanges(dir, { summary: 'No staged files', description: '' }),
    RepositoryError
  )
  assert.match(git(dir, 'status', '--short'), /file\.txt/)
})

test('commits the first change in an unborn repository', async () => {
  const dir = newRepo('kraken-commit-unborn-')
  writeFileSync(join(dir, 'first.txt'), 'first file\n')
  stageAll(dir)

  const snapshot = await commitStagedChanges(dir, {
    summary: 'Initial commit',
    description: 'Created from a staging-only repository.'
  })

  assert.equal(snapshot.commits.length, 1)
  assert.equal(snapshot.commits[0].subject, 'Initial commit')
  assert.equal(snapshot.head.branch, 'main')
  assert.equal(snapshot.head.commit, git(dir, 'rev-parse', 'HEAD').trim())
  assert.deepEqual((await loadRepository(dir)).workingTree.staged, [])
})
