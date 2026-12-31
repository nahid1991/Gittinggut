import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import { simpleGit, type SimpleGit } from 'simple-git'
import {
  buildNewFilePreview,
  buildPartialPatch,
  parseUnifiedDiff,
  reverseDiffSelections,
  type DiffLineSelection
} from './diff.ts'
import type {
  CommitMessageInput,
  DiffStagingAction,
  FileDiffPreview,
  FilePreviewResult,
  FilePreviewTarget,
  GitCommit,
  GitFileChange,
  GitFileStatus,
  GitHead,
  GitRef,
  GitRefKind,
  GitUpstream,
  GitWorkingTree,
  PushPrompt,
  RepoSnapshot,
  ResetBranchPrompt,
  StagingAction
} from '../shared/git'

export { buildNewFilePreview, parseUnifiedDiff } from './diff.ts'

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

export function parseHeadOutput(
  symbolicRef: string,
  headCommit: string,
  upstream: GitUpstream | null = null
): GitHead {
  const branch = symbolicRef.trim() || null
  const commit = headCommit.trim() || null
  return { branch, commit, detached: branch === null && commit !== null, upstream }
}

/** Read `branch.<name>.remote` and `branch.<name>.merge` for the current branch. */
async function readUpstream(git: SimpleGit, branch: string): Promise<GitUpstream | null> {
  try {
    const [remote, merge] = await Promise.all([
      git.raw(['config', '--get', `branch.${branch}.remote`]),
      git.raw(['config', '--get', `branch.${branch}.merge`])
    ])
    const remoteName = remote.trim()
    const mergeRef = merge.trim()
    if (!remoteName || remoteName === '.' || !mergeRef) return null
    const remoteBranch = mergeRef.startsWith('refs/heads/')
      ? mergeRef.slice('refs/heads/'.length)
      : mergeRef
    if (!remoteBranch) return null
    return { name: `${remoteName}/${remoteBranch}`, remote: remoteName, branch: remoteBranch }
  } catch {
    return null
  }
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
  const branchName = branch.trim()
  const upstream = branchName ? await readUpstream(git, branchName) : null
  return parseHeadOutput(branch, commit, upstream)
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

async function readRemotes(git: SimpleGit): Promise<string[]> {
  const output = await git.raw(['remote'])
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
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

interface RepositoryRevisionState {
  head: GitHead
  refs: GitRef[]
  workingTree: GitWorkingTree
  remotes: string[]
}

/**
 * Fingerprint the cheap-to-read parts of a repository. The full commit graph
 * is intentionally excluded: it is reachable from HEAD and the refs, so a
 * change to any commit it contains changes this value first.
 */
function repositoryRevision(state: RepositoryRevisionState): string {
  return createHash('sha256').update(JSON.stringify(state)).digest('hex')
}

async function readRepositoryRevision(git: SimpleGit): Promise<RepositoryRevisionState> {
  const [head, refs, workingTree, remotes] = await Promise.all([
    readHead(git),
    readRefs(git),
    readWorkingTree(git),
    readRemotes(git)
  ])
  return { head, refs, workingTree, remotes }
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

const MAX_FILE_PREVIEW_BYTES = 512 * 1024
const MAX_FILE_PREVIEW_LINES = 4000

function firstParentOf(git: SimpleGit, hash: string): Promise<string | null> {
  return git
    .raw(['rev-parse', '--verify', '--quiet', `${hash}^1`])
    .then((parent) => parent.trim() || null)
    .catch(() => null)
}

function validateRepoRelativePath(path: string): string {
  if (
    !path ||
    path.includes('\0') ||
    isAbsolute(path) ||
    /^[A-Za-z]:[\\/]/.test(path) ||
    path.split(/[\\/]/).includes('..')
  ) {
    throw new RepositoryError('That file path is not valid.')
  }
  return path
}

async function readBlob(git: SimpleGit, spec: string): Promise<Buffer | null> {
  try {
    return await git.binaryCatFile(['blob', spec])
  } catch {
    return null
  }
}

async function readWorkingFile(root: string, path: string): Promise<Buffer | null> {
  try {
    return await readFile(join(root, path))
  } catch {
    return null
  }
}

/** Decode textual bytes for the format-only comparison, never for display. */
function textForFormatComparison(buffer: Buffer): string {
  let text: string
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    text = new TextDecoder('utf-16le').decode(buffer.subarray(2))
  } else if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    text = new TextDecoder('utf-16be').decode(buffer.subarray(2))
  } else {
    text = buffer.toString('utf8').replace(/^\uFEFF/, '')
  }
  return text.replace(/\r\n?/g, '\n')
}

/**
 * A UTF-8 BOM or CRLF line endings are not a content change worth a diff.
 * Returns true only when the bytes differ but the decoded text does not.
 */
export function isFormatOnlyChange(before: Buffer, after: Buffer): boolean {
  return !before.equals(after) && textForFormatComparison(before) === textForFormatComparison(after)
}

/** Git's own heuristic: a NUL byte in the first 8 kB means binary. */
export function isBinaryBlob(buffer: Buffer | null): boolean {
  if (!buffer) return false
  const end = Math.min(buffer.length, 8000)
  for (let index = 0; index < end; index += 1) {
    if (buffer[index] === 0) return true
  }
  return false
}

function looksLikeBinaryDiff(diff: string): boolean {
  return diff
    .split('\n')
    .some((line) => /^Binary files .+ and .+ differ$/.test(line) || line === 'GIT binary patch')
}

async function readPreviewBlobs(
  root: string,
  git: SimpleGit,
  target: FilePreviewTarget,
  firstParent: string | null
): Promise<{ before: Buffer | null; after: Buffer | null }> {
  const oldPath = target.oldPath ?? target.path

  if (target.source.kind === 'commit') {
    const after = await readBlob(git, `${target.source.hash}:${target.path}`)
    const before = firstParent ? await readBlob(git, `${firstParent}:${oldPath}`) : null
    return { before, after }
  }

  if (target.source.side === 'staged') {
    const [before, after] = await Promise.all([
      readBlob(git, `HEAD:${oldPath}`),
      readBlob(git, `:${target.path}`)
    ])
    return { before, after }
  }

  const before = await readBlob(git, `:${oldPath}`)
  const after = await readWorkingFile(root, target.path)
  return { before, after }
}

async function readPreviewDiff(
  git: SimpleGit,
  target: FilePreviewTarget,
  firstParent: string | null,
  reverse = false
): Promise<string> {
  const paths =
    target.oldPath && target.oldPath !== target.path ? [target.oldPath, target.path] : [target.path]
  const diffOptions = ['--no-ext-diff', '--no-textconv', '--no-color', '-M', '--unified=3']

  if (target.source.kind === 'commit') {
    if (firstParent) {
      return git.raw([
        '--literal-pathspecs',
        'diff-tree',
        '--no-commit-id',
        '-r',
        '-p',
        ...diffOptions,
        firstParent,
        target.source.hash,
        '--',
        ...paths
      ])
    }
    return git.raw([
      '--literal-pathspecs',
      'diff-tree',
      '--root',
      '--no-commit-id',
      '-r',
      '-p',
      ...diffOptions,
      target.source.hash,
      '--',
      ...paths
    ])
  }

  if (target.source.side === 'staged') {
    return git.raw([
      '--literal-pathspecs',
      'diff',
      '--cached',
      ...(reverse ? ['-R'] : []),
      ...diffOptions,
      '--',
      ...paths
    ])
  }

  return git.raw(['--literal-pathspecs', 'diff', ...diffOptions, '--', ...paths])
}

/** Read a read-only text diff for one file in a commit or the working tree. */
export async function loadFilePreview(
  folder: string,
  target: FilePreviewTarget
): Promise<FilePreviewResult> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const path = validateRepoRelativePath(target.path)
  const oldPath = target.oldPath === null ? null : validateRepoRelativePath(target.oldPath)
  const normalized = { ...target, path, oldPath }

  if (normalized.source.kind === 'commit' && !/^[0-9a-f]{4,64}$/i.test(normalized.source.hash)) {
    throw new RepositoryError('That commit id is not valid.')
  }
  if (normalized.status === 'conflicted') {
    return { status: 'unavailable', reason: 'unsupported' }
  }

  const git = gitFor(root)
  const isUntracked =
    normalized.source.kind === 'working' &&
    normalized.source.side === 'unstaged' &&
    normalized.status === 'untracked'

  if (isUntracked) {
    const after = await readWorkingFile(root, path)
    if (!after) return { status: 'unavailable', reason: 'unsupported' }
    if (isBinaryBlob(after)) return { status: 'unavailable', reason: 'binary' }
    if (after.length > MAX_FILE_PREVIEW_BYTES) return { status: 'unavailable', reason: 'too-large' }
    const preview = buildNewFilePreview(after.toString('utf8'))
    if (preview.lines.length > MAX_FILE_PREVIEW_LINES) {
      return { status: 'unavailable', reason: 'too-large' }
    }
    return { status: 'ok', preview }
  }

  const firstParent =
    normalized.source.kind === 'commit' ? await firstParentOf(git, normalized.source.hash) : null
  const { before, after } = await readPreviewBlobs(root, git, normalized, firstParent)

  if (!before && !after) return { status: 'unavailable', reason: 'unsupported' }
  if (before && after && isFormatOnlyChange(before, after)) {
    return { status: 'unavailable', reason: 'format-only' }
  }
  if (isBinaryBlob(before) || isBinaryBlob(after))
    return { status: 'unavailable', reason: 'binary' }
  if (
    (before?.length ?? 0) > MAX_FILE_PREVIEW_BYTES ||
    (after?.length ?? 0) > MAX_FILE_PREVIEW_BYTES
  ) {
    return { status: 'unavailable', reason: 'too-large' }
  }

  const diff = await readPreviewDiff(git, normalized, firstParent)
  if (looksLikeBinaryDiff(diff)) return { status: 'unavailable', reason: 'binary' }
  if (/^[+-]Subproject commit [0-9a-f]{7,}$/m.test(diff)) {
    return { status: 'unavailable', reason: 'unsupported' }
  }

  const preview = parseUnifiedDiff(diff)
  if (preview.lines.length > MAX_FILE_PREVIEW_LINES || diff.length > MAX_FILE_PREVIEW_BYTES * 4) {
    return { status: 'unavailable', reason: 'too-large' }
  }
  return { status: 'ok', preview }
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

export interface CheckoutBranchOptions {
  /**
   * Ask before hard-resetting an existing local branch that differs from the
   * chosen remote branch. Returning false cancels the checkout without
   * changing repository state.
   */
  confirmReset?: (prompt: ResetBranchPrompt) => Promise<boolean>
}

async function compareBranches(
  git: SimpleGit,
  localFullName: string,
  remoteFullName: string
): Promise<{ localAhead: number; remoteAhead: number }> {
  const output = await git.raw([
    'rev-list',
    '--left-right',
    '--count',
    `${localFullName}...${remoteFullName}`
  ])
  const [localAhead, remoteAhead] = output.trim().split(/\s+/).map(Number)
  if (!Number.isFinite(localAhead) || !Number.isFinite(remoteAhead)) {
    throw new RepositoryError('Could not compare the local and remote branches.')
  }
  return { localAhead, remoteAhead }
}

/**
 * Check out the branch named by `fullName` (`refs/heads/...` or
 * `refs/remotes/...`) and return a fresh snapshot of the repository.
 *
 * A remote branch creates a matching local branch with its upstream set when
 * none exists. An existing local branch that is ahead, behind, or diverged is
 * switched to only after `confirmReset` approves it: ahead/diverged branches
 * are soft-reset so their changes stay staged, and behind branches are
 * hard-reset to the remote branch.
 */
export async function checkoutBranch(
  folder: string,
  fullName: string,
  options: CheckoutBranchOptions = {}
): Promise<RepoSnapshot> {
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
        const localFullName = `${localPrefix}${localName}`
        const { localAhead, remoteAhead } = await compareBranches(git, localFullName, fullName)

        if (localAhead > 0 || remoteAhead > 0) {
          if (!options.confirmReset) {
            throw new RepositoryError(
              'This checkout needs confirmation before resetting the local branch to the remote branch.'
            )
          }
          const confirmed = await options.confirmReset({
            localName,
            remoteName: remoteBranch,
            localAhead,
            remoteAhead
          })
          if (!confirmed) return loadRepository(root)

          await git.raw(['switch', '--no-guess', '--', localName])
          if (localAhead > 0) {
            // Local commits are not on the remote yet: keep their content in
            // the index and working tree so it remains staged.
            await git.raw(['reset', '--soft', fullName])
          } else {
            // The branch is only behind: discard any local tracked changes.
            await git.raw(['reset', '--hard', fullName])
          }
        } else {
          await git.raw(['switch', '--no-guess', '--', localName])
        }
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

export type PushBranchOutcome =
  | { status: 'ok'; repo: RepoSnapshot; pushed: boolean }
  | { status: 'confirmation-required'; prompt: PushPrompt; repo: RepoSnapshot }

function gitErrorDetail(error: unknown, fallback: string): string {
  return (
    (error instanceof Error ? error.message : String(error))
      .split('\n')
      .map((line) => line.trim().replace(/^error:\s*/i, ''))
      .filter(Boolean)
      .join(' ') || fallback
  )
}

/**
 * Push the current branch to its upstream branch. The remote is fetched first
 * so a branch that has moved ahead is reported instead of rejected. When the
 * remote has commits the local branch lacks, nothing is pushed and the result
 * carries the ahead/behind counts; `options.force` then pushes the local
 * branch over the remote branch with `--force-with-lease`.
 */
export async function pushBranch(
  folder: string,
  options: { force?: boolean } = {}
): Promise<PushBranchOutcome> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)
  const force = options.force === true

  try {
    const head = await readHead(git)
    if (!head.branch) throw new RepositoryError('Check out a local branch before pushing.')
    if (!head.commit) throw new RepositoryError('There are no commits to push yet.')

    const upstream = head.upstream
    if (!upstream) {
      if (force) throw new RepositoryError('This branch has no upstream to force push to.')
      const remotes = await readRemotes(git)
      if (remotes.length === 0) {
        throw new RepositoryError('This repository has no remote to push to.')
      }
      if (remotes.length > 1) {
        throw new RepositoryError(
          `“${head.branch}” has no upstream branch. Set one before pushing.`
        )
      }
      await git.raw(['push', '--set-upstream', remotes[0], head.branch])
    } else {
      await git.raw(['fetch', upstream.remote, upstream.branch])
      const { localAhead, remoteAhead } = await compareBranches(
        git,
        `refs/heads/${head.branch}`,
        `refs/remotes/${upstream.remote}/${upstream.branch}`
      )

      if (remoteAhead > 0 && !force) {
        return {
          status: 'confirmation-required',
          prompt: {
            branch: head.branch,
            remote: upstream.remote,
            remoteBranch: upstream.branch,
            upstreamName: upstream.name,
            localAhead,
            remoteAhead,
            canFastForward: localAhead === 0
          },
          repo: await loadRepository(root)
        }
      }

      if (remoteAhead === 0 && localAhead === 0) {
        return { status: 'ok', pushed: false, repo: await loadRepository(root) }
      }

      const refspec = `${head.branch}:${upstream.branch}`
      await git.raw(
        force && remoteAhead > 0
          ? ['push', '--force-with-lease', upstream.remote, refspec]
          : ['push', upstream.remote, refspec]
      )
    }
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = gitErrorDetail(error, 'Could not push this branch.')
    if (/non-fast-forward|fetch first|\[rejected\]/i.test(detail)) {
      throw new RepositoryError(
        'Push rejected: the remote has commits you do not have. Pull or fetch first, or choose Force push.'
      )
    }
    throw new RepositoryError(detail)
  }

  return { status: 'ok', pushed: true, repo: await loadRepository(root) }
}

