import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, FolderGit2, FolderOpen, LoaderCircle } from 'lucide-react'
import type {
  CommitMessageInput,
  GitRef,
  PushPrompt,
  RepoSnapshot,
  SoftResetPrompt,
  StagingAction
} from '../../shared/git'
import { RepoPane } from './components/RepoPane'
import { ToastStack } from './components/ToastStack'
import { useToasts } from './lib/useToasts'
import { hasWorkingTreeChanges } from './lib/workingTreeSummary'

type RightPanelState = { kind: 'working' } | { kind: 'commit'; hash: string }
interface PendingSoftReset {
  gitRef: GitRef
  prompt: SoftResetPrompt
}

const LIVE_REFRESH_MS = 1000

/** Drop a panel selection that no longer exists after a snapshot refresh. */
function retainValidPanel(
  current: RightPanelState | null,
  repo: RepoSnapshot
): RightPanelState | null {
  if (!current) return null
  if (current.kind === 'commit') {
    return repo.commits.some((commit) => commit.hash === current.hash) ? current : null
  }
  return hasWorkingTreeChanges(repo.workingTree) ? current : null
}

export default function App(): React.JSX.Element {
  const [repo, setRepo] = useState<RepoSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [checkingOutBranch, setCheckingOutBranch] = useState<string | null>(null)
  const [stagingAction, setStagingAction] = useState<StagingAction | null>(null)
  const [committing, setCommitting] = useState(false)
  const [pushing, setPushing] = useState(false)
  const [pulling, setPulling] = useState(false)
  const [pushPrompt, setPushPrompt] = useState<PushPrompt | null>(null)
  const [pushPromptError, setPushPromptError] = useState<string | null>(null)
  const [softResetRequest, setSoftResetRequest] = useState<PendingSoftReset | null>(null)
  const [rightPanel, setRightPanel] = useState<RightPanelState | null>(null)
  const snapshotVersionRef = useRef(0)
  const { toasts, notify: notifyToast, dismiss: dismissToast } = useToasts()

  const openRepository = useCallback(async (): Promise<void> => {
    if (
      busy ||
      checkingOutBranch !== null ||
      stagingAction !== null ||
      committing ||
      pushing ||
      pulling ||
      pushPrompt !== null
    ) {
      return
    }
    setBusy(true)
    setError(null)

    try {
      const result = await window.api.openRepository()

      if (result.status === 'ok') {
        snapshotVersionRef.current += 1
        setRepo(result.repo)
        setRightPanel(null)
        setSoftResetRequest(null)
        setPushPrompt(null)
        setPushPromptError(null)
      } else if (result.status === 'error') {
        setError(result.message)
      }
      // 'canceled' leaves the current screen untouched.
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }, [busy, checkingOutBranch, stagingAction, committing, pushing, pulling, pushPrompt])

  const refreshRepository = useCallback(async (): Promise<void> => {
    if (
      !repo ||
      refreshing ||
      checkingOutBranch !== null ||
      stagingAction !== null ||
      committing ||
      pushing ||
      pulling ||
      pushPrompt !== null
    ) {
      return
    }
    const root = repo.root
    setRefreshing(true)
    setError(null)

    try {
      const result = await window.api.refreshRepository(root)

      if (result.status === 'ok') {
        // Ignore a late reply if a different repository was opened meanwhile.
        snapshotVersionRef.current += 1
        setRepo((current) =>
          current && current.root === result.repo.root && current.revision !== result.repo.revision
            ? result.repo
            : current
        )
        setRightPanel((current) => retainValidPanel(current, result.repo))
      } else {
        setError(result.message)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setRefreshing(false)
    }
  }, [repo, refreshing, checkingOutBranch, stagingAction, committing, pushing, pulling, pushPrompt])

  const checkoutBranch = useCallback(
    async (gitRef: GitRef, confirmed = false): Promise<void> => {
      if (
        !repo ||
        checkingOutBranch !== null ||
        stagingAction !== null ||
        committing ||
        pushing ||
        pulling ||
        pushPrompt !== null
      ) {
        return
      }
      if (softResetRequest !== null && !confirmed) return
      const root = repo.root
      setCheckingOutBranch(gitRef.fullName)
      setError(null)

      try {
        const result = await window.api.checkoutBranch(root, gitRef.fullName, confirmed)

        if (result.status === 'ok') {
          // Ignore a late reply if a different repository was opened meanwhile.
          snapshotVersionRef.current += 1
          setRepo((current) =>
            current && current.root === result.repo.root ? result.repo : current
          )
          setRightPanel((current) => retainValidPanel(current, result.repo))
          setSoftResetRequest(null)
        } else if (result.status === 'confirmation-required') {
          setSoftResetRequest({ gitRef, prompt: result.prompt })
        } else {
          setError(result.message)
          setSoftResetRequest(null)
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
        setSoftResetRequest(null)
      } finally {
        setCheckingOutBranch(null)
      }
    },
    [
      repo,
      checkingOutBranch,
      stagingAction,
      committing,
      softResetRequest,
      pushing,
      pulling,
      pushPrompt
    ]
  )

  const changeStaging = useCallback(
    async (action: StagingAction): Promise<void> => {
      if (
        !repo ||
        busy ||
        refreshing ||
        checkingOutBranch !== null ||
        stagingAction !== null ||
        committing ||
        pushing ||
        pulling ||
        pushPrompt !== null
      )
        return
      const root = repo.root
      setStagingAction(action)
      setError(null)
      // Invalidate a live-refresh probe that started before this action.
      snapshotVersionRef.current += 1

      try {
        const result = await window.api.stageChanges(root, action)

        if (result.status === 'ok') {
          snapshotVersionRef.current += 1
          setRepo((current) =>
            current && current.root === result.repo.root ? result.repo : current
          )
          setRightPanel((current) => retainValidPanel(current, result.repo))
        } else {
          setError(result.message)
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        setStagingAction(null)
      }
    },
    [
      repo,
      busy,
      refreshing,
      checkingOutBranch,
      stagingAction,
      committing,
      pushing,
      pulling,
      pushPrompt
    ]
  )

  const createCommit = useCallback(
    async (message: CommitMessageInput): Promise<boolean> => {
      if (
        !repo ||
        busy ||
        refreshing ||
        checkingOutBranch !== null ||
        stagingAction !== null ||
        committing ||
        pushing ||
        pulling ||
        pushPrompt !== null
      ) {
        return false
      }

      const root = repo.root
      setCommitting(true)
      setError(null)
      snapshotVersionRef.current += 1

      try {
        const result = await window.api.commitChanges(root, message)
        if (result.status === 'ok') {
          snapshotVersionRef.current += 1
          setRepo((current) =>
            current && current.root === result.repo.root ? result.repo : current
          )
          setRightPanel((current) => retainValidPanel(current, result.repo))
          return true
        }
        setError(result.message)
        return false
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
        return false
      } finally {
        setCommitting(false)
      }
    },
    [
      repo,
      busy,
      refreshing,
      checkingOutBranch,
      stagingAction,
      committing,
      pushing,
      pulling,
      pushPrompt
    ]
  )

  const pushCurrentBranch = useCallback(
    async (force = false): Promise<void> => {
      if (
        !repo ||
        busy ||
        refreshing ||
        checkingOutBranch !== null ||
        stagingAction !== null ||
        committing ||
        pushing ||
        pulling ||
        softResetRequest !== null ||
        (!force && pushPrompt !== null)
      ) {
        return
      }

      const root = repo.root
      setPushing(true)
      setError(null)
      setPushPromptError(null)
      // Invalidate a live-refresh probe that started before this action.
      snapshotVersionRef.current += 1

      try {
        const result = await window.api.push(root, force ? { force: true } : undefined)

        if (result.status === 'ok') {
          const branchLabel = result.repo.head.branch ?? 'The current branch'
          const upstreamLabel = result.repo.head.upstream?.name ?? 'the remote'
          notifyToast(
            'success',
            result.pushed
              ? `${force ? 'Force pushed' : 'Pushed'} ${branchLabel} to ${upstreamLabel}`
              : `${branchLabel} is already up to date with ${upstreamLabel}`
          )
          snapshotVersionRef.current += 1
          setRepo((current) =>
            current && current.root === result.repo.root ? result.repo : current
          )
          setRightPanel((current) => retainValidPanel(current, result.repo))
          setPushPrompt(null)
          setPushPromptError(null)
          return
        }

        if (result.status === 'confirmation-required') {
          // The fetch inside push may have moved remote-tracking refs.
          snapshotVersionRef.current += 1
          setRepo((current) =>
            current && current.root === result.repo.root ? result.repo : current
          )
          setRightPanel((current) => retainValidPanel(current, result.repo))
          setPushPrompt(result.prompt)
          setPushPromptError(null)
          return
        }

        if (force) setPushPromptError(result.message)
        notifyToast('error', result.message)
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause)
        if (force) setPushPromptError(message)
        notifyToast('error', message)
      } finally {
        setPushing(false)
      }
    },
    [
      repo,
      busy,
      refreshing,
      checkingOutBranch,
      stagingAction,
      committing,
      pushing,
      pulling,
      pushPrompt,
      softResetRequest,
      notifyToast
    ]
  )

  const fastForwardFromPrompt = useCallback(async (): Promise<void> => {
    if (
      !repo ||
      pushing ||
      pulling ||
      busy ||
      refreshing ||
      checkingOutBranch !== null ||
      stagingAction !== null ||
      committing
    ) {
      return
    }

    const root = repo.root
    setPulling(true)
    setError(null)
    setPushPromptError(null)
    snapshotVersionRef.current += 1

    try {
      const result = await window.api.pull(root)
      if (result.status === 'ok') {
        const branchLabel = result.repo.head.branch ?? 'The current branch'
        const upstreamLabel = result.repo.head.upstream?.name ?? 'the remote'
        notifyToast('success', `Fast-forwarded ${branchLabel} to ${upstreamLabel}`)
        snapshotVersionRef.current += 1
        setRepo((current) => (current && current.root === result.repo.root ? result.repo : current))
        setRightPanel((current) => retainValidPanel(current, result.repo))
        setPushPrompt(null)
        setPushPromptError(null)
        return
      }
      setPushPromptError(result.message)
      notifyToast('error', result.message)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      setPushPromptError(message)
      notifyToast('error', message)
    } finally {
      setPulling(false)
    }
  }, [
    repo,
    pushing,
    pulling,
    busy,
    refreshing,
    checkingOutBranch,
    stagingAction,
    committing,
    notifyToast
  ])

  const cancelPushPrompt = useCallback((): void => {
    if (pushing || pulling) return
    setPushPrompt(null)
    setPushPromptError(null)
  }, [pushing, pulling])

  const toggleCommit = useCallback((hash: string): void => {
    setRightPanel((current) =>
      current?.kind === 'commit' && current.hash === hash ? null : { kind: 'commit', hash }
    )
  }, [])

  const toggleWorkingChanges = useCallback((): void => {
    setRightPanel((current) => (current?.kind === 'working' ? null : { kind: 'working' }))
  }, [])

  const closeRightPanel = useCallback((): void => setRightPanel(null), [])

  useEffect(() => {
    document.title = repo ? `${repo.name} — Gittinggut` : 'Gittinggut'
  }, [repo])

  const repoRoot = repo?.root ?? null
  const repoRevision = repo?.revision ?? null
  const stagingBusy = stagingAction !== null

  // Keep the view live: external Git operations (reset, commit, checkout,
  // staging, edits) change the snapshot without anyone pressing refresh.
  useEffect(() => {
    if (
      !repoRoot ||
      repoRevision === null ||
      stagingBusy ||
      committing ||
      pushing ||
      pulling ||
      pushPrompt !== null
    ) {
      return
    }

    let cancelled = false
    let inFlight = false

    const checkForChanges = async (): Promise<void> => {
      if (
        cancelled ||
        inFlight ||
        stagingBusy ||
        committing ||
        pushing ||
        pulling ||
        pushPrompt !== null ||
        document.visibilityState === 'hidden'
      )
        return
      inFlight = true
      const versionAtStart = snapshotVersionRef.current

      try {
        // First ask only for a cheap fingerprint (HEAD, refs and working tree).
        // In particular this does not run `git log` over the whole history.
        const probe = await window.api.repositoryRevision(repoRoot)
        if (cancelled || probe.status !== 'ok' || probe.revision === repoRevision) return
        if (versionAtStart !== snapshotVersionRef.current) return

        const result = await window.api.refreshRepository(repoRoot)
        if (cancelled || result.status !== 'ok') return
        // A manual refresh or a checkout finished while this poll was in flight.
        if (versionAtStart !== snapshotVersionRef.current) return

        snapshotVersionRef.current += 1
        setRepo((current) => (current && current.root === repoRoot ? result.repo : current))
        setRightPanel((current) => retainValidPanel(current, result.repo))
      } catch {
        // Auto-refresh is best-effort; the explicit refresh button reports errors.
      } finally {
        inFlight = false
      }
    }

    const interval = window.setInterval(() => void checkForChanges(), LIVE_REFRESH_MS)
    const onFocus = (): void => void checkForChanges()
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void checkForChanges()
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [repoRoot, repoRevision, stagingBusy, committing, pushing, pulling, pushPrompt])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // An open modal dialog handles Escape through its own `cancel` event.
      if (event.key === 'Escape' && (softResetRequest !== null || pushPrompt !== null)) return

      if (event.key === 'Escape' && rightPanel !== null) {
        setRightPanel(null)
        return
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void openRepository()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openRepository, rightPanel, softResetRequest, pushPrompt])

  if (repo) {
    return (
      <>
        <RepoPane
          repo={repo}
          busy={busy}
          refreshing={refreshing}
          checkingOutBranch={checkingOutBranch}
          stagingAction={stagingAction}
          committing={committing}
          pushing={pushing}
          pulling={pulling}
          softResetPrompt={softResetRequest?.prompt ?? null}
          pushPrompt={pushPrompt}
          pushPromptError={pushPromptError}
          rightPanel={rightPanel}
          error={error}
          onOpenAnother={() => void openRepository()}
          onRefresh={() => void refreshRepository()}
          onCheckoutBranch={(gitRef) => void checkoutBranch(gitRef)}
          onStageAction={(action) => void changeStaging(action)}
          onCommitChanges={(message) => createCommit(message)}
          onConfirmSoftReset={() => {
            if (softResetRequest) void checkoutBranch(softResetRequest.gitRef, true)
          }}
          onCancelSoftReset={() => {
            if (checkingOutBranch === null) setSoftResetRequest(null)
          }}
          onPush={() => void pushCurrentBranch()}
          onFastForward={() => void fastForwardFromPrompt()}
          onForcePush={() => void pushCurrentBranch(true)}
          onCancelPushPrompt={cancelPushPrompt}
          onToggleCommit={toggleCommit}
          onToggleWorkingChanges={toggleWorkingChanges}
          onCloseRightPanel={closeRightPanel}
          onDismissError={() => setError(null)}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  return (
    <main className="empty-screen">
      <section className="empty-card">
        <div className="empty-card__icon">
          <FolderGit2 size={38} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <h1>Open a Git repository</h1>
        <p className="empty-card__lede">
          Choose a folder inside a Git working tree to see its branches, tags and commit graph.
        </p>

        <button
          type="button"
          className="primary-button"
          onClick={() => void openRepository()}
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <FolderOpen size={16} aria-hidden="true" />
          )}
          {busy ? 'Opening…' : 'Open repository'}
        </button>

        <p className="empty-card__hint">One repository at a time</p>

        {error && (
          <div className="error-banner error-banner--empty" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>
    </main>
  )
}
