const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

/**
 * Format a commit timestamp the way a Git UI does: "just now",
 * "11 hours ago", "yesterday", "4 days ago", "last month" …
 */
export function formatRelativeTime(epochSeconds: number, now: number = Date.now()): string {
  const diffSeconds = Math.round(epochSeconds - now / 1000)
  const abs = Math.abs(diffSeconds)

  if (abs < 45) return 'just now'
  if (abs < HOUR) return relativeFormatter.format(Math.round(diffSeconds / MINUTE), 'minute')
  if (abs < DAY) return relativeFormatter.format(Math.round(diffSeconds / HOUR), 'hour')
  if (abs < MONTH) return relativeFormatter.format(Math.round(diffSeconds / DAY), 'day')
  if (abs < YEAR) return relativeFormatter.format(Math.round(diffSeconds / MONTH), 'month')
  return relativeFormatter.format(Math.round(diffSeconds / YEAR), 'year')
}

export function formatAbsoluteTime(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toLocaleString()
}
