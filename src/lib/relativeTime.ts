const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "לפני 5 שעות", "לפני יומיים": time since `iso` in Hebrew; null for a bad date. */
export function hebrewAgo(iso: string, now: number): string | null {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return null
  // A clock a little behind the server's must not read as the future.
  const ago = Math.max(0, now - then)
  if (ago < HOUR) return 'לפני פחות משעה'
  if (ago < DAY) {
    const hours = Math.floor(ago / HOUR)
    return hours === 1 ? 'לפני שעה' : hours === 2 ? 'לפני שעתיים' : `לפני ${hours} שעות`
  }
  const days = Math.floor(ago / DAY)
  return days === 1 ? 'לפני יום' : days === 2 ? 'לפני יומיים' : `לפני ${days} ימים`
}
