import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCoAuthors } from '../src/renderer/src/lib/coAuthors.ts'

test('parses co-author trailers, ignoring case and duplicate trailers', () => {
  const body = [
    'Some body text.',
    '',
    'Co-authored-by: Alice Adams <alice@example.com>',
    'co-authored-by: Bob Smith <bob@example.com>',
    'Co-authored-by: Alice Adams <alice@example.com>',
    'Co-authored-by: Name Only'
  ].join('\n')

  assert.deepEqual(parseCoAuthors(body), [
    { name: 'Alice Adams', email: 'alice@example.com' },
    { name: 'Bob Smith', email: 'bob@example.com' },
    { name: 'Name Only', email: '' }
  ])
})

test('returns no co-authors when the body has no trailers', () => {
  assert.deepEqual(parseCoAuthors('A normal commit message.\n\nMore text.'), [])
})
