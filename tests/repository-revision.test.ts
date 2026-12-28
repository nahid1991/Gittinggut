import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { loadRepository, loadRepositoryRevision, RepositoryError } from '../src/main/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'revision-test@example.com')
  git(dir, 'config', 'user.name', 'Revision Test')
  return dir
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('the live revision stays stable while the snapshot is unchanged', async () => {
  const dir = newRepo('kraken-revision-stable-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  git(dir, 'add', 'readme.md')
  git(dir, 'commit', '-qm', 'initial')

  const snapshot = await loadRepository(dir)
  assert.equal(snapshot.revision, await loadRepositoryRevision(dir))
  assert.equal(await loadRepositoryRevision(dir), snapshot.revision)
})

test('the live revision changes for working-tree and commit changes', async () => {
  const dir = newRepo('kraken-revision-changes-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  git(dir, 'add', 'readme.md')
  git(dir, 'commit', '-qm', 'initial')

  const initial = await loadRepositoryRevision(dir)

  writeFileSync(join(dir, 'readme.md'), 'one changed\n')
  const dirty = await loadRepositoryRevision(dir)
  assert.notEqual(dirty, initial)
  assert.equal((await loadRepository(dir)).revision, dirty)

  git(dir, 'add', 'readme.md')
  const staged = await loadRepositoryRevision(dir)
  assert.notEqual(staged, dirty)

  git(dir, 'commit', '-qm', 'update readme')
  const committed = await loadRepositoryRevision(dir)
  assert.notEqual(committed, staged)
})

test('the live revision changes when a ref is added', async () => {
  const dir = newRepo('kraken-revision-refs-')
  writeFileSync(join(dir, 'readme.md'), 'one\n')
  git(dir, 'add', 'readme.md')
  git(dir, 'commit', '-qm', 'initial')

  const before = await loadRepositoryRevision(dir)
  git(dir, 'branch', 'feature')
  const after = await loadRepositoryRevision(dir)

  assert.notEqual(after, before)
})

test('the live revision rejects a folder outside a Git working tree', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kraken-revision-not-a-repo-'))
  tempRoots.push(dir)

  await assert.rejects(loadRepositoryRevision(dir), RepositoryError)
})
