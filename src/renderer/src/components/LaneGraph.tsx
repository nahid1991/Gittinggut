import type { CommitLayout } from '../lib/laneLayout'
import { laneColor } from '../lib/graphTheme'
import { GRAPH_PADDING_X, LANE_WIDTH, ROW_HEIGHT } from '../lib/graphGeometry'

const LINE_WIDTH = 2
const NODE_RADIUS = 4.25
const MERGE_NODE_RADIUS = 3.5
const NODE_RING_WIDTH = 2.2

function laneX(lane: number): number {
  return GRAPH_PADDING_X + lane * LANE_WIDTH
}

function mergePath(fromLane: number, toLane: number): string {
  const x1 = laneX(fromLane)
  const x2 = laneX(toLane)
  const y1 = ROW_HEIGHT / 2
  const y2 = ROW_HEIGHT
  const bend = (y2 - y1) * 0.55

  // Leave the node vertically, travel across the lane gap and arrive heading
  // straight down, so the curve blends into the target lane's vertical line.
  return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`
}

interface LaneGraphProps {
  layout: CommitLayout
  isMerge: boolean
  /** Draws the uncommitted (`// WIP`) node as a dashed ring. */
  isWorkingChanges?: boolean
}

/**
 * One row's slice of the lane drawing. Lanes are vertical, continuous lines:
 * each row draws the portion that crosses it, plus the curves for merge
 * parents, so the pieces line up into a single graph across all rows.
 */
export function LaneGraph({
  layout,
  isMerge,
  isWorkingChanges = false
}: LaneGraphProps): React.JSX.Element {
  const { lane, incoming, outgoing, parentLanes } = layout
  const nodeX = laneX(lane)
  const nodeY = ROW_HEIGHT / 2
  const nodeColor = laneColor(lane)

  const straightLanes = incoming.filter((l) => l !== lane && outgoing.includes(l))
  const occupied = Array.from(new Set([...incoming, ...outgoing])).sort((a, b) => a - b)
  const hasLineAbove = incoming.includes(lane)
  const hasLineBelow = outgoing.includes(lane)

  return (
    <svg className="lane-graph" width="100%" height={ROW_HEIGHT} aria-hidden="true">
      {occupied.map((l) => (
        <rect
          key={`tint-${l}`}
          x={laneX(l) - LANE_WIDTH / 2}
          y={0}
          width={LANE_WIDTH}
          height={ROW_HEIGHT}
          fill={laneColor(l)}
          opacity={0.055}
        />
      ))}

      {straightLanes.map((l) => (
        <line
          key={`through-${l}`}
          x1={laneX(l)}
          y1={0}
          x2={laneX(l)}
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
          r={NODE_RADIUS + 1}
          fill="#14151a"
          stroke={nodeColor}
          strokeWidth={1.6}
          strokeDasharray="3 2.5"
        />
      ) : (
        <circle
          cx={nodeX}
          cy={nodeY}
          r={isMerge ? MERGE_NODE_RADIUS : NODE_RADIUS}
          fill={isMerge ? '#14151a' : nodeColor}
          stroke={nodeColor}
          strokeWidth={isMerge ? NODE_RING_WIDTH : 0}
        />
      )}
    </svg>
  )
}
