import { Check, Cloud, GitBranch, Tag } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { GitRef } from '../../../shared/git'
import { refColor } from '../lib/graphTheme'

function RefIcon({ kind }: { kind: GitRef['kind'] }): React.JSX.Element {
  if (kind === 'remote') return <Cloud size={11} aria-hidden="true" />
  if (kind === 'tag') return <Tag size={11} aria-hidden="true" />
  return <GitBranch size={11} aria-hidden="true" />
}

export function RefChip({ gitRef }: { gitRef: GitRef }): React.JSX.Element {
  const color = gitRef.kind === 'tag' ? '#c9b458' : refColor(gitRef.name)
  const style = { '--chip-color': color } as CSSProperties
  const title = gitRef.isHead ? `${gitRef.name} (checked out)` : gitRef.name

  return (
    <span
      className={`ref-chip ref-chip--${gitRef.kind}${gitRef.isHead ? ' ref-chip--head' : ''}`}
      style={style}
      title={title}
    >
      <RefIcon kind={gitRef.kind} />
      <span className="ref-chip__name">{gitRef.name}</span>
      {gitRef.isHead && <Check size={11} strokeWidth={3} aria-hidden="true" />}
    </span>
  )
}

/** Shown when HEAD is detached and therefore no local branch carries the HEAD mark. */
export function DetachedHeadChip(): React.JSX.Element {
  return (
    <span className="ref-chip ref-chip--detached" title="HEAD (detached)">
      <GitBranch size={11} aria-hidden="true" />
      <span className="ref-chip__name">HEAD</span>
    </span>
  )
}
