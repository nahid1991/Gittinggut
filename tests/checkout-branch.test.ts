import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

test('asks before hard resetting a same-named local branch that is behind origin', async () => {
  const remote = newTempDir('kraken-checkout-sync-remote-')
  git(remote, 'init', '-q', '--bare')

  const dir = newRepo('kraken-checkout-sync-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'branch', 'feature')
  git(dir, 'push', '-q', '-u', 'origin', 'feature')
  git(dir, 'switch', '-q', 'feature')
  commit(dir, 'readme.md', 'remote change\n', 'remote change')
  git(dir, 'push', '-q', 'origin', 'feature')
  const remoteTip = git(dir, 'rev-parse', 'refs/remotes/origin/feature').trim()
  git(dir, 'reset', '--hard', 'HEAD~1')
  git(dir, 'switch', '-q', 'main')
  const behindTip = git(dir, 'rev-parse', 'refs/heads/feature').trim()

  let prompt:
    { localName: string; remoteName: string; localAhead: number; remoteAhead: number } | undefined
  const declined = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async (details) => {
      prompt = details
      return false
    }
  })

  assert.ok(prompt)
  assert.equal(prompt.localName, 'feature')
  assert.equal(prompt.remoteName, 'origin/feature')
  assert.equal(prompt.localAhead, 0)
  assert.equal(prompt.remoteAhead, 1)
  assert.equal(declined.head.branch, 'main')
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), behindTip)

  await assert.rejects(
    checkoutBranch(dir, 'refs/remotes/origin/feature'),
    /confirmation before resetting/i
  )

  const switched = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async () => true
  })

  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.head.commit, remoteTip)
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), remoteTip)
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'remote change\n')
})

test('asks before soft resetting a local branch that is ahead of origin', async () => {
  const remote = newTempDir('kraken-checkout-ahead-remote-')
  git(remote, 'init', '-q', '--bare')

  const dir = newRepo('kraken-checkout-ahead-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'branch', 'feature')
  git(dir, 'switch', '-q', 'feature')
  git(dir, 'push', '-q', '-u', 'origin', 'feature')
  commit(dir, 'local-change.txt', 'local change\n', 'local change')
  const localTip = git(dir, 'rev-parse', 'refs/heads/feature').trim()
  const remoteTip = git(dir, 'rev-parse', 'refs/remotes/origin/feature').trim()

  let prompt:
    { localName: string; remoteName: string; localAhead: number; remoteAhead: number } | undefined
  const declined = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async (details) => {
      prompt = details
      return false
    }
  })

  assert.ok(prompt)
  assert.equal(prompt.localName, 'feature')
  assert.equal(prompt.remoteName, 'origin/feature')
  assert.equal(prompt.localAhead, 1)
  assert.equal(prompt.remoteAhead, 0)
  assert.equal(declined.head.branch, 'feature')
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), localTip)
  assert.equal(existsSync(join(dir, 'local-change.txt')), true)

  await assert.rejects(
    checkoutBranch(dir, 'refs/remotes/origin/feature'),
    /confirmation before resetting/i
  )
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), localTip)

  // A soft reset keeps the local commit's changes and any staged or unstaged work.
  writeFileSync(join(dir, 'readme.md'), 'dirty working tree\n')
  writeFileSync(join(dir, 'staged.txt'), 'staged only\n')
  git(dir, 'add', 'staged.txt')

  let confirmations = 0
  const switched = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async () => {
      confirmations += 1
      return true
    }
  })

  assert.equal(confirmations, 1)
  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.head.commit, remoteTip)
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), remoteTip)
  assert.equal(existsSync(join(dir, 'local-change.txt')), true)
  assert.equal(readFileSync(join(dir, 'local-change.txt'), 'utf8'), 'local change\n')
  assert.equal(existsSync(join(dir, 'staged.txt')), true)
  assert.equal(readFileSync(join(dir, 'readme.md'), 'utf8'), 'dirty working tree\n')
  assert.ok(
    switched.workingTree.staged.some(
      (change) => change.path === 'local-change.txt' && change.status === 'added'
    )
  )
  assert.ok(
    switched.workingTree.staged.some(
      (change) => change.path === 'staged.txt' && change.status === 'added'
    )
  )
  assert.ok(
    switched.workingTree.unstaged.some(
      (change) => change.path === 'readme.md' && change.status === 'modified'
    )
  )
})

test('asks before soft resetting when local and origin have diverged', async () => {
  const remote = newTempDir('kraken-checkout-diverged-remote-')
  git(remote, 'init', '-q', '--bare')

  const dir = newRepo('kraken-checkout-diverged-local-')
  commit(dir, 'readme.md', 'one\n', 'initial')
  git(dir, 'remote', 'add', 'origin', remote)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'branch', 'feature')
  git(dir, 'switch', '-q', 'feature')
  git(dir, 'push', '-q', '-u', 'origin', 'feature')
  commit(dir, 'remote-change.txt', 'remote change\n', 'remote change')
  git(dir, 'push', '-q', 'origin', 'feature')
  const remoteTip = git(dir, 'rev-parse', 'refs/remotes/origin/feature').trim()
  git(dir, 'reset', '--hard', 'HEAD~1')
  commit(dir, 'local-change.txt', 'local change\n', 'local change')
  const localTip = git(dir, 'rev-parse', 'refs/heads/feature').trim()
  git(dir, 'switch', '-q', 'main')

  let prompt:
    { localName: string; remoteName: string; localAhead: number; remoteAhead: number } | undefined
  const declined = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async (details) => {
      prompt = details
      return false
    }
  })

  assert.ok(prompt)
  assert.equal(prompt.localAhead, 1)
  assert.equal(prompt.remoteAhead, 1)
  assert.equal(declined.head.branch, 'main')
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), localTip)

  const switched = await checkoutBranch(dir, 'refs/remotes/origin/feature', {
    confirmReset: async () => true
  })

  assert.equal(switched.head.branch, 'feature')
  assert.equal(switched.head.commit, remoteTip)
  assert.equal(git(dir, 'rev-parse', 'refs/heads/feature').trim(), remoteTip)
  assert.equal(existsSync(join(dir, 'local-change.txt')), true)
  assert.ok(
    switched.workingTree.staged.some(
      (change) => change.path === 'local-change.txt' && change.status === 'added'
    )
  )
  assert.ok(
    switched.workingTree.staged.some(
      (change) => change.path === 'remote-change.txt' && change.status === 'deleted'
    )
  )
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
