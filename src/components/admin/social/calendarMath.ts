/** Calendar dates for /admin/social. All days and times are Israel time, whatever the browser's zone. */

export const ISRAEL_TZ = 'Asia/Jerusalem'

/** A calendar day as 'YYYY-MM-DD'. */
export type DayKey = string

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ISRAEL_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function israelParts(date: Date) {
  const get = (type: string) =>
    Number(partsFormatter.formatToParts(date).find((p) => p.type === type)?.value ?? 0)
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), min: get('minute') }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function dayKeyOf(date: Date): DayKey {
  const { y, m, d } = israelParts(date)
  return `${y}-${pad(m)}-${pad(d)}`
}

/** 'YYYY-MM-DDTHH:mm' in Israel time, for <input type="datetime-local">. */
export function israelLocalInput(iso: string | null): string {
  if (!iso) return ''
  const { y, m, d, h, min } = israelParts(new Date(iso))
  return `${y}-${pad(m)}-${pad(d)}T${pad(h)}:${pad(min)}`
}

export function israelTime(iso: string): string {
  const { h, min } = israelParts(new Date(iso))
  return `${pad(h)}:${pad(min)}`
}

/** Israel wall-clock 'YYYY-MM-DDTHH:mm' → ISO instant (handles summer and winter time). */
export function israelLocalToIso(local: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) return null
  const [y, m, d, h, min] = match.slice(1).map(Number)
  const wall = Date.UTC(y, m - 1, d, h, min)
  let guess = wall
  // Two rounds settle the offset, also next to a clock change.
  for (let i = 0; i < 2; i++) {
    const p = israelParts(new Date(guess))
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)
    guess += wall - shown
  }
  return new Date(guess).toISOString()
}

function addDaysToKey(key: DayKey, days: number): DayKey {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function weekdayOfKey(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday, the first day of the Israeli week
}

export function startOfWeek(key: DayKey): DayKey {
  return addDaysToKey(key, -weekdayOfKey(key))
}

export function weekDays(anchor: DayKey): DayKey[] {
  const start = startOfWeek(anchor)
  return Array.from({ length: 7 }, (_, i) => addDaysToKey(start, i))
}

/** Whole weeks (Sunday first) that cover the anchor's month. */
export function monthGrid(anchor: DayKey): DayKey[][] {
  const first = `${anchor.slice(0, 7)}-01`
  const month = anchor.slice(0, 7)
  const weeks: DayKey[][] = []
  let cursor = startOfWeek(first)
  do {
    weeks.push(weekDays(cursor))
    cursor = addDaysToKey(cursor, 7)
  } while (cursor.slice(0, 7) === month)
  return weeks
}

export function shiftAnchor(anchor: DayKey, view: 'month' | 'week', step: number): DayKey {
  if (view === 'week') return addDaysToKey(anchor, step * 7)
  const [y, m] = anchor.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + step, 1))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`
}

/** ISO range [from, to) covering the visible days, for the API. */
export function visibleRange(days: DayKey[]): { from: string; to: string } {
  const from = israelLocalToIso(`${days[0]}T00:00`) ?? ''
  const to = israelLocalToIso(`${addDaysToKey(days[days.length - 1], 1)}T00:00`) ?? ''
  return { from, to }
}

/** The same time of day on another day (drag and drop keeps the hour; 09:00 if there was none). */
export function moveToDay(iso: string | null, day: DayKey): string | null {
  const time = iso ? israelLocalInput(iso).slice(11) : '09:00'
  return israelLocalToIso(`${day}T${time}`)
}
