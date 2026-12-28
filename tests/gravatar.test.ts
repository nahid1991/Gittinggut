import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { gravatarUrl, md5Hex } from '../src/renderer/src/lib/gravatar.ts'

test('md5 matches standard vectors', () => {
  assert.equal(md5Hex(''), 'd41d8cd98f00b204e9800998ecf8427e')
  assert.equal(md5Hex('abc'), '900150983cd24fb0d6963f7d28e17f72')
  assert.equal(md5Hex('hello'), '5d41402abc4b2a76b9719d911017c592')
  assert.equal(md5Hex('héllo'), createHash('md5').update('héllo').digest('hex'))
})

test('gravatar URL normalizes the email and uses the d=404 fallback', () => {
  const email = 'NahidShaiket10300@Gmail.com '
  const hash = createHash('md5').update('nahidshaiket10300@gmail.com').digest('hex')

  assert.equal(gravatarUrl(email), `https://www.gravatar.com/avatar/${hash}?s=64&d=404`)
})
