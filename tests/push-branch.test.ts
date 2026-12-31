import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { loadRepository, pullBranch, pushBranch, RepositoryError } from '../src/main/git.ts'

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
  git(dir, 'config', 'user.email', 'push-test@example.com')
  git(dir, 'config', 'user.name', 'Push Test')
  return dir
}

function newBareRemote(prefix: string): string {
  const dir = newTempDir(prefix)
  git(dir, 'init', '-q', '--bare')
  return dir
}

function commit(dir: string, path: string, contents: string, message: string): void {
  writeFileSync(join(dir, path), contents)
  git(dir, 'add', path)
  git(dir, 'commit', '-qm', message)
}

/** Clone the bare remote into a fresh working tree with a committer identity. */
function cloneRemote(remote: string, prefix: string): string {
  const parent = newTempDir(prefix)
  const dir = join(parent, 'clone')
  execFileSync('git', ['clone', '-q', remote, dir], { cwd: parent, encoding: 'utf8' })
  git(dir, 'config', 'user.email', 'push-test@example.com')
  git(dir, 'config', 'user.name', 'Push Test')
  return dir
}

/** A repo with an `origin` remote and `main` tracking `origin/main`. */
function repoTrackingOrigin(prefix: string): { remote: string; dir: string } {
  const remote = newBareRemote(`${prefix}-remote-`)
  const dir = newRepo(`${prefix}-local-`)
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  return { remote, dir }
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('the snapshot reports the upstream and remotes, and a normal push updates origin', async () => {
  const { remote, dir } = repoTrackingOrigin('kraken-push-normal')

  const before = await loadRepository(dir)
  assert.deepEqual(before.remotes, ['origin'])
  assert.deepEqual(before.head.upstream, { name: 'origin/main', remote: 'origin', branch: 'main' })

  commit(dir, 'readme.md', 'two\n', 'second')
  const localTip = git(dir, 'rev-parse', 'HEAD').trim()

  const result = await pushBranch(dir)
  if (result.status !== 'ok') throw new Error(`unexpected status ${result.status}`)
  assert.equal(result.pushed, true)
  assert.equal(git(remote, 'rev-parse', 'refs/heads/main').trim(), localTip)
  assert.equal(
    result.repo.refs.find((ref) => ref.fullName === 'refs/remotes/origin/main')?.commit,
    localTip
  )
  assert.equal(result.repo.head.commit, localTip)

  // Pushing an already-synced branch is a quiet no-op.
  const again = await pushBranch(dir)
  if (again.status !== 'ok') throw new Error(`unexpected status ${again.status}`)
  assert.equal(again.pushed, false)
  assert.equal(again.repo.head.commit, localTip)
})

test('a branch with no upstream pushes to the only remote and sets its upstream', async () => {
  const remote = newBareRemote('kraken-push-upstream-remote-')
  const dir = newRepo('kraken-push-upstream-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)

  const before = await loadRepository(dir)
  assert.equal(before.head.upstream, null)
  assert.deepEqual(before.remotes, ['origin'])

  const result = await pushBranch(dir)
  if (result.status !== 'ok') throw new Error(`unexpected status ${result.status}`)
  assert.equal(result.pushed, true)
  assert.deepEqual(result.repo.head.upstream, {
    name: 'origin/main',
    remote: 'origin',
    branch: 'main'
  })
  assert.equal(
    git(remote, 'rev-parse', 'refs/heads/main').trim(),
    git(dir, 'rev-parse', 'HEAD').trim()
  )
})

test('push and fast-forward fail clearly when there is no remote or upstream', async () => {
  const dir = newRepo('kraken-push-no-remote-')
  commit(dir, 'readme.md', 'one\n', 'initial')

  await assert.rejects(
    pushBranch(dir),
    (error: unknown) => error instanceof RepositoryError && /no remote/i.test(error.message)
  )
  await assert.rejects(
    pullBranch(dir),
    (error: unknown) =>
      error instanceof RepositoryError && /no upstream branch/i.test(error.message)
  )
})

test('push rejects a detached HEAD', async () => {
  const dir = newRepo('kraken-push-detached-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'checkout', '-q', '--detach')

  await assert.rejects(pushBranch(dir), /check out a local branch before pushing/i)
})

test('a missing upstream with several remotes is rejected instead of guessing', async () => {
  const remoteA = newBareRemote('kraken-push-multi-a-')
  const remoteB = newBareRemote('kraken-push-multi-b-')
  const dir = newRepo('kraken-push-multi-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remoteA)
  git(dir, 'remote', 'add', 'backup', remoteB)

  await assert.rejects(pushBranch(dir), /has no upstream branch/i)
})

test('a remote branch that is ahead asks for confirmation and fast-forwards cleanly', async () => {
  const { remote, dir } = repoTrackingOrigin('kraken-push-behind')
  const clone = cloneRemote(remote, 'kraken-push-behind-clone-')
  commit(clone, 'readme.md', 'remote change\n', 'remote change')
  git(clone, 'push', '-q', 'origin', 'main')
  const remoteTip = git(remote, 'rev-parse', 'refs/heads/main').trim()
  const localTip = git(dir, 'rev-parse', 'HEAD').trim()

  // origin/main is stale locally (the clone pushed, this repo did not fetch).
  const result = await pushBranch(dir)
  if (result.status !== 'confirmation-required') {
    throw new Error(`unexpected status ${result.status}`)
  }
  assert.equal(result.prompt.branch, 'main')
  assert.equal(result.prompt.remote, 'origin')
  assert.equal(result.prompt.remoteBranch, 'main')
  assert.equal(result.prompt.upstreamName, 'origin/main')
  assert.equal(result.prompt.localAhead, 0)
  assert.equal(result.prompt.remoteAhead, 1)
  assert.equal(result.prompt.canFastForward, true)
  assert.equal(git(dir, 'rev-parse', 'HEAD').trim(), localTip)
  assert.equal(git(remote, 'rev-parse', 'refs/heads/main').trim(), remoteTip)
  assert.equal(
    result.repo.refs.find((ref) => ref.fullName === 'refs/remotes/origin/main')?.commit,
    remoteTip
  )

  const pulled = await pullBranch(dir)
  assert.equal(pulled.head.commit, remoteTip)
  assert.equal(git(dir, 'rev-parse', 'HEAD').trim(), remoteTip)
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'remote change\n')
})

test('a diverged branch offers no fast-forward and force push overwrites origin', async () => {
  const { remote, dir } = repoTrackingOrigin('kraken-push-diverged')
  const clone = cloneRemote(remote, 'kraken-push-diverged-clone-')
  commit(clone, 'readme.md', 'remote change\n', 'remote change')
  git(clone, 'push', '-q', 'origin', 'main')

  commit(dir, 'local.txt', 'local change\n', 'local change')
  const localTip = git(dir, 'rev-parse', 'HEAD').trim()

  const result = await pushBranch(dir)
  if (result.status !== 'confirmation-required') {
    throw new Error(`unexpected status ${result.status}`)
  }
  assert.equal(result.prompt.localAhead, 1)
  assert.equal(result.prompt.remoteAhead, 1)
  assert.equal(result.prompt.canFastForward, false)

  await assert.rejects(pullBranch(dir), /diverged.*fast-forward is not possible/i)
  assert.equal(git(dir, 'rev-parse', 'HEAD').trim(), localTip)

  const forced = await pushBranch(dir, { force: true })
  if (forced.status !== 'ok') throw new Error(`unexpected status ${forced.status}`)
  assert.equal(forced.pushed, true)
  assert.equal(git(remote, 'rev-parse', 'refs/heads/main').trim(), localTip)
  assert.equal(
    forced.repo.refs.find((ref) => ref.fullName === 'refs/remotes/origin/main')?.commit,
    localTip
  )
})

test('force push is refused when the branch has no upstream', async () => {
  const remote = newBareRemote('kraken-push-force-noup-remote-')
  const dir = newRepo('kraken-push-force-noup-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)

  await assert.rejects(pushBranch(dir, { force: true }), /has no upstream to force push to/i)
})
