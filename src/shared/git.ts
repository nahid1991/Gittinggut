export type GitRefKind = 'local' | 'remote' | 'tag'

export interface GitRef {
  /** Short display name, e.g. `main`, `origin/main` or `v1.0.0`. */
  name: string
  /** Full ref name, e.g. `refs/heads/main`. */
  fullName: string
  kind: GitRefKind
  /** The commit the ref resolves to (annotated tags are peeled). */
  commit: string
  /** True for the local branch HEAD currently points at. */
  isHead: boolean
}

export interface GitCommit {
  hash: string
  parents: string[]
  authorName: string
  authorEmail: string
  /** Unix timestamp, seconds. */
  authorTime: number
  committerName: string
  committerEmail: string
  /** Unix timestamp, seconds. */
  committerTime: number
  subject: string
  /** Message body after the subject line (empty when the commit is one line). */
  body: string
}

export interface GitHead {
  /** Current branch name; null when HEAD is detached (or unborn and detached isn't possible). */
  branch: string | null
  /** Commit HEAD points at; null for an unborn branch (empty repository). */
  commit: string | null
  detached: boolean
  /** Configured upstream branch of the current branch, when there is one. */
  upstream: GitUpstream | null
}

/** The branch an upstream local branch pushes to and pulls from. */
export interface GitUpstream {
  /** Short remote-tracking ref name, e.g. `origin/main`. */
  name: string
  /** Remote name, e.g. `origin`. */
  remote: string
  /** Branch name on the remote, e.g. `main`. */
  branch: string
}

/**
 * How a file differs between two points in Git. `untracked` only exists in the
 * unstaged list and `conflicted` marks a path with unresolved merge conflicts.
 */
export type GitFileStatus =
  | 'added'
  | 'modified'
  | 'deleted'
  | 'renamed'
  | 'copied'
  | 'typechange'
  | 'untracked'
  | 'conflicted'

export interface GitFileChange {
  /** Path relative to the repository root, exactly as Git reports it. */
  path: string
  /** Previous path for a rename or copy; null for every other status. */
  oldPath: string | null
  status: GitFileStatus
}

export interface GitWorkingTree {
  /** Changes in the index, i.e. what the next commit would include. */
  staged: GitFileChange[]
  /** Changes in the working tree that have not been staged yet. */
  unstaged: GitFileChange[]
}

export interface RepoSnapshot {
  /** Absolute path to the working tree root. */
  root: string
  /** Basename of the working tree root. */
  name: string
  /**
   * Cheap fingerprint of everything except the commit list. Live refresh uses
   * it to skip reloading the full history when nothing has changed.
   */
  revision: string
  head: GitHead
  /** All commits reachable from any ref, newest first (topological order). */
  commits: GitCommit[]
  /** Local branches, remote branches and tags. */
  refs: GitRef[]
  /** Staged and unstaged file changes, read from `git status`. */
  workingTree: GitWorkingTree
  /** Names of the configured remotes, e.g. `['origin']`. */
  remotes: string[]
}

export type OpenRepositoryResult =
  | { status: 'ok'; repo: RepoSnapshot }
  | { status: 'canceled' }
  | { status: 'error'; message: string }

export type RefreshRepositoryResult =
  { status: 'ok'; repo: RepoSnapshot } | { status: 'error'; message: string }

export type StagingAction =
  | { kind: 'stage'; change: GitFileChange }
  | { kind: 'unstage'; change: GitFileChange }
  | { kind: 'stage-all' }
  | { kind: 'unstage-all' }
  | DiffStagingAction

export type DiffStagingAction =
  | {
      kind: 'stage-hunk' | 'unstage-hunk'
      target: FilePreviewTarget
      hunkId: string
      fingerprint: string
    }
  | {
      kind: 'stage-line' | 'unstage-line'
      target: FilePreviewTarget
      hunkId: string
      lineId: string
      fingerprint: string
    }

export type StagingResult =
  { status: 'ok'; repo: RepoSnapshot } | { status: 'error'; message: string }

export interface CommitMessageInput {
  summary: string
  description: string
}

export type CommitChangesResult =
  { status: 'ok'; repo: RepoSnapshot } | { status: 'error'; message: string }

export type RepositoryRevisionResult =
  { status: 'ok'; revision: string } | { status: 'error'; message: string }

/** Details shown before an existing local branch is hard-reset to its remote-tracking ref. */
export interface ResetBranchPrompt {
  localName: string
  remoteName: string
  /** Commits reachable from the local branch but not from the remote branch. */
  localAhead: number
  /** Commits reachable from the remote branch but not from the local branch. */
  remoteAhead: number
}

export type CheckoutBranchResult =
  | { status: 'ok'; repo: RepoSnapshot }
  | { status: 'confirmation-required'; prompt: ResetBranchPrompt }
  | { status: 'error'; message: string }

/** Details shown when the remote branch has commits the local branch lacks. */
export interface PushPrompt {
  /** Local branch being pushed, e.g. `main`. */
  branch: string
  /** Remote name, e.g. `origin`. */
  remote: string
  /** Branch name on the remote, e.g. `main`. */
  remoteBranch: string
  /** Remote-tracking ref, e.g. `origin/main`. */
  upstreamName: string
  /** Commits reachable from the local branch but not from the remote branch. */
  localAhead: number
  /** Commits reachable from the remote branch but not from the local branch. */
  remoteAhead: number
  /** True when the local branch has no commits the remote lacks. */
  canFastForward: boolean
}

