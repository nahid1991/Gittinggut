import { basename } from 'node:path'
import { simpleGit, type SimpleGit } from 'simple-git'
import type { GitCommit, GitHead, GitRef, GitRefKind, RepoSnapshot } from '../shared/git'

/** A problem with the selected folder that is safe to show to the user. */
export class RepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RepositoryError'
  }
}

const FIELD_SEPARATOR = '\x1f'

const LOG_FORMAT = ['%H', '%P', '%an', '%ae', '%at', '%s'].join(`${FIELD_SEPARATOR}`)

const REF_FORMAT = [
  '%(refname)',
  '%(objecttype)',
  '%(objectname)',
  '%(*objecttype)',
  '%(*objectname)',
  '%(HEAD)',
  '%(symref)'
].join('%00')

function gitFor(folder: string): SimpleGit {
  return simpleGit({ baseDir: folder, maxConcurrentProcesses: 1 })
}

/**
 * Resolve the working tree root for a folder. Returns null when the folder is
 * not inside a Git working tree (a bare repo also counts as "not a working tree").
 */
async function resolveRepoRoot(folder: string): Promise<string | null> {
  try {
    const git = gitFor(folder)
    const inside = (await git.raw(['rev-parse', '--is-inside-work-tree'])).trim()
    if (inside !== 'true') return null
    const root = (await git.raw(['rev-parse', '--show-toplevel'])).trim()
    return root || null
  } catch {
    return null
  }
}

export function parseHeadOutput(symbolicRef: string, headCommit: string): GitHead {
  const branch = symbolicRef.trim() || null
  const commit = headCommit.trim() || null
  return { branch, commit, detached: branch === null && commit !== null }
}

async function readHead(git: SimpleGit): Promise<GitHead> {
  let branch = ''
  let commit = ''
  try {
    branch = await git.raw(['symbolic-ref', '--quiet', '--short', 'HEAD'])
  } catch {
    // `--quiet` exits 1 when HEAD is detached; leave the branch empty.
  }
  try {
    commit = await git.raw(['rev-parse', '--verify', '--quiet', 'HEAD'])
  } catch {
    // Unborn branch (repository without commits): leave the commit empty.
  }
  return parseHeadOutput(branch, commit)
}

export function isUnbornRepositoryError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error)
  return /does not have any commits yet/i.test(text)
}

export function parseLogOutput(output: string): GitCommit[] {
  const commits: GitCommit[] = []

  for (const entry of output.split('\0')) {
    const value = entry.trim()
    if (!value) continue

    const fields = value.split(FIELD_SEPARATOR)
    if (fields.length < 6) continue

    const [hash, parentList, authorName, authorEmail, authorTime, ...subjectParts] = fields
    const subject = subjectParts.join(FIELD_SEPARATOR)

    commits.push({
      hash,
      parents: parentList.trim() ? parentList.trim().split(/\s+/) : [],
      authorName,
      authorEmail,
      authorTime: Number(authorTime) || 0,
      subject
    })
  }

  return commits
}

async function readCommits(git: SimpleGit): Promise<GitCommit[]> {
  try {
    const output = await git.raw([
      'log',
      '--all',
      '--topo-order',
      '--no-show-signature',
      `--format=${LOG_FORMAT}`,
      '-z'
    ])
    return parseLogOutput(output)
  } catch (error) {
    if (isUnbornRepositoryError(error)) return []
    throw error
  }
}

function refKind(fullName: string): GitRefKind | null {
  if (fullName.startsWith('refs/heads/')) return 'local'
  if (fullName.startsWith('refs/remotes/')) return 'remote'
  if (fullName.startsWith('refs/tags/')) return 'tag'
  return null
}

function refName(fullName: string, kind: GitRefKind): string {
  const prefix =
    kind === 'local' ? 'refs/heads/' : kind === 'remote' ? 'refs/remotes/' : 'refs/tags/'
  return fullName.slice(prefix.length)
}

export function parseRefsOutput(output: string): GitRef[] {
  const refs: GitRef[] = []

  for (const line of output.split('\n')) {
    const value = line.replace(/\r$/, '')
    if (!value) continue

    const [fullName, objectType, objectName, derefType, derefName, headMark, symref] =
      value.split('\0')

    if (!fullName || symref) continue

    const kind = refKind(fullName)
    if (!kind) continue

    const name = refName(fullName, kind)
    // `origin/HEAD` is a symbolic alias of another remote branch, not a branch itself.
    if (kind === 'remote' && name.endsWith('/HEAD')) continue

    // Annotated tags point at a tag object; their peeled value is the commit.
    const commit = objectType === 'commit' ? objectName : derefType === 'commit' ? derefName : ''
    if (!commit) continue

    refs.push({
      name,
      fullName,
      kind,
      commit,
      isHead: headMark === '*'
    })
  }

  return refs
}

async function readRefs(git: SimpleGit): Promise<GitRef[]> {
  const output = await git.raw([
    'for-each-ref',
    `--format=${REF_FORMAT}`,
    'refs/heads',
    'refs/remotes',
    'refs/tags'
  ])
  return parseRefsOutput(output)
}

/**
 * Validate that `folder` is inside a Git working tree and read everything the
 * commit-graph pane needs: commits, refs and HEAD.
 */
export async function loadRepository(folder: string): Promise<RepoSnapshot> {
  const root = await resolveRepoRoot(folder)

  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)

  try {
    const [head, commits, refs] = await Promise.all([
      readHead(git),
      readCommits(git),
      readRefs(git)
    ])

    return {
      root,
      name: basename(root),
      head,
      commits,
      refs
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new RepositoryError(`Could not read this repository: ${detail}`)
  }
}
