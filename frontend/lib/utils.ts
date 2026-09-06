export { cn } from "cn"

/**
 * Relative time for feeds and tables ("14m ago"), falling back to an absolute
 * date once it stops being useful. Shared rather than living in a component so
 * every module formats timestamps identically.
 *
 * Callers should pair it with a `title` holding the absolute time, and render
 * inside a <time dateTime> element.
 */
export function formatWhen(iso: string) {
  const date = new Date(iso)
  const diffMs = Date.now() - date.getTime()
  const mins = Math.round(diffMs / 60000)

  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`

  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })
}

/** "in 3d", "in 2h" — the forward-looking counterpart, for scheduled work. */
export function formatUntil(iso: string) {
  const date = new Date(iso)
  const diffMs = date.getTime() - Date.now()
  if (diffMs <= 0) return formatWhen(iso)

  const mins = Math.round(diffMs / 60000)
  if (mins < 60) return `in ${mins}m`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `in ${hours}h`
  const days = Math.round(hours / 24)
  if (days < 7) return `in ${days}d`

  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })
}

/** Consistent "12 Mar 2026, 09:30" for absolute timestamps. */
export function formatDateTime(iso: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}
