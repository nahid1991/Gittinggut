import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GitRef } from '../src/shared/git.ts'
import { groupRefsForChips } from '../src/renderer/src/lib/refGroups.ts'

function ref(name: string, kind: GitRef['kind'], isHead = false): GitRef {
  const prefix =
    kind === 'local' ? 'refs/heads/' : kind === 'remote' ? 'refs/remotes/' : 'refs/tags/'
  return { name, fullName: `${prefix}${name}`, kind, commit: 'abc123', isHead }
}

function summary(groups: ReturnType<typeof groupRefsForChips>): unknown {
  return groups.map((group) => ({
    primary: `${group.primary.kind}:${group.primary.name}`,
    companions: group.companions.map((companion) => `${companion.kind}:${companion.name}`)
  }))
}

test('local and same-name remote-tracking refs at one commit become one chip', () => {
  const groups = groupRefsForChips([ref('main', 'local', true), ref('origin/main', 'remote')])

  assert.deepEqual(summary(groups), [{ primary: 'local:main', companions: ['remote:origin/main'] }])
  assert.equal(groups[0].primary.isHead, true)
})

test('local is preferred as primary even when the remote arrives first', () => {
  const groups = groupRefsForChips([ref('origin/feature', 'remote'), ref('feature', 'local')])

  assert.deepEqual(summary(groups), [
    { primary: 'local:feature', companions: ['remote:origin/feature'] }
  ])
})

test('shared short name is enough to merge, even with multiple remotes', () => {
  const groups = groupRefsForChips([
    ref('feature', 'local'),
    ref('origin/feature', 'remote'),
    ref('upstream/feature', 'remote')
  ])

  assert.deepEqual(summary(groups), [
    {
      primary: 'local:feature',
      companions: ['remote:origin/feature', 'remote:upstream/feature']
    }
  ])
})

test('different names, different-name remotes, and tags are not merged', () => {
  const groups = groupRefsForChips([
    ref('main', 'local'),
    ref('origin/main', 'remote'),
    ref('other', 'local'),
    ref('origin/other-thing', 'remote'),
    ref('v1.0', 'tag'),
    ref('origin/v1.0', 'remote')
  ])

  assert.deepEqual(summary(groups), [
    { primary: 'local:main', companions: ['remote:origin/main'] },
    { primary: 'local:other', companions: [] },
    { primary: 'remote:origin/other-thing', companions: [] },
    { primary: 'tag:v1.0', companions: [] },
    { primary: 'remote:origin/v1.0', companions: [] }
  ])
})
