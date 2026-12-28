import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GitRef } from '../../../shared/git'
import { groupRefsForChips, type RefChipGroup } from '../lib/refGroups'
import { RefChip } from './RefChip'

const CHIP_GAP = 4
const POPOVER_GAP = 4
const POPOVER_MARGIN = 8
const CLOSE_DELAY_MS = 140
const MIN_TRUNCATED_CHIP_WIDTH = 30

interface AnchorRect {
  left: number
  right: number
  top: number
  bottom: number
}

interface CommitRefsProps {
  refs: GitRef[]
  onCheckoutBranch: (gitRef: GitRef) => void
  checkingOutBranch: string | null
  branchActionsDisabled: boolean
}

interface RefFit {
  visibleCount: number
  /** Set when not even one full chip fits; the first chip is clipped to this width. */
  truncatedWidth: number | null
}

interface CommitRefsPopoverProps {
  anchor: AnchorRect
  groups: RefChipGroup[]
  onCheckoutBranch: (gitRef: GitRef) => void
  checkingOutBranch: string | null
  branchActionsDisabled: boolean
  onMouseEnter: () => void
  onMouseLeave: () => void
}

function rectFrom(element: HTMLElement): AnchorRect {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
}

/**
 * The refs cell of a commit row. It shows as many chips as fit in the 20%
 * Branch / Tag column, then a `+N` chip; hovering or focusing that cell opens
 * a popover with every ref at the commit so branches can still be checked out.
 */
export function CommitRefs({
  refs,
  onCheckoutBranch,
  checkingOutBranch,
  branchActionsDisabled
}: CommitRefsProps): React.JSX.Element {
  const chipGroups = useMemo(() => groupRefsForChips(refs), [refs])
  const containerRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | null>(null)
  const [fit, setFit] = useState<RefFit>(() => ({
    visibleCount: chipGroups.length,
    truncatedWidth: null
  }))
  const [popoverAnchor, setPopoverAnchor] = useState<AnchorRect | null>(null)

  const visibleCount = Math.min(fit.visibleCount, chipGroups.length)
  const visibleGroups = chipGroups.slice(0, visibleCount)
  const hiddenCount = chipGroups.length - visibleCount
  const hasOverflow = hiddenCount > 0
  const popoverOpen = popoverAnchor !== null && hasOverflow

  useLayoutEffect(() => {
    const group = containerRef.current
    const measurer = measureRef.current
    if (!group || !measurer) return

    let frame = 0

    const measure = (): void => {
      frame = 0
      const available = group.clientWidth
      const chipWidths = Array.from(measurer.querySelectorAll<HTMLElement>('.ref-chip')).map(
        (chip) => chip.getBoundingClientRect().width
      )
      const badge = measurer.querySelector<HTMLElement>('.commit-refs__more')
      const badgeWidth = badge?.getBoundingClientRect().width ?? 0

      const totalWidth =
        chipWidths.reduce((sum, width) => sum + width, 0) +
        Math.max(0, chipWidths.length - 1) * CHIP_GAP

      let next: RefFit
      if (chipWidths.length === 0 || totalWidth <= available) {
        next = { visibleCount: chipGroups.length, truncatedWidth: null }
      } else {
        let count = 0
        let used = 0

        for (let index = 0; index < chipWidths.length; index += 1) {
          const candidate = used + (index > 0 ? CHIP_GAP : 0) + chipWidths[index]
          const remaining = chipWidths.length - index - 1
          const needed = candidate + (remaining > 0 ? CHIP_GAP + badgeWidth : 0)
          if (needed > available) break
          count = index + 1
          used = candidate
        }

        let truncatedWidth: number | null = null
        if (count === 0) {
          // Not even the first chip fits in full. Follow GitKraken: clip the
          // primary chip and let the +N badge report everything behind it.
          const reservedForBadge = chipGroups.length > 1 ? CHIP_GAP + badgeWidth : 0
          const availableForChip = available - reservedForBadge
          if (availableForChip >= MIN_TRUNCATED_CHIP_WIDTH) {
            count = 1
            truncatedWidth = availableForChip
          }
        }

        next = { visibleCount: count, truncatedWidth }
      }

      setFit((previous) =>
        previous.visibleCount === next.visibleCount &&
        previous.truncatedWidth === next.truncatedWidth
          ? previous
          : next
      )
    }

    const schedule = (): void => {
      if (frame !== 0) return
      frame = window.requestAnimationFrame(measure)
    }

    schedule()
    const observer = new ResizeObserver(schedule)
    observer.observe(group)

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [chipGroups])

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!popoverOpen) return

    const close = (): void => setPopoverAnchor(null)
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPopoverAnchor(null)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [popoverOpen])

  const cancelClose = (): void => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  const scheduleClose = (): void => {
    cancelClose()
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null
      setPopoverAnchor(null)
    }, CLOSE_DELAY_MS)
  }

  const openPopover = (): void => {
    const group = containerRef.current
    if (!group || !hasOverflow) return
    cancelClose()
    setPopoverAnchor(rectFrom(group))
  }

  const handleMouseEnter = (): void => {
    if (hasOverflow) openPopover()
  }

  const handleMouseLeave = (): void => {
    if (popoverAnchor !== null) scheduleClose()
  }

  const handleCheckout = (gitRef: GitRef): void => {
    cancelClose()
    setPopoverAnchor(null)
    onCheckoutBranch(gitRef)
  }

  return (
    <>
      <div
        className="commit-refs__group"
        ref={containerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {visibleGroups.map((group, index) => {
          const truncated = index === 0 && fit.truncatedWidth !== null
          return (
            <span
              key={group.primary.fullName}
              className={`commit-refs__chip${truncated ? ' commit-refs__chip--truncated' : ''}`}
              style={truncated ? { maxWidth: fit.truncatedWidth ?? undefined } : undefined}
            >
              <RefChip
                gitRef={group.primary}
                companions={group.companions}
                onCheckout={onCheckoutBranch}
                checkingOut={checkingOutBranch === group.primary.fullName}
                checkoutDisabled={branchActionsDisabled}
              />
            </span>
          )
        })}

        {hasOverflow && (
          <button
            type="button"
            className="commit-refs__more"
            title={`Show all ${chipGroups.length} refs at this commit`}
            aria-label={`Show all ${chipGroups.length} refs at this commit`}
            aria-expanded={popoverOpen}
            onClick={openPopover}
            onFocus={openPopover}
          >
            +{hiddenCount}
          </button>
        )}

        <div className="commit-refs__measure" ref={measureRef} aria-hidden="true">
          {chipGroups.map((group) => (
            <RefChip
              key={group.primary.fullName}
              gitRef={group.primary}
              companions={group.companions}
            />
          ))}
          <span className="commit-refs__more">+{chipGroups.length}</span>
        </div>
      </div>

      {popoverOpen &&
        createPortal(
          <CommitRefsPopover
            anchor={popoverAnchor}
            groups={chipGroups}
            onCheckoutBranch={handleCheckout}
            checkingOutBranch={checkingOutBranch}
            branchActionsDisabled={branchActionsDisabled}
            onMouseEnter={cancelClose}
            onMouseLeave={handleMouseLeave}
          />,
          document.body
        )}
    </>
  )
}

