import { basename } from 'node:path'
import { simpleGit, type SimpleGit } from 'simple-git'
import type {
  GitCommit,
  GitFileChange,
  GitFileStatus,
  GitHead,
  GitRef,
  GitRefKind,
  GitWorkingTree,
  RepoSnapshot
} from '../shared/git'

/** A problem with the selected folder that is safe to show to the user. */
export class RepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RepositoryError'
  }
}

const FIELD_SEPARATOR = '\x1f'

const LOG_FORMAT = ['%H', '%P', '%an', '%ae', '%at', '%cn', '%ce', '%ct', '%s', '%b'].join(
  `${FIELD_SEPARATOR}`
)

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
    if (fields.length < 10) continue

    const [
      hash,
      parentList,
      authorName,
      authorEmail,
      authorTime,
      committerName,
      committerEmail,
      committerTime,
      subject,
      ...bodyParts
    ] = fields
    const body = bodyParts.join(FIELD_SEPARATOR).trim()

    commits.push({
      hash,
      parents: parentList.trim() ? parentList.trim().split(/\s+/) : [],
      authorName,
      authorEmail,
      authorTime: Number(authorTime) || 0,
      committerName,
      committerEmail,
      committerTime: Number(committerTime) || 0,
      subject,
      body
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

/** Porcelain index/worktree codes that describe an unmerged (conflicted) path. */
const CONFLICT_CODES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'])

const STATUS_BY_CODE: Partial<Record<string, GitFileStatus>> = {
  A: 'added',
  M: 'modified',
  D: 'deleted',
  R: 'renamed',
  C: 'copied',
  T: 'typechange'
}

function changeFor(path: string, status: GitFileStatus, oldPath: string | null): GitFileChange {
  return {
    path,
    oldPath: status === 'renamed' || status === 'copied' ? oldPath : null,
    status
  }
}

/**
 * Parse `git status --porcelain=v1 -z --untracked-files=all` into the two
 * lists the working-tree pane shows. Records are NUL-terminated, so paths
 * with spaces, quotes or newlines need no unescaping. A rename or copy
 * carries its original path in the next token; `-z` puts the destination
 * first.
 */
export function parseStatusOutput(output: string): GitWorkingTree {
  const staged: GitFileChange[] = []
  const unstaged: GitFileChange[] = []
  const entries = output.split('\0')

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    // Every record starts with the two-letter XY code and a space.
    if (entry.length < 4 || entry[2] !== ' ') continue

    const indexCode = entry[0]
    const worktreeCode = entry[1]
    const path = entry.slice(3)

    if (indexCode === '!' && worktreeCode === '!') continue // ignored files
    if (indexCode === '?' && worktreeCode === '?') {
      unstaged.push(changeFor(path, 'untracked', null))
      continue
    }

    if (CONFLICT_CODES.has(indexCode + worktreeCode)) {
      // Conflict entries belong to neither side of the index until resolved.
      unstaged.push(changeFor(path, 'conflicted', null))
      continue
    }

    let oldPath: string | null = null
    if (indexCode === 'R' || indexCode === 'C' || worktreeCode === 'R' || worktreeCode === 'C') {
      oldPath = entries[index + 1] || null
      index += 1
    }

    const stagedStatus = STATUS_BY_CODE[indexCode]
    if (stagedStatus) staged.push(changeFor(path, stagedStatus, oldPath))

    const unstagedStatus = STATUS_BY_CODE[worktreeCode]
    if (unstagedStatus) unstaged.push(changeFor(path, unstagedStatus, oldPath))
  }

  return { staged, unstaged }
}

async function readWorkingTree(git: SimpleGit): Promise<GitWorkingTree> {
  // --no-optional-locks keeps `git status` from refreshing and rewriting .git/index.
  const output = await git.raw([
    '--no-optional-locks',
    'status',
    '--porcelain=v1',
    '-z',
    '--untracked-files=all'
  ])
  return parseStatusOutput(output)
}

/**
 * Parse `git diff-tree -r --name-status -z -M` into the same file-change shape
 * the working-tree lists use. With -z each record is `status\0path\0`; a
 * rename or copy adds its source path before the destination path.
 */
export function parseCommitFilesOutput(output: string): GitFileChange[] {
  const tokens = output.split('\0')
  const files: GitFileChange[] = []
  let index = 0

  while (index < tokens.length) {
    const code = tokens[index]
    index += 1
    if (!code) continue

    const letter = code[0]
    const status = STATUS_BY_CODE[letter]
    const isRenameOrCopy = letter === 'R' || letter === 'C'

    if (isRenameOrCopy) {
      const oldPath = tokens[index] ?? null
      const path = tokens[index + 1] ?? ''
      index += 2
      if (status && path) files.push(changeFor(path, status, oldPath))
    } else {
      const path = tokens[index] ?? ''
      index += 1
      if (status && path) files.push(changeFor(path, status, null))
    }
  }

  return files
}

async function readCommitFiles(git: SimpleGit, hash: string): Promise<GitFileChange[]> {
  const firstParent = (await git.raw(['rev-parse', '--verify', '--quiet', `${hash}^1`])).trim()

  const output = firstParent
    ? await git.raw([
        'diff-tree',
        '--no-commit-id',
        '-r',
        '--name-status',
        '-z',
        '-M',
        firstParent,
        hash
      ])
    : await git.raw([
        'diff-tree',
        '--root',
        '--no-commit-id',
        '-r',
        '--name-status',
        '-z',
        '-M',
        hash
      ])

  return parseCommitFilesOutput(output)
}

/** Read the files changed by one commit (read-only). */
export async function loadCommitFiles(folder: string, hash: string): Promise<GitFileChange[]> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }
  if (!/^[0-9a-f]{4,64}$/i.test(hash)) {
    throw new RepositoryError('That commit id is not valid.')
  }

  const git = gitFor(root)

  try {
    return await readCommitFiles(git, hash)
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = (error instanceof Error ? error.message : String(error))
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' ')
    throw new RepositoryError(detail || 'Could not read the files for this commit.')
  }
}

