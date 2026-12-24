const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** `YYYY-MM-DD` in Israel. */
export function israelDay(at: Date): string {
  return DAY.format(at)
}

/** Keep one row per headline per day. Rows come newest first, so the newest stays. */
export function collapseRepeatedUpdates<T extends { headline: string; occurred_at: string }>(rows: T[]): T[] {
  const seen = new Set<string>()
  return rows.filter((row) => {
    const at = new Date(row.occurred_at)
    const key = `${Number.isNaN(at.getTime()) ? '' : israelDay(at)}|${row.headline}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
