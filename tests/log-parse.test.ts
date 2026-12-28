import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLogOutput } from '../src/main/git.ts'

const SEP = '\x1f'

function record(fields: string[]): string {
  return fields.join(SEP)
}

test('parses the subject, body, author and committer fields', () => {
  const output = [
    record([
      'hash1',
      'parent1 parent2',
      'Alice',
      'alice@example.com',
      '1700000000',
      'Bob',
      'bob@example.com',
      '1700000100',
      'Fix the thing',
      'Line one\nLine two'
    ]),
    record([
      'hash2',
      '',
      'Alice',
      'alice@example.com',
      '1700000200',
      'Alice',
      'alice@example.com',
      '1700000200',
      'One-liner',
      ''
    ])
  ].join('\0')

  const commits = parseLogOutput(`${output}\0`)

  assert.equal(commits.length, 2)
  assert.deepEqual(commits[0], {
    hash: 'hash1',
    parents: ['parent1', 'parent2'],
    authorName: 'Alice',
    authorEmail: 'alice@example.com',
    authorTime: 1700000000,
    committerName: 'Bob',
    committerEmail: 'bob@example.com',
    committerTime: 1700000100,
    subject: 'Fix the thing',
    body: 'Line one\nLine two'
  })
  assert.equal(commits[1].body, '')
  assert.deepEqual(commits[1].parents, [])
})

test('skips records that are missing the committer/body fields', () => {
  const oldRecord = record(['hash1', '', 'Alice', 'alice@example.com', '1700000000', 'Old subject'])

  assert.deepEqual(parseLogOutput(`${oldRecord}\0`), [])
})