/**
 * Fast-forward the current branch to its upstream branch. This never creates
 * a merge commit: a diverged branch is rejected with a RepositoryError.
 */
export async function pullBranch(folder: string): Promise<RepoSnapshot> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)
  try {
    const head = await readHead(git)
    if (!head.branch || !head.upstream) {
      throw new RepositoryError('This branch has no upstream branch to fast-forward to.')
    }
    await git.raw(['pull', '--ff-only', head.upstream.remote, head.upstream.branch])
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = gitErrorDetail(error, 'Could not fast-forward this branch.')
    if (/not possible to fast-forward/i.test(detail)) {
      throw new RepositoryError(
        'The local and remote branches have diverged, so a fast-forward is not possible.'
      )
    }
    throw new RepositoryError(detail)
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
    const [head, commits, refs, workingTree, remotes] = await Promise.all([
      readHead(git),
      readCommits(git),
      readRefs(git),
      readWorkingTree(git),
      readRemotes(git)
    ])

    return {
      root,
      name: basename(root),
      revision: repositoryRevision({ head, refs, workingTree, remotes }),
      head,
      commits,
      refs,
      workingTree,
      remotes
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new RepositoryError(`Could not read this repository: ${detail}`)
  }
}

/**
 * Read only the information that can change without an explicit refresh.
 * Deliberately avoids `git log`, so the one-second live refresh does not
 * repeatedly allocate and transfer the entire commit history.
 */
