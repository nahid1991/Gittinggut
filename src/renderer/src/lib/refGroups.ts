import type { GitRef } from '../../../shared/git'

/** Same short label as refDisplayName() in refDisplayName.ts, kept local for Node tests. */
function shortName(gitRef: GitRef): string {
  if (gitRef.kind !== 'remote') return gitRef.name
  const separator = gitRef.name.indexOf('/')
  return separator <= 0 || separator === gitRef.name.length - 1
    ? gitRef.name
    : gitRef.name.slice(separator + 1)
}

export interface RefChipGroup {
  /** Ref used for label, colour, current-branch state and checkout. */
  primary: GitRef
  /** Remote-tracking refs with the same short name at the same commit. */
  companions: GitRef[]
}

/**
 * Collapse a local branch and its same-named remote-tracking branches into one
 * chip (same commit, so they are already in the same per-commit bucket).
 * A tag is never merged with a branch.
 */
export function groupRefsForChips(refs: GitRef[]): RefChipGroup[] {
  const groups: RefChipGroup[] = []
  const branchGroups = new Map<string, RefChipGroup>()

  for (const gitRef of refs) {
    if (gitRef.kind === 'tag') {
      groups.push({ primary: gitRef, companions: [] })
      continue
    }

    const key = shortName(gitRef)
    const existing = branchGroups.get(key)

    if (!existing) {
      const group: RefChipGroup = { primary: gitRef, companions: [] }
      branchGroups.set(key, group)
      groups.push(group)
      continue
    }

    if (gitRef.kind === 'local') {
      if (existing.primary.kind !== 'local') {
        // Prefer the local branch: it is the checkout target and carries isHead.
        existing.companions.push(existing.primary)
        existing.primary = gitRef
      }
    } else {
      existing.companions.push(gitRef)
    }
  }

  return groups
}
