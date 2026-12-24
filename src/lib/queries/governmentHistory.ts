import type { GovernmentAppointmentRow, OfficeRow } from '../dbTypes'
import {
  buildGovernmentHistory,
  type GovernmentHistoryAppointment,
  type GovernmentHistoryPoint,
} from '../governmentHistory'
import { db, throwIfError, unwrapRelation } from './db'
import { fetchGovernments } from './terms'

const PAGE = 1000

type HistoryAppointmentRow = Pick<
  GovernmentAppointmentRow,
  'id' | 'person_id' | 'government_id' | 'office_id' | 'start_date' | 'end_date'
> & {
  office: OfficeRow | OfficeRow[] | null
  person: { gender: string | null } | { gender: string | null }[] | null
}

const SELECT =
  'id, person_id, government_id, office_id, start_date, end_date, office:offices(name, knesset_category_name), person:people(gender)'

/** Every minister appointment with the person's gender: first page with a count, the rest in parallel. */
async function fetchAllAppointments(): Promise<HistoryAppointmentRow[]> {
  const client = db()
  const page = (from: number) =>
    client
      .from('minister_appointments')
      .select(SELECT, { count: from === 0 ? 'exact' : undefined })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)

  const first = await page(0)
  throwIfError(first.error)
  const rows = (first.data ?? []) as unknown as HistoryAppointmentRow[]
  const total = first.count ?? rows.length

  const rest = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 1) }, (_, i) => page((i + 1) * PAGE)),
  )
  for (const result of rest) {
    throwIfError(result.error)
    rows.push(...((result.data ?? []) as unknown as HistoryAppointmentRow[]))
  }
  return rows
}

export const governmentHistoryKey = 'government-history'

/** End-of-term office, people and women figures for every government (small, chart-ready). */
export async function fetchGovernmentHistory(): Promise<GovernmentHistoryPoint[]> {
  const [governments, rows] = await Promise.all([fetchGovernments(), fetchAllAppointments()])
  const genders = new Map<number, string | null>()
  const appointments: GovernmentHistoryAppointment[] = rows.map(({ person, ...row }) => {
    genders.set(row.person_id, unwrapRelation(person)?.gender ?? null)
    return row
  })
  return buildGovernmentHistory(governments, appointments, genders)
}
