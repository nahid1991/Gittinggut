import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { checkoutBranch, loadRepository, RepositoryError } from '../src/main/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

function newRepo(prefix: string): string {
  const dir = newTempDir(prefix)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'checkout-test@example.com')
  git(dir, 'config', 'user.name', 'Checkout Test')
  return dir
}

function commit(dir: string, path: string, contents: string, message: string): void {
  writeFileSync(join(dir, path), contents)
  git(dir, 'add', path)
  git(dir, 'commit', '-qm', message)
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('checks out a local branch and returns a fresh snapshot', async () => {
  const dir = newRepo('kraken-checkout-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'branch', 'feature')
  commit(dir, 'readme.md', 'main change\n', 'main change')

  const before = await loadRepository(dir)
  assert.equal(before.head.branch, 'main')

  const switched = await checkoutBranch(dir, 'refs/heads/feature')

  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.head.detached, false)
  assert.equal(switched.refs.find((ref) => ref.fullName === 'refs/heads/feature')?.isHead, true)
  assert.equal(switched.refs.find((ref) => ref.fullName === 'refs/heads/main')?.isHead, false)
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'one\n')
  assert.deepEqual(switched.workingTree, { staged: [], unstaged: [] })
})

test('checks out a remote branch by creating a local tracking branch', async () => {
  const remote = newTempDir('kraken-checkout-remote-')
  git(remote, 'init', '-q', '--bare')

  const dir = newRepo('kraken-checkout-clone-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'branch', 'feature')
  git(dir, 'push', '-q', 'origin', 'feature')
  git(dir, 'branch', '-D', 'feature')

  const before = await loadRepository(dir)
  assert.equal(
    before.refs.some((ref) => ref.fullName === 'refs/heads/feature'),
    false
  )
  assert.equal(
    before.refs.some((ref) => ref.fullName === 'refs/remotes/origin/feature'),
    true
  )

  const switched = await checkoutBranch(dir, 'refs/remotes/origin/feature')

  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.refs.find((ref) => ref.fullName === 'refs/heads/feature')?.isHead, true)
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'feature@{upstream}').trim(), 'origin/feature')
})

test('a remote branch that already has a local branch switches to the local one', async () => {
  const remote = newTempDir('kraken-checkout-remote2-')
  git(remote, 'init', '-q', '--bare')

  const dir = newRepo('kraken-checkout-clone2-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'branch', 'feature')
  git(dir, 'push', '-q', 'origin', 'feature')

  const switched = await checkoutBranch(dir, 'refs/remotes/origin/feature')

  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.refs.find((ref) => ref.fullName === 'refs/heads/feature')?.isHead, true)
})

test('refuses to switch when local changes would be overwritten, leaving HEAD alone', async () => {
  const dir = newRepo('kraken-checkout-dirty-')
  commit(dir, 'readme.md', 'base\n', 'initial')
  git(dir, 'branch', 'feature')
  git(dir, 'switch', '-q', 'feature')
  commit(dir, 'readme.md', 'feature\n', 'feature change')
  git(dir, 'switch', '-q', 'main')
  writeFileSync(join(dir, 'readme.md'), 'dirty\n')

  await assert.rejects(
    checkoutBranch(dir, 'refs/heads/feature'),
    (error: unknown) =>
      error instanceof RepositoryError &&
      /local changes to the following files would be overwritten/i.test(error.message)
  )

  assert.equal((await loadRepository(dir)).head.branch, 'main')
})

test('rejects refs that are not local or remote branches', async () => {
  const dir = newRepo('kraken-checkout-invalid-')
  commit(dir, 'readme.md', 'one\n', 'initial')

  await assert.rejects(
    checkoutBranch(dir, 'refs/tags/v1.0.0'),
    (error: unknown) =>
      error instanceof RepositoryError && /only local and remote branches/i.test(error.message)
  )
  await assert.rejects(
    checkoutBranch(dir, 'refs/heads/does-not-exist'),
    (error: unknown) => error instanceof RepositoryError
  )
})
