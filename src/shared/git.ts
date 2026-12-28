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
  subject: string
}

export interface GitHead {
  /** Current branch name; null when HEAD is detached (or unborn and detached isn't possible). */
  branch: string | null
  /** Commit HEAD points at; null for an unborn branch (empty repository). */
  commit: string | null
  detached: boolean
}

export interface RepoSnapshot {
  /** Absolute path to the working tree root. */
  root: string
  /** Basename of the working tree root. */
  name: string
  head: GitHead
  /** All commits reachable from any ref, newest first (topological order). */
  commits: GitCommit[]
  /** Local branches, remote branches and tags. */
  refs: GitRef[]
}

export type OpenRepositoryResult =
  | { status: 'ok'; repo: RepoSnapshot }
  | { status: 'canceled' }
  | { status: 'error'; message: string }

export const OPEN_REPOSITORY_CHANNEL = 'repo:open'

/** API exposed to the renderer by the preload script. */
export interface RendererApi {
  openRepository: () => Promise<OpenRepositoryResult>
}
