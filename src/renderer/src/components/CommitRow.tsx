import type { CSSProperties } from 'react'
import type { GitCommit, GitRef } from '../../../shared/git'
import type { CommitLayout } from '../lib/laneLayout'
import { formatAbsoluteTime, formatRelativeTime } from '../lib/relativeTime'
import { ROW_HEIGHT } from '../lib/graphGeometry'
import { gravatarUrl } from '../lib/gravatar'
import { CommitAvatar } from './CommitAvatar'
import { CommitGraphBackdrop } from './CommitGraphBackdrop'
import { CommitRefs } from './CommitRefs'
import { LaneGraph } from './LaneGraph'
import { DetachedHeadChip } from './RefChip'

interface CommitRowProps {
  commit: GitCommit
  layout: CommitLayout
  refs: GitRef[]
  /** True when HEAD is detached and points at this commit. */
  detachedHead: boolean
  /** Offset from the top of the virtualised canvas. */
  top: number
  /** Check out a local or remote branch. */
  onCheckoutBranch: (gitRef: GitRef) => void
  /** Full ref name of the branch currently being checked out, if any. */
  checkingOutBranch: string | null
  /** True while another panel action is in flight. */
  branchActionsDisabled: boolean
  /** Natural width of this row's lane drawing; may exceed the 30% graph column. */
  graphContentWidth: number
  /** True while this commit's details are shown in the right panel. */
  selected: boolean
  /** Toggle the commit-details panel for this commit. */
  onToggleCommit: (hash: string) => void
}

export function CommitRow({
  commit,
  layout,
  refs,
  detachedHead,
  top,
  onCheckoutBranch,
  checkingOutBranch,
  branchActionsDisabled,
  graphContentWidth,
  selected,
  onToggleCommit
}: CommitRowProps): React.JSX.Element {
  const isMerge = commit.parents.length > 1
  const relativeTime = formatRelativeTime(commit.authorTime)
  const absoluteTime = formatAbsoluteTime(commit.authorTime)

  return (
    <div
      className={`commit-row${selected ? ' commit-row--selected' : ''}`}
      style={{ transform: `translateY(${top}px)`, height: ROW_HEIGHT } as CSSProperties}
    >
      <div className="commit-cell commit-refs">
        {detachedHead && <DetachedHeadChip />}
        <CommitRefs
          refs={refs}
          onCheckoutBranch={onCheckoutBranch}
          checkingOutBranch={checkingOutBranch}
          branchActionsDisabled={branchActionsDisabled}
        />
      </div>

      <button
        type="button"
        className="commit-cell commit-graph"
        aria-pressed={selected}
        aria-label={
          selected
            ? `Hide commit details for ${commit.subject || 'this commit'}`
            : `Show commit details for ${commit.subject || 'this commit'}`
        }
        onClick={() => onToggleCommit(commit.hash)}
      >
        <CommitGraphBackdrop lane={layout.lane} />
        <div className="commit-graph__canvas" style={{ width: graphContentWidth }}>
          <LaneGraph layout={layout} />
          <CommitAvatar
            lane={layout.lane}
            name={commit.authorName}
            email={commit.authorEmail}
            avatarUrl={gravatarUrl(commit.authorEmail)}
            isMerge={isMerge}
          />
        </div>
      </button>

      <button
        type="button"
        className="commit-cell commit-message"
        aria-pressed={selected}
        title={selected ? 'Hide commit details' : 'Show commit details'}
        onClick={() => onToggleCommit(commit.hash)}
      >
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
      </button>
    </div>
  )
}
