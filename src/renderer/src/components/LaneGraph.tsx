import type { CommitLayout } from '../lib/laneLayout'
import { laneColor } from '../lib/graphTheme'
import { ROW_HEIGHT, laneCenterX } from '../lib/graphGeometry'

const LINE_WIDTH = 2
const WORK_IN_PROGRESS_RADIUS = 5.25

function mergePath(fromLane: number, toLane: number): string {
  const x1 = laneCenterX(fromLane)
  const x2 = laneCenterX(toLane)
  const y1 = ROW_HEIGHT / 2
  const y2 = ROW_HEIGHT
  const bend = (y2 - y1) * 0.55

  // Leave the node vertically, travel across the lane gap and arrive heading
  // straight down, so the curve blends into the target lane's vertical line.
  return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`
}

interface LaneGraphProps {
  layout: CommitLayout
  /** Draws the uncommitted (`// WIP`) node as a dashed ring. */
  isWorkingChanges?: boolean
}

/**
 * One row's slice of the lane drawing. Lanes are vertical, continuous lines:
 * each row draws the portion that crosses it, plus the curves for merge
 * parents, so the pieces line up into a single graph across all rows.
 */
export function LaneGraph({ layout, isWorkingChanges = false }: LaneGraphProps): React.JSX.Element {
  const { lane, incoming, outgoing, parentLanes } = layout
  const nodeX = laneCenterX(lane)
  const nodeY = ROW_HEIGHT / 2
  const nodeColor = laneColor(lane)

  const straightLanes = incoming.filter((l) => l !== lane && outgoing.includes(l))
  const hasLineAbove = incoming.includes(lane)
  const hasLineBelow = outgoing.includes(lane)

  return (
    <svg className="lane-graph" width="100%" height={ROW_HEIGHT} aria-hidden="true">
      {straightLanes.map((l) => (
        <line
          key={`through-${l}`}
          x1={laneCenterX(l)}
          y1={0}
          x2={laneCenterX(l)}
          y2={ROW_HEIGHT}
          stroke={laneColor(l)}
          strokeWidth={LINE_WIDTH}
        />
      ))}

      {hasLineAbove && (
        <line x1={nodeX} y1={0} x2={nodeX} y2={nodeY} stroke={nodeColor} strokeWidth={LINE_WIDTH} />
      )}

      {hasLineBelow && (
        <line
          x1={nodeX}
          y1={nodeY}
          x2={nodeX}
          y2={ROW_HEIGHT}
          stroke={nodeColor}
          strokeWidth={LINE_WIDTH}
        />
      )}

      {parentLanes.map((target, index) =>
        target === -1 || target === lane ? null : (
          <path
            key={`merge-${index}`}
            d={mergePath(lane, target)}
            fill="none"
            stroke={laneColor(target)}
            strokeWidth={LINE_WIDTH}
          />
        )
      )}

      {isWorkingChanges ? (
        <circle
          cx={nodeX}
          cy={nodeY}
          r={WORK_IN_PROGRESS_RADIUS}
          fill="#14151a"
          stroke={nodeColor}
          strokeWidth={1.6}
          strokeDasharray="3 2.5"
        />
      ) : null}
    </svg>
  )
}
