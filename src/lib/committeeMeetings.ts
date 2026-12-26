export type CommitteeMeetingItem = {
  id: number
  name: string
  typeLabel: string | null
  statusDesc: string | null
}

export type CommitteeMeeting = {
  id: number
  committeeId: number
  committeeName: string
  /** Israel wall-clock start, e.g. `2026-12-17` and `10:00`. */
  date: string
  time: string
  cancelled: boolean
  closed: boolean
  items: CommitteeMeetingItem[]
}

export type CommitteeMeetingRow = {
  id: number
  start_at: string
  status_desc: string | null
  session_type_desc: string | null
  knesset_committees: { id: number; name: string }
  knesset_committee_session_items:
    | {
        id: number
        name: string | null
        ordinal: number | null
        item_type_id: number | null
        item_type_desc: string | null
        status_desc: string | null
      }[]
    | null
}

/**
 * The committees pipeline stores Israel wall-clock times with a fixed +03:00 offset,
 * so winter meetings sit one hour early in the DB. Reading them back at the same fixed
 * offset gives the official hour all year. (Checked against the Knesset API, Dec 2026.)
 * If the pipeline starts storing real offsets, change this to `Asia/Jerusalem`.
 */
const STORED_TZ = 'Etc/GMT-3'
const STORED_OFFSET = '+03:00'
const ISRAEL_TZ = 'Asia/Jerusalem'

function wallClock(date: Date, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

/** The current Israel time, written the way the pipeline writes `start_at`. */
export function storedNow(now = new Date()): string {
  const { date, time } = wallClock(now, ISRAEL_TZ)
  return `${date}T${time}:00${STORED_OFFSET}`
}

/** Type 11 is left out: it has no name in the Knesset's own lookup table, so it gets no label. */
const ITEM_TYPE_LABELS: Record<number, string> = { 2: 'הצעת חוק', 6000: 'פעולה לפי חוק' }

export function mapMeeting(row: CommitteeMeetingRow): CommitteeMeeting {
  const items = [...(row.knesset_committee_session_items ?? [])]
    .sort((a, b) => (a.ordinal ?? Infinity) - (b.ordinal ?? Infinity) || a.id - b.id)
    .flatMap((item) => {
      const name = item.name?.trim()
      if (!name) return []
      const known = item.item_type_id != null ? ITEM_TYPE_LABELS[item.item_type_id] : undefined
      return [{ id: item.id, name, typeLabel: known ?? item.item_type_desc, statusDesc: item.status_desc }]
    })
  return {
    id: row.id,
    committeeId: row.knesset_committees.id,
    committeeName: row.knesset_committees.name,
    ...wallClock(new Date(row.start_at), STORED_TZ),
    cancelled: row.status_desc === 'מבוטלת',
    closed: row.session_type_desc === 'חסויה',
    items,
  }
}

/** `היום`, `מחר` or `יום ה׳ 24.12`. */
export function meetingDayLabel(date: string, now = new Date()): string {
  const day = new Date(`${date}T00:00:00Z`)
  const today = new Date(`${wallClock(now, ISRAEL_TZ).date}T00:00:00Z`)
  const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000)
  if (diff === 0) return 'היום'
  if (diff === 1) return 'מחר'
  const weekday = new Intl.DateTimeFormat('he-IL', { weekday: 'short', timeZone: 'UTC' }).format(day)
  return `${weekday} ${day.getUTCDate()}.${day.getUTCMonth() + 1}`
}