async function localBranchExists(git: SimpleGit, name: string): Promise<boolean> {
  try {
    // No --quiet: simple-git resolves an exit-1, empty-output command rather than rejecting.
    await git.raw(['show-ref', '--verify', `refs/heads/${name}`])
    return true
  } catch {
    return false
  }
}

/**
 * Check out the branch named by `fullName` (`refs/heads/...` or
 * `refs/remotes/...`) and return a fresh snapshot of the repository.
 *
 * A remote branch switches to the matching local branch when it exists;
 * otherwise it creates that local branch with its upstream set.
 */
export async function checkoutBranch(folder: string, fullName: string): Promise<RepoSnapshot> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)
  const localPrefix = 'refs/heads/'
  const remotePrefix = 'refs/remotes/'

  try {
    if (fullName.startsWith(localPrefix)) {
      const branch = fullName.slice(localPrefix.length)
      if (!branch) throw new RepositoryError('That branch name is not valid.')
      await git.raw(['switch', '--no-guess', '--', branch])
    } else if (fullName.startsWith(remotePrefix)) {
      const remoteBranch = fullName.slice(remotePrefix.length)
      const separator = remoteBranch.indexOf('/')
      if (separator <= 0 || separator === remoteBranch.length - 1) {
        throw new RepositoryError('That branch name is not valid.')
      }

      const localName = remoteBranch.slice(separator + 1)
      if (await localBranchExists(git, localName)) {
        await git.raw(['switch', '--no-guess', '--', localName])
      } else {
        await git.raw(['switch', '--track', '-c', localName, '--', remoteBranch])
      }
    } else {
      throw new RepositoryError('Only local and remote branches can be checked out.')
    }
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = (error instanceof Error ? error.message : String(error))
      .split('\n')
      .map((line) => line.trim().replace(/^error:\s*/i, ''))
      .filter(Boolean)
      .join(' ')
    throw new RepositoryError(detail || 'Could not switch branches.')
  }

  return loadRepository(root)
}

/**
 * Validate that `folder` is inside a Git working tree and read everything the
 * repository panes need: commits, refs, HEAD and the working-tree change lists.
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
    const [head, commits, refs, workingTree] = await Promise.all([
      readHead(git),
      readCommits(git),
      readRefs(git),
      readWorkingTree(git)
    ])

    return {
      root,
      name: basename(root),
      head,
      commits,
      refs,
      workingTree
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new RepositoryError(`Could not read this repository: ${detail}`)
  }
}
