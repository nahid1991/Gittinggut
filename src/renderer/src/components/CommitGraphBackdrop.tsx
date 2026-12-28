import type { CSSProperties } from 'react'
import { laneCenterX } from '../lib/graphGeometry'
import { laneColor } from '../lib/graphTheme'

/**
 * The row background inside the graph column: the node's lane color tints
 * everything from the vertex to the column's right edge, and a small
 * lane-colored bar separates the graph from the commit message.
 *
 * The tint's left edge follows the shared horizontal scroll offset so it
 * stays glued to the vertex while the lane drawing scrolls.
 */
export function CommitGraphBackdrop({ lane }: { lane: number }): React.JSX.Element {
  const color = laneColor(lane)
  const tintStyle = {
    '--vertex-color': color,
    left: `calc(${laneCenterX(lane)}px + var(--graph-scroll-left, 0px))`
  } as CSSProperties
  const edgeStyle = { '--vertex-color': color } as CSSProperties

  return (
    <>
      <span className="commit-graph__lane-tint" style={tintStyle} aria-hidden="true" />
      <span className="commit-graph__edge" style={edgeStyle} aria-hidden="true" />
    </>
  )
}
