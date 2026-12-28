import type { GitRef } from '../../../shared/git'

/**
 * Label shown on a branch/tag chip. A remote branch chip already carries a
 * cloud icon, so its remote prefix (`origin/`, `upstream/`, …) is redundant
 * on screen. Everything else shows the ref's name unchanged.
 */
export function refDisplayName(gitRef: GitRef): string {
  if (gitRef.kind !== 'remote') return gitRef.name

  const separator = gitRef.name.indexOf('/')
  if (separator <= 0 || separator === gitRef.name.length - 1) return gitRef.name

  return gitRef.name.slice(separator + 1)
}