export async function loadRepositoryRevision(folder: string): Promise<string> {
  const root = await resolveRepoRoot(folder)

  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)

  try {
    return repositoryRevision(await readRepositoryRevision(git))
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new RepositoryError(`Could not read this repository: ${detail}`)
  }
}

async function hasGitHead(git: SimpleGit): Promise<boolean> {
  try {
    return (await git.raw(['rev-parse', '--verify', '--quiet', 'HEAD'])).trim().length > 0
  } catch {
    return false
  }
}

/**
 * Paths whose index entries belong to one change. A rename has two entries to
 * update; a copy only owns its destination, so its source is left untouched.
 */
function stagingPaths(change: GitFileChange): string[] {
  const path = validateRepoRelativePath(change.path)
  if (change.oldPath !== null) validateRepoRelativePath(change.oldPath)

  if (change.status === 'renamed' && change.oldPath !== null && change.oldPath !== path) {
    return [change.oldPath, path]
  }
  return [path]
}

function isDiffStagingAction(action: StagingAction): action is DiffStagingAction {
  return (
    action.kind === 'stage-hunk' ||
    action.kind === 'unstage-hunk' ||
    action.kind === 'stage-line' ||
    action.kind === 'unstage-line'
  )
}

function diffSelectionFor(preview: FileDiffPreview, action: DiffStagingAction): DiffLineSelection {
  const hunk = preview.hunks.find((candidate) => candidate.id === action.hunkId)
  if (!hunk) throw new RepositoryError('The selected hunk no longer exists in this diff.')
  if (!('lineId' in action)) return { hunkId: hunk.id }

  const line = hunk.lines.find((candidate) => candidate.id === action.lineId)
  if (!line || (line.kind !== 'added' && line.kind !== 'removed')) {
    throw new RepositoryError('The selected line is not a changed line in this hunk.')
  }
  return { hunkId: hunk.id, lineIds: [line.id] }
}

