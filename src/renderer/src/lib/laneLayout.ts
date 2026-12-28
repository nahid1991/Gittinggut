import type { GitCommit } from '../../../shared/git'

export interface CommitLayout {
  /** Lane the commit node sits in. */
  lane: number
  /** Lanes that carry a line at the top edge of this row. */
  incoming: number[]
  /** Lanes that carry a line at the bottom edge of this row. */
  outgoing: number[]
  /**
   * Lane targeted by the edge to each parent (same order as `commit.parents`).
   * `-1` marks a parent that is not part of the loaded commit list.
   */
  parentLanes: number[]
}

export interface GraphLayout {
  rows: CommitLayout[]
  /** Total number of lanes used anywhere in the graph. */
  laneCount: number
}

/**
 * Assign every commit to a lane of a GitKraken-style commit graph.
 *
 * The input must be a topological ordering (children before parents), which
 * is what `git log --all --topo-order` returns. The graph is built by walking
 * that order and remembering which commit each lane expects next:
 *
 * - the first parent continues straight down its child's lane;
 * - every other parent starts on a free lane (or appends a new one);
 * - a parent that is already expected on a lane is joined there instead.
 */
export function computeGraphLayout(commits: Pick<GitCommit, 'hash' | 'parents'>[]): GraphLayout {
  // Each slot holds the hash of the next commit expected on that lane.
  const lanes: (string | null)[] = []
  const known = new Set(commits.map((commit) => commit.hash))
  const rows: CommitLayout[] = []
  let laneCount = 0

  for (const commit of commits) {
    let lane = lanes.indexOf(commit.hash)

    if (lane === -1) {
      // A tip no other commit points at yet: start it on a free lane.
      lane = lanes.indexOf(null)
      if (lane === -1) {
        lane = lanes.length
        lanes.push(null)
      }
    }

    const incoming: number[] = []
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] !== null) incoming.push(i)
    }

    // The commit has been consumed; its lane is free again until a parent
    // claims it (or somebody else reuses it later).
    lanes[lane] = null

    const parentLanes: number[] = []
    let firstKnownParent = true

    for (const parent of commit.parents) {
      if (!known.has(parent)) {
        parentLanes.push(-1)
        continue
      }

      let target = lanes.indexOf(parent)

      if (target === -1) {
        if (firstKnownParent && lanes[lane] === null) {
          // The first parent continues straight down the commit's lane.
          target = lane
        } else {
          target = lanes.indexOf(null)
          if (target === -1) {
            target = lanes.length
            lanes.push(null)
          }
        }
        lanes[target] = parent
      }

      firstKnownParent = false
      parentLanes.push(target)
      laneCount = Math.max(laneCount, target + 1)
    }

    laneCount = Math.max(laneCount, lane + 1)

    // Keep the lane array compact so free slots are reused from the left.
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop()

    const outgoing: number[] = []
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] !== null) outgoing.push(i)
    }

    rows.push({ lane, incoming, outgoing, parentLanes })
  }

  return { rows, laneCount }
}
