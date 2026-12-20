import type { GovernmentAppointmentRow, GovernmentOption } from './supabase'

export function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function normalizeDate(value: string | null | undefined): string | null {
  return value?.slice(0, 10) ?? null
}

function dayBefore(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

/** Start date of the government that follows `governmentNumber`, if any. */
export function nextGovernmentStart(
  governments: readonly Pick<GovernmentOption, 'governmentNumber' | 'startDate'>[],
  governmentNumber: number,
): string | null {
  let next: Pick<GovernmentOption, 'governmentNumber' | 'startDate'> | null = null
  for (const government of governments) {
    if (government.governmentNumber <= governmentNumber) continue
    if (!next || government.governmentNumber < next.governmentNumber) next = government
  }
  return normalizeDate(next?.startDate)
}

/**
 * Day used for the end-of-term snapshot. A stored end date that runs past the
 * next government's start is read on the day before that next government began.
 */
export function compositionSnapshotDate(
  endDate: string | null | undefined,
  nextStartDate: string | null | undefined,
  today = toDateString(new Date()),
): string {
  const end = normalizeDate(endDate) ?? today
  const nextStart = normalizeDate(nextStartDate)
  if (nextStart && end > nextStart) return dayBefore(nextStart)
  return end
}

export function isActiveAtSnapshot(row: GovernmentAppointmentRow, refDate: string): boolean {
  const startDate = normalizeDate(row.start_date)
  const endDate = normalizeDate(row.end_date)

  if (startDate && startDate > refDate) return false
  return !endDate || endDate >= refDate
}

function latestAppointmentDate(
  rows: GovernmentAppointmentRow[],
  upperBound?: string,
): string | null {
  let latest: string | null = null

  for (const row of rows) {
    const date = normalizeDate(row.end_date) ?? normalizeDate(row.start_date)
    if (!date || (upperBound && date > upperBound)) continue
    if (!latest || date > latest) latest = date
  }

  return latest
}

export function dedupeAppointmentRows(
  rows: GovernmentAppointmentRow[],
): GovernmentAppointmentRow[] {
  const byPersonAndOffice = new Map<string, GovernmentAppointmentRow>()

  for (const row of rows) {
    const key = `${row.person_id}-${row.office_id ?? 'none'}`
    const existing = byPersonAndOffice.get(key)

    if (!existing) {
      byPersonAndOffice.set(key, row)
      continue
    }

    const existingStart = existing.start_date ?? ''
    const rowStart = row.start_date ?? ''
    if (rowStart > existingStart) byPersonAndOffice.set(key, row)
  }

  return [...byPersonAndOffice.values()]
}

export function buildSnapshotRows(
  rows: GovernmentAppointmentRow[],
  preferredRefDate: string,
): { rows: GovernmentAppointmentRow[]; refDate: string } {
  const preferredRows = rows.filter((row) => isActiveAtSnapshot(row, preferredRefDate))

  if (preferredRows.length > 0) {
    return { rows: dedupeAppointmentRows(preferredRows), refDate: preferredRefDate }
  }

  const fallbackRefDate =
    latestAppointmentDate(rows, preferredRefDate) ??
    latestAppointmentDate(rows) ??
    preferredRefDate
  const fallbackRows = rows.filter((row) => isActiveAtSnapshot(row, fallbackRefDate))

  return {
    rows: dedupeAppointmentRows(fallbackRows.length > 0 ? fallbackRows : rows),
    refDate: fallbackRefDate,
  }
}
