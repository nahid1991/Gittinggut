import { useState } from 'react'
import {
  ArrowUpFromLine,
  CircleAlert,
  FolderGit2,
  FolderOpen,
  GitBranch,
  LoaderCircle,
  X
} from 'lucide-react'
import type {
  CommitMessageInput,
  FilePreviewTarget,
  GitRef,
  PushPrompt,
  RepoSnapshot,
  SoftResetPrompt,
  StagingAction
} from '../../../shared/git'
import { hasWorkingTreeChanges } from '../lib/workingTreeSummary'
import { CommitDetails } from './CommitDetails'
import { CommitGraph } from './CommitGraph'
import { FilePreview } from './FilePreview'
import { PushPromptDialog } from './PushPromptDialog'
import { SoftResetDialog } from './SoftResetDialog'
import { WorkingTree } from './WorkingTree'

type RightPanelState = { kind: 'working' } | { kind: 'commit'; hash: string }

interface RepoPaneProps {
  repo: RepoSnapshot
  busy: boolean
  refreshing: boolean
  checkingOutBranch: string | null
  stagingAction: StagingAction | null
  committing: boolean
  pushing: boolean
  pulling: boolean
  softResetPrompt: SoftResetPrompt | null
  pushPrompt: PushPrompt | null
  pushPromptError: string | null
  rightPanel: RightPanelState | null
  error: string | null
  onOpenAnother: () => void
  onRefresh: () => void
  onCheckoutBranch: (gitRef: GitRef) => void
  onStageAction: (action: StagingAction) => void
  onCommitChanges: (message: CommitMessageInput) => Promise<boolean>
  onConfirmSoftReset: () => void
  onCancelSoftReset: () => void
  onPush: () => void
  onFastForward: () => void
  onForcePush: () => void
  onCancelPushPrompt: () => void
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
  pushing,
  pulling,
  softResetPrompt,
  pushPrompt,
  pushPromptError,
  rightPanel,
  error,
  onOpenAnother,
  onRefresh,
  onCheckoutBranch,
  onStageAction,
  onCommitChanges,
  onConfirmSoftReset,
  onCancelSoftReset,
  onPush,
  onFastForward,
  onForcePush,
  onCancelPushPrompt,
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
  const pushBranchName = repo.head.branch
  const pushUpstream = repo.head.upstream
  const soleRemote = repo.remotes.length === 1 ? repo.remotes[0] : null
  const pushTarget =
    pushUpstream?.name ?? (pushBranchName && soleRemote ? `${soleRemote}/${pushBranchName}` : null)
  let pushUnavailable: string | null = null
  if (!pushBranchName) pushUnavailable = 'Check out a local branch to push'
  else if (!repo.head.commit) pushUnavailable = 'There are no commits to push yet'
  else if (!pushUpstream && repo.remotes.length === 0) pushUnavailable = 'No remote is configured'
  else if (!pushUpstream && repo.remotes.length > 1) {
    pushUnavailable = `“${pushBranchName}” has no upstream branch`
  }
  const pushTitle = pushUnavailable ?? `Push ${pushBranchName} to ${pushTarget}`
  const pushDisabled =
    pushUnavailable !== null ||
    pushing ||
    pulling ||
    busy ||
    refreshing ||
    checkingOutBranch !== null ||
    stagingBusy ||
    committing ||
    softResetOpen ||
    pushPrompt !== null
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
          <div className="repo-toolbar" role="toolbar" aria-label="Repository actions">
            <button
              type="button"
              className="repo-tool"
              onClick={onPush}
              disabled={pushDisabled}
              title={pushTitle}
              aria-label={pushTitle}
            >
              <span className="repo-tool__label">{pushing ? 'Pushing…' : 'Push'}</span>
              {pushing ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <ArrowUpFromLine size={16} aria-hidden="true" />
              )}
            </button>
          </div>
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
              busy ||
              pushing ||
              pulling ||
              checkingOutBranch !== null ||
              stagingBusy ||
              committing ||
              softResetOpen ||
              pushPrompt !== null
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
                  pushing ||
                  pulling ||
                  softResetOpen ||
                  pushPrompt !== null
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
              actionsDisabled={
                busy ||
                refreshing ||
                checkingOutBranch !== null ||
                stagingBusy ||
                pushing ||
                pulling
              }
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
          busy={busy || checkingOutBranch !== null || pushing || pulling}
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

      {softResetPrompt && (
        <SoftResetDialog
          prompt={softResetPrompt}
          busy={checkingOutBranch !== null}
          onConfirm={onConfirmSoftReset}
          onCancel={onCancelSoftReset}
        />
      )}

      {pushPrompt && (
        <PushPromptDialog
          prompt={pushPrompt}
          pushing={pushing}
          pulling={pulling}
          error={pushPromptError}
          onFastForward={onFastForward}
          onForcePush={onForcePush}
          onCancel={onCancelPushPrompt}
        />
      )}
    </div>
  )
}
