import type { CSSProperties } from 'react'
import type { GitCommit, GitRef } from '../../../shared/git'
import type { CommitLayout } from '../lib/laneLayout'
import { formatAbsoluteTime, formatRelativeTime } from '../lib/relativeTime'
import { ROW_HEIGHT } from '../lib/graphGeometry'
import { LaneGraph } from './LaneGraph'
import { DetachedHeadChip, RefChip } from './RefChip'

interface CommitRowProps {
  commit: GitCommit
  layout: CommitLayout
  refs: GitRef[]
  /** True when HEAD is detached and points at this commit. */
  detachedHead: boolean
  /** Offset from the top of the virtualised canvas. */
  top: number
}

export function CommitRow({
  commit,
  layout,
  refs,
  detachedHead,
  top
}: CommitRowProps): React.JSX.Element {
  const isMerge = commit.parents.length > 1
  const relativeTime = formatRelativeTime(commit.authorTime)
  const absoluteTime = formatAbsoluteTime(commit.authorTime)

  return (
    <div
      className="commit-row"
      style={{ transform: `translateY(${top}px)`, height: ROW_HEIGHT } as CSSProperties}
    >
      <div className="commit-cell commit-refs">
        {detachedHead && <DetachedHeadChip />}
        {refs.map((gitRef) => (
          <RefChip key={gitRef.fullName} gitRef={gitRef} />
        ))}
      </div>

      <div className="commit-cell commit-graph">
        <LaneGraph layout={layout} isMerge={isMerge} />
      </div>

      <div className="commit-cell commit-message">
        <span className="commit-subject" title={commit.subject}>
          {commit.subject || '(no commit message)'}
        </span>
        <span className="commit-meta" title={`${commit.hash}\n${absoluteTime}`}>
          <span className="commit-author">{commit.authorName}</span>
          <span className="commit-meta-sep" aria-hidden="true">
            ·
          </span>
          <time
            className="commit-time"
            dateTime={new Date(commit.authorTime * 1000).toISOString()}
            title={absoluteTime}
          >
            {relativeTime}
          </time>
        </span>
      </div>
    </div>
  )
}
