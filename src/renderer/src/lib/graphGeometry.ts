/** Height of one commit row, in CSS pixels. */
export const ROW_HEIGHT = 34

/** Horizontal distance between two lane centres. */
export const LANE_WIDTH = 30

/** Left/top offset of the first lane centre inside the graph column. */
export const GRAPH_PADDING_X = 16

/** Diameter of an author avatar vertex, in CSS pixels. */
export const AVATAR_SIZE = 24

export function laneCenterX(lane: number): number {
  return GRAPH_PADDING_X + lane * LANE_WIDTH
}

export function graphColumnWidth(laneCount: number): number {
  return Math.max(76, GRAPH_PADDING_X * 2 + Math.max(laneCount, 1) * LANE_WIDTH)
}
