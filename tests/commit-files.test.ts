import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { loadCommitFiles, parseCommitFilesOutput } from '../src/main/git.ts'

const tempRoots: string[] = []

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function newRepo(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'files-test@example.com')
  git(dir, 'config', 'user.name', 'Files Test')
  return dir
}

after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true })
})

test('parses name-status -z records including rename sources', () => {
  const output = [
    'M',
    'src/a.ts',
    'A',
    'src/b.ts',
    'R100',
    'src/old.ts',
    'src/new.ts',
    'D',
    'src/gone.ts',
    'T',
    'src/link',
    ''
  ].join('\0')

  assert.deepEqual(parseCommitFilesOutput(output), [
    { path: 'src/a.ts', oldPath: null, status: 'modified' },
    { path: 'src/b.ts', oldPath: null, status: 'added' },
    { path: 'src/new.ts', oldPath: 'src/old.ts', status: 'renamed' },
    { path: 'src/gone.ts', oldPath: null, status: 'deleted' },
    { path: 'src/link', oldPath: null, status: 'typechange' }
  ])
})

test('loads the files changed by a commit relative to its first parent', async () => {
  const dir = newRepo('kraken-commit-files-')
  writeFileSync(join(dir, 'a.txt'), 'a\n')
  writeFileSync(join(dir, 'b.txt'), 'b\n')
  writeFileSync(join(dir, 'delete-me.txt'), 'bye\n')
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'base')

  git(dir, 'mv', 'a.txt', 'renamed.txt')
  writeFileSync(join(dir, 'b.txt'), 'b changed\n')
  writeFileSync(join(dir, 'new.txt'), 'new\n')
  git(dir, 'add', 'b.txt')
  git(dir, 'add', 'new.txt')
  git(dir, 'rm', '-q', 'delete-me.txt')
  git(dir, 'commit', '-qm', 'change things')

  const hash = git(dir, 'rev-parse', 'HEAD').trim()
  const files = await loadCommitFiles(dir, hash)

  assert.deepEqual(files, [
    { path: 'b.txt', oldPath: null, status: 'modified' },
    { path: 'delete-me.txt', oldPath: null, status: 'deleted' },
    { path: 'new.txt', oldPath: null, status: 'added' },
    { path: 'renamed.txt', oldPath: 'a.txt', status: 'renamed' }
  ])
})

test('loads every file for a root commit', async () => {
  const dir = newRepo('kraken-commit-files-root-')
  writeFileSync(join(dir, 'a.txt'), 'a\n')
  writeFileSync(join(dir, 'b.txt'), 'b\n')
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'root')

  const root = git(dir, 'rev-parse', 'HEAD').trim()
  assert.deepEqual(await loadCommitFiles(dir, root), [
    { path: 'a.txt', oldPath: null, status: 'added' },
    { path: 'b.txt', oldPath: null, status: 'added' }
  ])
})

test('rejects a malformed commit id', async () => {
  const dir = newRepo('kraken-commit-files-bad-')
  await assert.rejects(loadCommitFiles(dir, '--help'), /commit id is not valid/i)
})
