import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { UserRound } from 'lucide-react'
import { AVATAR_SIZE, ROW_HEIGHT, laneCenterX } from '../lib/graphGeometry'
import { laneColor } from '../lib/graphTheme'

interface CommitAvatarProps {
  lane: number
  name: string
  email: string
  /** Gravatar URL from the commit's author email. Empty/missing uses the fallback. */
  avatarUrl?: string
  /** Merge commits keep the small lane-coloured dot from the reference. */
  isMerge?: boolean
}

interface TooltipState {
  x: number
  y: number
  below: boolean
}

/** A commit vertex: the author's avatar (or generic fallback / merge dot), with a hover card. */
export function CommitAvatar({
  lane,
  name,
  email,
  avatarUrl,
  isMerge = false
}: CommitAvatarProps): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const label = email ? `${name} <${email}>` : name
  const fallback = failed || !avatarUrl
  const style = {
    left: laneCenterX(lane) - AVATAR_SIZE / 2,
    top: ROW_HEIGHT / 2 - AVATAR_SIZE / 2,
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    '--vertex-color': laneColor(lane)
  } as CSSProperties

  useEffect(() => {
    if (!tooltip) return

    const close = (): void => setTooltip(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)

    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [tooltip])

  const showTooltip = (event: React.MouseEvent<HTMLSpanElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    const below = rect.top < 70
    setTooltip({
      x: Math.min(Math.max(rect.left + rect.width / 2, 80), window.innerWidth - 80),
      y: below ? rect.bottom + 8 : rect.top - 8,
      below
    })
  }

  return (
    <>
      <span
        className={`commit-avatar${isMerge ? ' commit-avatar--merge' : ''}${!isMerge && fallback ? ' commit-avatar--fallback' : ''}`}
        style={style}
        role="img"
        aria-label={label}
        onMouseEnter={showTooltip}
        onMouseLeave={() => setTooltip(null)}
      >
        {isMerge ? (
          <span className="commit-avatar__dot" aria-hidden="true" />
        ) : fallback ? (
          <UserRound size={15} strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <img src={avatarUrl} alt="" draggable={false} onError={() => setFailed(true)} />
        )}
      </span>

      {tooltip &&
        createPortal(
          <div
            className="commit-tooltip"
            role="tooltip"
            style={{
              left: tooltip.x,
              top: tooltip.y,
              transform: tooltip.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)'
            }}
          >
            <span className="commit-tooltip__name">{name}</span>
            {email && <span className="commit-tooltip__email">{`<${email}>`}</span>}
          </div>,
          document.body
        )}
    </>
  )
}
