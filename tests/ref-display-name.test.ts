import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refDisplayName } from '../src/renderer/src/lib/refDisplayName.ts'
import type { GitRef } from '../src/shared/git.ts'

function ref(name: string, kind: GitRef['kind']): GitRef {
  const prefix =
    kind === 'local' ? 'refs/heads/' : kind === 'remote' ? 'refs/remotes/' : 'refs/tags/'
  return { name, fullName: `${prefix}${name}`, kind, commit: 'abc123', isHead: false }
}

test('remote chips drop the remote prefix because the cloud icon already shows it', () => {
  assert.equal(refDisplayName(ref('origin/main', 'remote')), 'main')
  assert.equal(refDisplayName(ref('origin/feature/login', 'remote')), 'feature/login')
  assert.equal(refDisplayName(ref('upstream/main', 'remote')), 'main')
  assert.equal(refDisplayName(ref('origin', 'remote')), 'origin')
})

test('local branch and tag chips keep their names unchanged', () => {
  assert.equal(refDisplayName(ref('main', 'local')), 'main')
  assert.equal(refDisplayName(ref('feature/login', 'local')), 'feature/login')
  assert.equal(refDisplayName(ref('v1.0.0', 'tag')), 'v1.0.0')
})
