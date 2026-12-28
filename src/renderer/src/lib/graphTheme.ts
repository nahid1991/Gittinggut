/** Colours used for the graph lanes, cycled by lane index. */
export const LANE_COLORS = [
  '#35c5d0',
  '#5b8def',
  '#b184f5',
  '#f25d93',
  '#f29b43',
  '#45c98c',
  '#d9d24d',
  '#e07a5f'
]

/** Colours used for branch/tag chips, picked deterministically from the name. */
export const REF_COLORS = [
  '#4f93f5',
  '#2bb5a5',
  '#a47bf0',
  '#e064a8',
  '#e3a33c',
  '#4ebd6d',
  '#e06c5c',
  '#4db8dd'
]

export function laneColor(lane: number): string {
  return LANE_COLORS[((lane % LANE_COLORS.length) + LANE_COLORS.length) % LANE_COLORS.length]
}

export function refColor(name: string): string {
  // FNV-1a: cheap, stable across sessions, and well-distributed for short names.
  let hash = 2166136261
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return REF_COLORS[(hash >>> 0) % REF_COLORS.length]
}
