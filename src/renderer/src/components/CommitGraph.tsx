import { useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { GitRef, RepoSnapshot } from '../../../shared/git'
import { computeGraphLayout } from '../lib/laneLayout'
import { graphColumnWidth, ROW_HEIGHT } from '../lib/graphGeometry'
import { CommitRow } from './CommitRow'

type PaneStyle = CSSProperties & { '--graph-col-width': string }

const KIND_ORDER: Record<GitRef['kind'], number> = { local: 0, remote: 1, tag: 2 }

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
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        Number(b.isHead) - Number(a.isHead) ||
        a.name.localeCompare(b.name)
    )
  }

  return byCommit
}

export function CommitGraph({ repo }: { repo: RepoSnapshot }): React.JSX.Element {
  const { commits, refs, head } = repo

  const layout = useMemo(() => computeGraphLayout(commits), [commits])
  const refsByCommit = useMemo(() => groupRefsByCommit(refs), [refs])

  const scrollRef = useRef<HTMLDivElement>(null)
  // TanStack Virtual returns non-memoizable functions by design; this hook is the
  // one intentional exemption from the React Compiler's incompatible-library rule.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: commits.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 16
  })

  const paneStyle: PaneStyle = { '--graph-col-width': `${graphColumnWidth(layout.laneCount)}px` }

  return (
    <div className="graph-pane" style={paneStyle}>
      <div className="graph-header">
        <div className="graph-header__cell">Branch / Tag</div>
        <div className="graph-header__cell">Graph</div>
        <div className="graph-header__cell">Commit message</div>
      </div>

      <div className="commit-scroll" ref={scrollRef}>
        <div className="commit-canvas" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const commit = commits[item.index]

            return (
              <CommitRow
                key={commit.hash}
                commit={commit}
                layout={layout.rows[item.index]}
                refs={refsByCommit.get(commit.hash) ?? []}
                detachedHead={head.detached && head.commit === commit.hash}
                top={item.start}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
