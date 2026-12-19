/** Small Hebrew formatters for the admin pages (Israel time). */

const TZ = 'Asia/Jerusalem'

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: TZ,
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = iso.length <= 10 ? new Date(`${iso}T12:00:00Z`) : new Date(iso)
  return new Intl.DateTimeFormat('he-IL', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric' }).format(d)
}

/** "לפני 3 שעות", "לפני יומיים". */
export function timeAgo(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—'
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'עכשיו'
  if (minutes < 60) return minutes === 1 ? 'לפני דקה' : `לפני ${minutes} דקות`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours === 1 ? 'לפני שעה' : hours === 2 ? 'לפני שעתיים' : `לפני ${hours} שעות`
  const days = Math.round(hours / 24)
  if (days === 1) return 'אתמול'
  if (days === 2) return 'לפני יומיים'
  if (days < 30) return `לפני ${days} ימים`
  return formatDate(iso)
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : abs >= 1 ? 2 : 3
  return new Intl.NumberFormat('he-IL', { maximumFractionDigits: digits }).format(value)
}

/** Period words for a point: `2025` or `08.2025`. */
export function periodWords(iso: string, frequency: 'yearly' | 'monthly' | null | undefined): string {
  if (frequency === 'monthly') return `${iso.slice(5, 7)}.${iso.slice(0, 4)}`
  return iso.slice(0, 4)
}

/** 1536 → "1.5 KB"; binary units, as Supabase reports quota. */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  const digits = v >= 100 || i === 0 || Number.isInteger(v) ? 0 : v >= 10 ? 1 : 2
  return `${v.toFixed(digits)} ${units[i]}`
}
