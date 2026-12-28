import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { GitRef, RepoSnapshot } from '../../../shared/git'
import { computeGraphLayout } from '../lib/laneLayout'
import { graphColumnWidth, ROW_HEIGHT } from '../lib/graphGeometry'
import { hasWorkingTreeChanges, summarizeWorkingTree } from '../lib/workingTreeSummary'
import { CommitRow } from './CommitRow'
import { WorkingChangesRow } from './WorkingChangesRow'

const KIND_ORDER: Record<GitRef['kind'], number> = { local: 0, remote: 1, tag: 2 }

const NO_REFS: GitRef[] = []
const WORKING_CHANGES_HASH = '\u0000working-changes'

/** Group refs by the commit they point at, in the order we want them rendered. */
function groupRefsByCommit(refs: GitRef[]): Map<string, GitRef[]> {
  const byCommit = new Map<string, GitRef[]>()

  for (const gitRef of refs) {
    const bucket = byCommit.get(gitRef.commit)
    if (bucket) bucket.push(gitRef)
    else byCommit.set(gitRef.commit, [gitRef])
  }

  for (const bucket of byCommit.values()) {
    bucket.sort(
      (a, b) =>
        // The checked-out branch always stays first, even across local/remote/tag kinds.
        Number(b.isHead) - Number(a.isHead) ||
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        a.name.localeCompare(b.name)
    )
  }

  return byCommit
}

interface CommitGraphProps {
  repo: RepoSnapshot
  checkingOutBranch: string | null
  branchActionsDisabled: boolean
  onCheckoutBranch: (gitRef: GitRef) => void
  /** Hash of the commit whose details are open in the right panel, if any. */
  selectedCommitHash: string | null
  /** Toggle the commit-details panel for a commit. */
  onToggleCommit: (hash: string) => void
  /** True while the right panel is showing the uncommitted changes list. */
  workingChangesSelected: boolean
  /** Toggle the uncommitted-changes view in the right panel. */
  onToggleWorkingChanges: () => void
}