/**
 * Apply a hunk or line selection to the index. The forward diff is always
 * verified against the fingerprint the renderer displayed, then reversed for
 * unstaging so only the chosen lines move back out of the index.
 */
async function runDiffStagingCommand(git: SimpleGit, action: DiffStagingAction): Promise<void> {
  const source = action.target.source
  if (source.kind !== 'working') {
    throw new RepositoryError('Only working-tree diffs can be staged or unstaged.')
  }

  const staging = action.kind === 'stage-hunk' || action.kind === 'stage-line'
  if (staging !== (source.side === 'unstaged')) {
    throw new RepositoryError('That staging action does not match this diff side.')
  }
  if (action.target.status !== 'modified') {
    throw new RepositoryError('Line and hunk staging is only available for modified text files.')
  }

  const path = validateRepoRelativePath(action.target.path)
  const oldPath =
    action.target.oldPath === null ? null : validateRepoRelativePath(action.target.oldPath)
  const target = { ...action.target, path, oldPath }

  const forwardDiff = await readPreviewDiff(git, target, null)
  const forwardPreview = parseUnifiedDiff(forwardDiff)
  if (forwardPreview.fingerprint !== action.fingerprint) {
    throw new RepositoryError('This diff changed. Reload the preview and try again.')
  }

  const selection = diffSelectionFor(forwardPreview, action)
  if (
    (action.kind === 'stage-line' || action.kind === 'unstage-line') &&
    forwardPreview.hunks
      .find((candidate) => candidate.id === action.hunkId)
      ?.lines.some((line) => line.kind === 'no-newline')
  ) {
    throw new RepositoryError(
      'Line staging is unavailable for a file without a trailing newline. Stage the whole hunk instead.'
    )
  }

  let patch: string
  if (staging) {
    patch = buildPartialPatch(forwardDiff, [selection])
  } else {
    const reverseDiff = await readPreviewDiff(git, target, null, true)
    const reversePreview = parseUnifiedDiff(reverseDiff)
    const reverseSelection = reverseDiffSelections(forwardPreview, reversePreview, selection)
    patch = buildPartialPatch(reverseDiff, reverseSelection)
  }

  const patchDir = await mkdtemp(join(tmpdir(), 'gittinggut-patch-'))
  try {
    const patchPath = join(patchDir, 'selection.patch')
    await writeFile(patchPath, patch, 'utf8')
    await git.raw(['apply', '--cached', '--recount', '--whitespace=nowarn', patchPath])
  } finally {
    await rm(patchDir, { recursive: true, force: true })
  }
}