function CommitRefsPopover({
  anchor,
  groups,
  onCheckoutBranch,
  checkingOutBranch,
  branchActionsDisabled,
  onMouseEnter,
  onMouseLeave
}: CommitRefsPopoverProps): React.JSX.Element {
  const popoverRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const popover = popoverRef.current
    if (!popover) return

    const rect = popover.getBoundingClientRect()
    const left = Math.max(
      POPOVER_MARGIN,
      Math.min(anchor.left, window.innerWidth - rect.width - POPOVER_MARGIN)
    )
    let top = anchor.bottom + POPOVER_GAP
    if (top + rect.height > window.innerHeight - POPOVER_MARGIN) {
      top = Math.max(POPOVER_MARGIN, anchor.top - rect.height - POPOVER_GAP)
    }

    popover.style.left = `${left}px`
    popover.style.top = `${top}px`
    popover.style.visibility = 'visible'
  }, [anchor, groups, checkingOutBranch, branchActionsDisabled])

  return (
    <div
      className="commit-refs__popover"
      ref={popoverRef}
      role="group"
      aria-label="Branches at this commit"
      style={{ left: anchor.left, top: anchor.bottom + POPOVER_GAP }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {groups.map((group) => (
        <RefChip
          key={group.primary.fullName}
          gitRef={group.primary}
          companions={group.companions}
          onCheckout={onCheckoutBranch}
          checkingOut={checkingOutBranch === group.primary.fullName}
          checkoutDisabled={branchActionsDisabled}
        />
      ))}
    </div>
  )
}
