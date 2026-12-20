import {
  buildSnapshotRows,
  compositionSnapshotDate,
  nextGovernmentStart,
  normalizeDate,
} from './governmentSnapshot.ts'
import type { GovernmentAppointmentRow, GovernmentOption, OfficeRow } from './supabase.ts'

export type GovernmentHistoryPoint = {
  governmentId: number
  governmentNumber: number
  year: number | null
  officeCount: number
  peopleCount: number
  womenPct: number | null
}

export type GovernmentHistoryAppointment = Pick<
  GovernmentAppointmentRow,
  'id' | 'person_id' | 'government_id' | 'office_id' | 'start_date' | 'end_date'
> & {
  office: OfficeRow | OfficeRow[] | null
}

function unwrapOffice(
  value: GovernmentHistoryAppointment['office'],
): OfficeRow | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function officeName(row: GovernmentHistoryAppointment): string {
  const office = unwrapOffice(row.office)
  return office?.knesset_category_name?.trim() || office?.name?.trim() || 'משרד ללא שם'
}

function termYear(startDate: string | null): number | null {
  const year = startDate ? Number(startDate.slice(0, 4)) : NaN
  return Number.isInteger(year) ? year : null
}

/** Share of women among the people in the snapshot, rounded to an integer. */
export function womenPercent(
  personIds: readonly number[],
  genderByPerson: ReadonlyMap<number, string | null>,
): number | null {
  if (personIds.length === 0) return null
  if (!personIds.some((id) => genderByPerson.get(id))) return null
  const women = personIds.filter((id) => genderByPerson.get(id) === 'נקבה').length
  return Math.round((women / personIds.length) * 100)
}

/**
 * Points to label: the first and last government, plus a government once its
 * start year is at least `step` years after the previous labeled year.
 */
export function historyLabelIndexes(
  years: readonly (number | null)[],
  step = 2,
): number[] {
  if (years.length === 0) return []
  const picked: number[] = []
  let lastYear = -Infinity
  years.forEach((year, index) => {
    const edge = index === 0 || index === years.length - 1
    if (year == null && !edge) return
    if ((edge || year! >= lastYear + step) && picked[picked.length - 1] !== index) {
      picked.push(index)
      lastYear = year ?? lastYear
    }
  })
  return picked
}

export function buildGovernmentHistoryPoint(
  government: GovernmentOption,
  appointments: readonly GovernmentHistoryAppointment[],
  genderByPerson: ReadonlyMap<number, string | null>,
  nextStartDate: string | null,
): GovernmentHistoryPoint | null {
  const preferred = compositionSnapshotDate(government.endDate, nextStartDate)
  const { rows } = buildSnapshotRows(
    appointments.filter((row) => row.government_id === government.id) as GovernmentAppointmentRow[],
    preferred,
  )
  if (rows.length === 0) return null

  const offices = new Set(rows.map((row) => `${row.office_id ?? 'none'}-${officeName(row)}`))
  const people = [...new Set(rows.map((row) => row.person_id))]

  return {
    governmentId: government.id,
    governmentNumber: government.governmentNumber,
    year: termYear(normalizeDate(government.startDate)),
    officeCount: offices.size,
    peopleCount: people.length,
    womenPct: womenPercent(people, genderByPerson),
  }
}

/** Oldest government first. Terms with no appointments on the snapshot day are skipped. */
export function buildGovernmentHistory(
  governments: readonly GovernmentOption[],
  appointments: readonly GovernmentHistoryAppointment[],
  genderByPerson: ReadonlyMap<number, string | null>,
): GovernmentHistoryPoint[] {
  const ordered = [...governments].sort((a, b) => a.governmentNumber - b.governmentNumber)
  const points: GovernmentHistoryPoint[] = []
  for (const government of ordered) {
    const point = buildGovernmentHistoryPoint(
      government,
      appointments,
      genderByPerson,
      nextGovernmentStart(ordered, government.governmentNumber),
    )
    if (point) points.push(point)
  }
  return points
}
