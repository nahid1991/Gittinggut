import { CircleAlert, FolderGit2, FolderOpen, GitBranch, LoaderCircle, X } from 'lucide-react'
import type { GitRef, RepoSnapshot } from '../../../shared/git'
import { hasWorkingTreeChanges } from '../lib/workingTreeSummary'
import { CommitDetails } from './CommitDetails'
import { CommitGraph } from './CommitGraph'
import { WorkingTree } from './WorkingTree'

type RightPanelState = { kind: 'working' } | { kind: 'commit'; hash: string }

interface RepoPaneProps {
  repo: RepoSnapshot
  busy: boolean
  refreshing: boolean
  checkingOutBranch: string | null
  rightPanel: RightPanelState | null
  error: string | null
  onOpenAnother: () => void
  onRefresh: () => void
  onCheckoutBranch: (gitRef: GitRef) => void
  onToggleCommit: (hash: string) => void
  onToggleWorkingChanges: () => void
  onCloseRightPanel: () => void
  onDismissError: () => void
}

export function RepoPane({
  repo,
  busy,
  refreshing,
  checkingOutBranch,
  rightPanel,
  error,
  onOpenAnother,
  onRefresh,
  onCheckoutBranch,
  onToggleCommit,
  onToggleWorkingChanges,
  onCloseRightPanel,
  onDismissError
}: RepoPaneProps): React.JSX.Element {
  const headLabel =
    repo.head.branch ?? (repo.head.commit ? `detached at ${repo.head.commit.slice(0, 7)}` : null)
  const selectedCommit =
    rightPanel?.kind === 'commit'
      ? (repo.commits.find((commit) => commit.hash === rightPanel.hash) ?? null)
      : null
  const workingChangesOpen = rightPanel?.kind === 'working'
  const hasWorkingChanges = hasWorkingTreeChanges(repo.workingTree)

  return (
    <div className="app">
      <header className="repo-bar">
        <div className="repo-bar__title">
          <FolderGit2 size={16} className="repo-bar__icon" aria-hidden="true" />
          <span className="repo-bar__name">{repo.name}</span>
          <span className="repo-bar__path" title={repo.root}>
            {repo.root}
          </span>
        </div>

        <div className="repo-bar__actions">
          {headLabel && (
            <span className="repo-bar__head" title="Current HEAD">
              <GitBranch size={12} aria-hidden="true" />
              {headLabel}
            </span>
          )}
          <button
            type="button"
            className="ghost-button"
            onClick={onOpenAnother}
            disabled={busy}
            title="Open a different Git repository"
          >
            {busy ? (
              <LoaderCircle size={14} className="spin" aria-hidden="true" />
            ) : (
              <FolderOpen size={14} aria-hidden="true" />
            )}
            {busy ? 'Opening…' : 'Open another…'}
          </button>
        </div>
      </header>

      {error && (
        <div className="error-banner error-banner--inline" role="alert">
          <CircleAlert size={15} aria-hidden="true" />
          <span>{error}</span>
          <button
            type="button"
            className="error-banner__close"
            onClick={onDismissError}
            aria-label="Dismiss error"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="repo-body">
        {repo.commits.length === 0 ? (
          <div className="empty-repo">
            <div className="empty-repo__icon">
              <FolderGit2 size={32} strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h2>No commits yet</h2>
            <p>This repository has no commits, so there is no history to show.</p>
            {repo.head.branch && (
              <p className="empty-repo__branch">
                <GitBranch size={12} aria-hidden="true" />
                {repo.head.branch}
              </p>
            )}
            {hasWorkingChanges && (
              <button
                type="button"
                className="ghost-button empty-repo__changes"
                aria-pressed={workingChangesOpen}
                onClick={onToggleWorkingChanges}
              >
                {workingChangesOpen ? 'Hide working changes' : 'View working changes'}
              </button>
            )}
          </div>
        ) : (
          <CommitGraph
            key={repo.root}
            repo={repo}
            checkingOutBranch={checkingOutBranch}
            branchActionsDisabled={busy || refreshing || checkingOutBranch !== null}
            onCheckoutBranch={onCheckoutBranch}
            selectedCommitHash={selectedCommit?.hash ?? null}
            onToggleCommit={onToggleCommit}
            workingChangesSelected={workingChangesOpen}
            onToggleWorkingChanges={onToggleWorkingChanges}
          />
        )}

        {selectedCommit && (
          <CommitDetails commit={selectedCommit} repoRoot={repo.root} onClose={onCloseRightPanel} />
        )}

        <WorkingTree
          key={`working-tree:${repo.root}`}
          repo={repo}
          busy={busy || checkingOutBranch !== null}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onClose={onCloseRightPanel}
          hidden={!workingChangesOpen}
        />
      </div>
    </div>
  )
}