export type PushResult =
  | {
      status: 'ok'
      repo: RepoSnapshot
      /** False when the branch was already up to date and nothing was sent. */
      pushed: boolean
    }
  | { status: 'confirmation-required'; prompt: PushPrompt; repo: RepoSnapshot }
  | { status: 'error'; message: string }

export type PullResult = { status: 'ok'; repo: RepoSnapshot } | { status: 'error'; message: string }

export type CommitFilesResult =
  { status: 'ok'; files: GitFileChange[] } | { status: 'error'; message: string }

export type FilePreviewSource =
  { kind: 'commit'; hash: string } | { kind: 'working'; side: 'staged' | 'unstaged' }

export interface FilePreviewTarget {
  source: FilePreviewSource
  path: string
  oldPath: string | null
  status: GitFileStatus
}

export type FilePreviewLineKind = 'context' | 'added' | 'removed' | 'hunk' | 'meta'

export interface FilePreviewLine {
  kind: FilePreviewLineKind
  /** Line content without the leading +, -, or space marker. */
  text: string
  oldLine: number | null
  newLine: number | null
}

export interface FileDiffPreview {
  lines: FilePreviewLine[]
  hunks: FileDiffHunk[]
  headerLines: string[]
  additions: number
  deletions: number
  /** Hash of the raw diff this preview was built from. */
  fingerprint: string
}

export type FileDiffLineKind = 'context' | 'added' | 'removed' | 'no-newline'

export interface FileDiffLine {
  id: string
  kind: FileDiffLineKind
  text: string
  oldLine: number | null
  newLine: number | null
}

export interface FileDiffHunk {
  id: string
  header: string
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  lines: FileDiffLine[]
}

export type FilePreviewUnavailableReason = 'binary' | 'format-only' | 'too-large' | 'unsupported'

export type FilePreviewResult =
  | { status: 'ok'; preview: FileDiffPreview }
  | { status: 'unavailable'; reason: FilePreviewUnavailableReason }
  | { status: 'error'; message: string }

export const OPEN_REPOSITORY_CHANNEL = 'repo:open'
export const REFRESH_REPOSITORY_CHANNEL = 'repo:refresh'
export const REPOSITORY_REVISION_CHANNEL = 'repo:revision'
export const STAGING_CHANNEL = 'repo:staging'
export const COMMIT_CHANGES_CHANNEL = 'repo:commit-changes'
export const CHECKOUT_BRANCH_CHANNEL = 'branch:checkout'
export const PUSH_CHANNEL = 'repo:push'
export const PULL_CHANNEL = 'repo:pull'
export const COMMIT_FILES_CHANNEL = 'repo:commit-files'
export const FILE_PREVIEW_CHANNEL = 'repo:file-preview'

/** API exposed to the renderer by the preload script. */
export interface RendererApi {
  openRepository: () => Promise<OpenRepositoryResult>
  /** Re-read the repository whose working tree root is `root` (a plain path from `repo.root`). */
  refreshRepository: (root: string) => Promise<RefreshRepositoryResult>
  /**
   * Read a cheap fingerprint of the current HEAD, refs and working tree. Used
   * by live refresh so an unchanged repository never sends its full history.
   */
  repositoryRevision: (root: string) => Promise<RepositoryRevisionResult>
  /**
   * Stage or unstage one file, or every changed file. Returns a fresh snapshot
   * so the working-tree lists stay authoritative.
   */
  stageChanges: (root: string, action: StagingAction) => Promise<StagingResult>
  /**
   * Commit everything currently in the index with a summary and optional
   * description. Returns the repository after the new commit exists.
   */
  commitChanges: (root: string, message: CommitMessageInput) => Promise<CommitChangesResult>
  /**
   * Push the current branch to its upstream branch. When the remote branch
   * has commits the local branch lacks, nothing is pushed and the result is
   * `confirmation-required` with the ahead/behind counts. Pass `force: true`
   * only after the user has chosen to overwrite the remote branch.
   */
  push: (root: string, options?: { force?: boolean }) => Promise<PushResult>
  /**
   * Fast-forward the current branch to its upstream branch. Never creates a
   * merge commit; a diverged branch is rejected with an error message.
   */
  pull: (root: string) => Promise<PullResult>
  /**
   * Check out a local or remote branch by its full ref name — for example
   * `refs/heads/main` or `refs/remotes/origin/feature`. A remote branch creates
   * a local tracking branch when none exists. An existing same-name local
   * branch that is ahead, behind, or diverged returns `confirmation-required`;
   * after approval it is switched to and hard-reset to the remote branch.
   * Pass `confirmed` only after the prompt returned by `confirmation-required`
   * has been approved by the user. Returns a fresh snapshot.
   */
  checkoutBranch: (
    root: string,
    fullName: string,
    confirmed?: boolean
  ) => Promise<CheckoutBranchResult>
  /**
   * Files changed by one commit, relative to its first parent (or the empty
   * tree for a root commit). Read-only.
   */
  commitFiles: (root: string, hash: string) => Promise<CommitFilesResult>
  /**
   * Text diff for one file from a commit or from one side of the working tree.
   * Binary, format-only and oversized changes return an explicit unavailable result.
   */
  filePreview: (root: string, target: FilePreviewTarget) => Promise<FilePreviewResult>
}
