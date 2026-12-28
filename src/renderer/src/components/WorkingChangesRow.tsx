import type { CSSProperties } from 'react'
import { Minus, PencilLine, Plus, TriangleAlert } from 'lucide-react'
import type { CommitLayout } from '../lib/laneLayout'
import type { WorkingTreeSummary } from '../lib/workingTreeSummary'
import { ROW_HEIGHT } from '../lib/graphGeometry'
import { CommitGraphBackdrop } from './CommitGraphBackdrop'
import { LaneGraph } from './LaneGraph'

interface WorkingChangesRowProps {
  top: number
  layout: CommitLayout
  graphContentWidth: number
  summary: WorkingTreeSummary
  selected: boolean
  onToggle: () => void
}

/**
 * A synthetic first row in the graph for uncommitted work. It is not a commit:
 * it has no hash, history or branch ref of its own. Branch chips stay on the
 * commit they point at.
 */
export function WorkingChangesRow({
  top,
  layout,
  graphContentWidth,
  summary,
  selected,
  onToggle
}: WorkingChangesRowProps): React.JSX.Element {
  const filesLabel = `${summary.total} file${summary.total === 1 ? '' : 's'} changed`

  return (
    <button
      type="button"
      className={`commit-row working-changes-row${selected ? ' commit-row--selected' : ''}`}
      style={{ transform: `translateY(${top}px)`, height: ROW_HEIGHT } as CSSProperties}
      aria-pressed={selected}
      aria-label={`Uncommitted changes: ${filesLabel}, ${summary.staged} staged, ${summary.unstaged} unstaged`}
      title="Uncommitted changes — click to show staged and unstaged files"
      onClick={onToggle}
    >
      <div className="commit-cell commit-refs" aria-hidden="true" />

      <div className="commit-cell commit-graph">
        <CommitGraphBackdrop lane={layout.lane} />
        <div className="commit-graph__canvas" style={{ width: graphContentWidth }}>
          <LaneGraph layout={layout} isWorkingChanges />
        </div>
      </div>

      <span className="commit-cell commit-message working-changes-row__message">
        <span className="commit-subject working-changes-row__subject">{'// WIP'}</span>
        <span className="working-changes-row__stats" aria-hidden="true">
          {summary.modified > 0 && (
            <span className="working-changes-row__stat">
              <PencilLine size={12} aria-hidden="true" />
              {summary.modified}
            </span>
          )}
          {summary.added > 0 && (
            <span className="working-changes-row__stat">
              <Plus size={12} aria-hidden="true" />
              {summary.added}
            </span>
          )}
          {summary.deleted > 0 && (
            <span className="working-changes-row__stat">
              <Minus size={12} aria-hidden="true" />
              {summary.deleted}
            </span>
          )}
          {summary.conflicted > 0 && (
            <span className="working-changes-row__stat">
              <TriangleAlert size={12} aria-hidden="true" />
              {summary.conflicted}
            </span>
          )}
        </span>
      </span>
    </button>
  )
}