async function runStagingCommand(git: SimpleGit, action: StagingAction): Promise<void> {
  switch (action.kind) {
    case 'stage-all':
      await git.raw(['--literal-pathspecs', 'add', '-A', '--', '.'])
      return
    case 'unstage-all':
      if (await hasGitHead(git)) {
        await git.raw(['--literal-pathspecs', 'restore', '--staged', '--source=HEAD', '--', '.'])
      } else {
        await git.raw(['rm', '--cached', '-r', '-f', '--ignore-unmatch', '--', '.'])
      }
      return
    case 'stage': {
      const paths = stagingPaths(action.change)
      await git.raw(['--literal-pathspecs', 'add', '-A', '--', ...paths])
      return
    }
    case 'unstage': {
      const paths = stagingPaths(action.change)
      if (await hasGitHead(git)) {
        await git.raw([
          '--literal-pathspecs',
          'restore',
          '--staged',
          '--source=HEAD',
          '--',
          ...paths
        ])
      } else {
        await git.raw(['rm', '--cached', '-f', '--ignore-unmatch', '--', ...paths])
      }
    }
  }
}

/**
 * Stage or unstage one change, or all changes, then return a fresh snapshot.
 * Working-tree files are never rewritten by an unstage operation.
 */
export async function applyStagingAction(
  folder: string,
  action: StagingAction
): Promise<RepoSnapshot> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const git = gitFor(root)
  try {
    if (isDiffStagingAction(action)) {
      await runDiffStagingCommand(git, action)
    } else {
      await runStagingCommand(git, action)
    }
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = (error instanceof Error ? error.message : String(error))
      .split('\n')
      .map((line) => line.trim().replace(/^error:\s*/i, ''))
      .filter(Boolean)
      .join(' ')
    const fallback = action.kind.startsWith('stage')
      ? 'Could not stage these changes.'
      : 'Could not unstage these changes.'
    throw new RepositoryError(detail || fallback)
  }

  return loadRepository(root)
}

