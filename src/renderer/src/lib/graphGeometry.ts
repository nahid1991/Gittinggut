/** Height of one commit row, in CSS pixels. */
export const ROW_HEIGHT = 30

/** Horizontal distance between two lane centres. */
export const LANE_WIDTH = 16

/** Left/top offset of the first lane centre inside the graph column. */
export const GRAPH_PADDING_X = 14

export function graphColumnWidth(laneCount: number): number {
  return Math.max(76, GRAPH_PADDING_X * 2 + Math.max(laneCount, 1) * LANE_WIDTH)
}
