import { Check, Cloud, GitBranch, LoaderCircle, Tag } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { GitRef } from '../../../shared/git'
import { refColor } from '../lib/graphTheme'
import { refDisplayName } from '../lib/refDisplayName'

function RefIcon({ kind }: { kind: GitRef['kind'] }): React.JSX.Element {
  if (kind === 'remote') return <Cloud size={11} aria-hidden="true" />
  if (kind === 'tag') return <Tag size={11} aria-hidden="true" />
  return <GitBranch size={11} aria-hidden="true" />
}

interface RefChipProps {
  gitRef: GitRef
  /** Remote-tracking refs folded into this same-name, same-commit branch chip. */
  companions?: GitRef[]
  /** Enables checkout for a local or remote branch that is not already current. */
  onCheckout?: (gitRef: GitRef) => void
  /** True while this chip's branch is being checked out. */
  checkingOut?: boolean
  /** True while another branch operation is in flight. */
  checkoutDisabled?: boolean
}

export function RefChip({
  gitRef,
  companions = [],
  onCheckout,
  checkingOut = false,
  checkoutDisabled = false
}: RefChipProps): React.JSX.Element {
  const color = gitRef.kind === 'tag' ? '#c9b458' : refColor(gitRef.name)
  const style = { '--chip-color': color } as CSSProperties
  const displayName = refDisplayName(gitRef)
  const allRefNames = [gitRef.name, ...companions.map((companion) => companion.name)].join(' + ')
  const baseTitle = gitRef.isHead ? `${allRefNames} (checked out)` : allRefNames
  const hasRemoteCompanion =
    gitRef.kind === 'local' && companions.some((companion) => companion.kind === 'remote')
  const canCheckout = Boolean(onCheckout) && gitRef.kind !== 'tag' && !gitRef.isHead
  const title = canCheckout ? `${baseTitle} — double-click to check out` : baseTitle
  const className = `ref-chip ref-chip--${gitRef.kind}${gitRef.isHead ? ' ref-chip--head' : ''}${canCheckout ? ' ref-chip--checkout' : ''}${hasRemoteCompanion ? ' ref-chip--with-remote' : ''}`

  const content = (
    <>
      <RefIcon kind={gitRef.kind} />
      {hasRemoteCompanion && <Cloud size={11} aria-hidden="true" />}
      <span className="ref-chip__name">{displayName}</span>
      {gitRef.isHead && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      {checkingOut && <LoaderCircle size={11} className="spin" aria-hidden="true" />}
    </>
  )

  if (!canCheckout) {
    return (
      <span className={className} style={style} title={title}>
        {content}
      </span>
    )
  }

  return (
    <button
      type="button"
      className={className}
      style={style}
      title={title}
      aria-label={companions.length > 0 || gitRef.kind === 'remote' ? allRefNames : undefined}
      disabled={checkoutDisabled}
      aria-busy={checkingOut || undefined}
      onDoubleClick={() => onCheckout?.(gitRef)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (!checkoutDisabled) onCheckout?.(gitRef)
        }
      }}
    >
      {content}
    </button>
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