/**
 * Create a commit from the index using the supplied message. Unstaged changes
 * are intentionally left untouched.
 */
export async function commitStagedChanges(
  folder: string,
  message: CommitMessageInput
): Promise<RepoSnapshot> {
  const root = await resolveRepoRoot(folder)
  if (!root) {
    throw new RepositoryError(
      "That folder isn't inside a Git working tree. Choose a folder that belongs to a Git repository."
    )
  }

  const summary = message.summary.trim()
  const description = message.description.trim()
  if (!summary) throw new RepositoryError('Enter a commit summary.')
  if (/[\r\n]/.test(summary)) {
    throw new RepositoryError('The commit summary must be a single line.')
  }
  if (summary.includes('\0') || description.includes('\0')) {
    throw new RepositoryError('The commit message contains invalid characters.')
  }

  const git = gitFor(root)
  let messageDir: string | null = null
  try {
    const { staged } = await readWorkingTree(git)
    if (staged.length === 0) {
      throw new RepositoryError('There are no staged changes to commit.')
    }

    messageDir = await mkdtemp(join(tmpdir(), 'gittinggut-commit-'))
    const messagePath = join(messageDir, 'COMMIT_EDITMSG')
    const contents = description ? `${summary}\n\n${description}\n` : `${summary}\n`
    await writeFile(messagePath, contents, 'utf8')
    await git.raw(['commit', '--file', messagePath, '--cleanup=whitespace'])
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    const detail = (error instanceof Error ? error.message : String(error))
      .split('\n')
      .map((line) => line.trim().replace(/^error:\s*/i, ''))
      .filter(Boolean)
      .join(' ')
    throw new RepositoryError(detail || 'Could not create this commit.')
  } finally {
    if (messageDir) await rm(messageDir, { recursive: true, force: true })
  }

  return loadRepository(root)
}
