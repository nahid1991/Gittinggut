import { useState } from 'react'
import { CircleAlert, FolderGit2, FolderOpen, GitBranch, LoaderCircle, X } from 'lucide-react'
import type {
  CommitMessageInput,
  FilePreviewTarget,
  GitRef,
  RepoSnapshot,
  SoftResetPrompt,
  StagingAction
} from '../../../shared/git'
import { hasWorkingTreeChanges } from '../lib/workingTreeSummary'
import { CommitDetails } from './CommitDetails'
import { CommitGraph } from './CommitGraph'
import { FilePreview } from './FilePreview'
import { SoftResetPromptBar } from './SoftResetPromptBar'
import { WorkingTree } from './WorkingTree'

type RightPanelState = { kind: 'working' } | { kind: 'commit'; hash: string }

interface RepoPaneProps {
  repo: RepoSnapshot
  busy: boolean
  refreshing: boolean
  checkingOutBranch: string | null
  stagingAction: StagingAction | null
  committing: boolean
  softResetPrompt: SoftResetPrompt | null
  rightPanel: RightPanelState | null
  error: string | null
  onOpenAnother: () => void
  onRefresh: () => void
  onCheckoutBranch: (gitRef: GitRef) => void
  onStageAction: (action: StagingAction) => void
  onCommitChanges: (message: CommitMessageInput) => Promise<boolean>
  onConfirmSoftReset: () => void
  onCancelSoftReset: () => void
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
  stagingAction,
  committing,
  softResetPrompt,
  rightPanel,
  error,
  onOpenAnother,
  onRefresh,
  onCheckoutBranch,
  onStageAction,
  onCommitChanges,
  onConfirmSoftReset,
  onCancelSoftReset,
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
  const stagingBusy = stagingAction !== null
  const softResetOpen = softResetPrompt !== null
  const [previewState, setPreviewState] = useState<{
    contextKey: string
    target: FilePreviewTarget
  } | null>(null)
  const contextKey =
    rightPanel && (rightPanel.kind === 'working' || selectedCommit)
      ? `${repo.root}\u0000${rightPanel.kind === 'working' ? 'working' : rightPanel.hash}`
      : null

  let previewTarget: FilePreviewTarget | null = null
  if (previewState && previewState.contextKey === contextKey) {
    const target = previewState.target
    if (target.source.kind === 'working') {
      const changes =
        target.source.side === 'staged' ? repo.workingTree.staged : repo.workingTree.unstaged
      const change = changes.find((candidate) => candidate.path === target.path)
      if (change) {
        previewTarget = { ...target, oldPath: change.oldPath, status: change.status }
      }
    } else {
      previewTarget = target
    }
  }

  const openPreview = (target: FilePreviewTarget): void => {
    if (contextKey) setPreviewState({ contextKey, target })
  }
  const clearPreview = (): void => setPreviewState(null)
  const handleToggleCommit = (hash: string): void => {
    clearPreview()
    onToggleCommit(hash)
  }
  const handleToggleWorkingChanges = (): void => {
    clearPreview()
    onToggleWorkingChanges()
  }
  const handleCloseRightPanel = (): void => {
    clearPreview()
    onCloseRightPanel()
  }
  const handleStageAction = (action: StagingAction): void => {
    clearPreview()
    onStageAction(action)
  }
  const selectedCommitPath = previewTarget?.source.kind === 'commit' ? previewTarget.path : null
  const selectedWorkingFile = previewTarget?.source.kind === 'working' ? previewTarget : null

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
            disabled={
              busy || checkingOutBranch !== null || stagingBusy || committing || softResetOpen
            }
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

      {softResetPrompt && (
        <SoftResetPromptBar
          prompt={softResetPrompt}
          busy={checkingOutBranch !== null}
          onConfirm={onConfirmSoftReset}
          onCancel={onCancelSoftReset}
        />
      )}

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
        <div className="repo-main">
          <div className="repo-main__content" inert={previewTarget ? true : undefined}>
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
                    onClick={handleToggleWorkingChanges}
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
                branchActionsDisabled={
                  busy ||
                  refreshing ||
                  checkingOutBranch !== null ||
                  stagingBusy ||
                  committing ||
                  softResetOpen
                }
                onCheckoutBranch={onCheckoutBranch}
                selectedCommitHash={selectedCommit?.hash ?? null}
                onToggleCommit={handleToggleCommit}
                workingChangesSelected={workingChangesOpen}
                onToggleWorkingChanges={handleToggleWorkingChanges}
              />
            )}
          </div>

          {previewTarget && (
            <FilePreview
              repoRoot={repo.root}
              target={previewTarget}
              revision={repo}
              actionsDisabled={busy || refreshing || checkingOutBranch !== null || stagingBusy}
              onStageAction={onStageAction}
              onBack={clearPreview}
            />
          )}
        </div>

        {selectedCommit && (
          <CommitDetails
            key={selectedCommit.hash}
            commit={selectedCommit}
            repoRoot={repo.root}
            onClose={handleCloseRightPanel}
            onPreviewFile={openPreview}
            selectedPath={selectedCommitPath}
          />
        )}

        <WorkingTree
          key={`working-tree:${repo.root}`}
          repo={repo}
          busy={busy || checkingOutBranch !== null}
          refreshing={refreshing}
          stagingAction={stagingAction}
          committing={committing}
          onRefresh={onRefresh}
          onClose={handleCloseRightPanel}
          onPreviewFile={openPreview}
          onStageAction={handleStageAction}
          onCommitChanges={onCommitChanges}
          selectedPreview={selectedWorkingFile}
          hidden={!workingChangesOpen}
        />
      </div>
    </div>
  )
}