export function CommitGraph({
  repo,
  checkingOutBranch,
  branchActionsDisabled,
  onCheckoutBranch,
  selectedCommitHash,
  onToggleCommit,
  workingChangesSelected,
  onToggleWorkingChanges
}: CommitGraphProps): React.JSX.Element {
  const { commits, refs, head } = repo

  const workingTreeSummary = useMemo(
    () => summarizeWorkingTree(repo.workingTree),
    [repo.workingTree]
  )
  const hasWorkingChanges = hasWorkingTreeChanges(repo.workingTree)
  const layout = useMemo(() => {
    if (!hasWorkingChanges) return computeGraphLayout(commits)
    return computeGraphLayout([
      { hash: WORKING_CHANGES_HASH, parents: head.commit ? [head.commit] : [] },
      ...commits
    ])
  }, [commits, hasWorkingChanges, head.commit])
  const refsByCommit = useMemo(() => groupRefsByCommit(refs), [refs])

  const scrollRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLDivElement>(null)
  const graphScrollRef = useRef<HTMLDivElement>(null)
  const [graphViewportWidth, setGraphViewportWidth] = useState(0)

  // TanStack Virtual returns non-memoizable functions by design; this hook is the
  // one intentional exemption from the React Compiler's incompatible-library rule.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: commits.length + (hasWorkingChanges ? 1 : 0),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 16
  })

  const graphContentWidth = graphColumnWidth(layout.laneCount)
  const graphMaxScroll = Math.max(0, graphContentWidth - graphViewportWidth)
  const graphHasOverflow = graphMaxScroll > 0

  // A callback ref measures the 30% graph column itself: rows use the same
  // grid track, so this width is also the lane viewport width.
  const measureGraphColumn = useCallback(
    (node: HTMLDivElement | null): (() => void) | undefined => {
      if (!node) return undefined
      const update = (): void => setGraphViewportWidth(node.clientWidth)
      update()
      const observer = new ResizeObserver(update)
      observer.observe(node)
      return () => observer.disconnect()
    },
    []
  )

  // Keep the shared horizontal offset in one CSS variable on the pane; every
  // visible row's lane slice reads it, so the header and all rows stay aligned.
  useLayoutEffect(() => {
    const pane = paneRef.current
    if (!pane) return
    pane.style.setProperty('--graph-scroll-left', `${-(graphScrollRef.current?.scrollLeft ?? 0)}px`)
  }, [graphContentWidth, graphViewportWidth])

  const handleGraphScroll = (event: React.UIEvent<HTMLDivElement>): void => {
    paneRef.current?.style.setProperty(
      '--graph-scroll-left',
      `${-event.currentTarget.scrollLeft}px`
    )
  }

  // Trackpads deliver horizontal gestures as wheel events with deltaX. The
  // scrollbar below the rows is the only horizontal scroller, so without this
  // listener a swipe over the graph is ignored. A native listener is needed
  // because React's synthetic wheel listener is passive.
  useEffect(() => {
    const pane = paneRef.current
    if (!pane || !graphHasOverflow) return

    const onWheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest('.graph-hscroll')) return

      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
      const deltaX = event.deltaX * unit
      const deltaY = event.deltaY * unit
      const horizontal = event.shiftKey ? deltaX || deltaY : deltaX
      const vertical = event.shiftKey ? 0 : deltaY

      if (horizontal === 0 || Math.abs(horizontal) < Math.abs(vertical)) return

      event.preventDefault()
      const scroller = graphScrollRef.current
      if (!scroller) return
      const next = Math.min(graphMaxScroll, Math.max(0, scroller.scrollLeft + horizontal))
      scroller.scrollLeft = next
      pane.style.setProperty('--graph-scroll-left', `${-next}px`)
    }

    pane.addEventListener('wheel', onWheel, { passive: false })
    return () => pane.removeEventListener('wheel', onWheel)
  }, [graphHasOverflow, graphMaxScroll])

  return (
    <div className="graph-pane" ref={paneRef}>
      <div className="graph-header">
        <div className="graph-header__cell">Branch / Tag</div>
        <div className="graph-header__cell" ref={measureGraphColumn}>
          Graph
        </div>
        <div className="graph-header__cell">Commit message</div>
      </div>

      <div className="commit-scroll" ref={scrollRef}>
        <div className="commit-canvas" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            if (hasWorkingChanges && item.index === 0) {
              return (
                <WorkingChangesRow
                  key={WORKING_CHANGES_HASH}
                  top={item.start}
                  layout={layout.rows[0]}
                  graphContentWidth={graphContentWidth}
                  summary={workingTreeSummary}
                  selected={workingChangesSelected}
                  onToggle={onToggleWorkingChanges}
                />
              )
            }

            const commit = commits[item.index - (hasWorkingChanges ? 1 : 0)]

            return (
              <CommitRow
                key={commit.hash}
                commit={commit}
                layout={layout.rows[item.index]}
                refs={refsByCommit.get(commit.hash) ?? NO_REFS}
                detachedHead={head.detached && head.commit === commit.hash}
                top={item.start}
                onCheckoutBranch={onCheckoutBranch}
                checkingOutBranch={checkingOutBranch}
                branchActionsDisabled={branchActionsDisabled}
                graphContentWidth={graphContentWidth}
                selected={selectedCommitHash === commit.hash}
                onToggleCommit={onToggleCommit}
              />
            )
          })}
        </div>
      </div>

      {graphHasOverflow && (
        <div
          className="graph-hscroll"
          ref={graphScrollRef}
          role="region"
          aria-label="Scroll graph horizontally"
          tabIndex={0}
          onScroll={handleGraphScroll}
        >
          <div className="graph-hscroll__spacer" style={{ width: graphContentWidth }} />
        </div>
      )}
    </div>
  )
}
