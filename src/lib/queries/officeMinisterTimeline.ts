import type { GovernmentAppointmentRow, GovernmentMembershipFactionRow } from '../dbTypes'
import {
  buildMinisterTimelineSpans,
  ministerTimelineOfficeIds,
  ministryNameSearchWord,
  type MinisterTimelineSpan,
} from '../fetchOfficeDashboard'
import { officeBudgetMatchKeys } from '../governmentOfficeBudget'
import { db } from './db'

export type OfficeMinisterSpan = MinisterTimelineSpan

type OfficeNameRow = { id: number; name: string | null; knesset_category_name: string | null }

export async function fetchOfficeMinisterTimeline(
  officeId: number,
  officeName: string,
): Promise<OfficeMinisterSpan[]> {
  const client = db()
  // Every government has its own office rows; a ministry is followed by name, with the
  // same renamed-office rules that match it to its budget.
  const keys = officeBudgetMatchKeys(officeName)
  const officeColumns = 'id, name, knesset_category_name'
  // Older names that share the first word (משרד התחבורה, משרד החינוך והתרבות) are
  // narrowed here and checked in ministerTimelineOfficeIds.
  const word = ministryNameSearchWord(officeName)
  const [byName, byCategory, byWord] = await Promise.all([
    client.from('offices').select(officeColumns).in('name', keys),
    client.from('offices').select(officeColumns).in('knesset_category_name', keys),
    word
      ? client
          .from('offices')
          .select(officeColumns)
          .or(`name.ilike.*${word}*,knesset_category_name.ilike.*${word}*`)
      : Promise.resolve({ data: [], error: null }),
  ])
  const officeError = byName.error ?? byCategory.error ?? byWord.error
  if (officeError) throw new Error(officeError.message)
  const officeIds = ministerTimelineOfficeIds(
    [...(byName.data ?? []), ...(byCategory.data ?? []), ...(byWord.data ?? [])] as OfficeNameRow[],
    officeId,
    officeName,
  )

  const { data, error } = await client
    .from('minister_appointments')
    .select('*, person:people(full_name, image_url), office:offices(name, knesset_category_name)')
    .in('office_id', officeIds)
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as GovernmentAppointmentRow[]
  if (rows.length === 0) return []

  const { data: factionData, error: factionError } = await client
    .from('knesset_memberships')
    .select(
      'person_id, faction_id, start_date, end_date, faction:knesset_factions(name, short_name, logo_url, color, is_coalition)',
    )
    .in('person_id', [...new Set(rows.map((row) => row.person_id))])
  if (factionError) throw new Error(factionError.message)
  const memberships = (factionData ?? []) as unknown as GovernmentMembershipFactionRow[]

  return buildMinisterTimelineSpans(rows, memberships)
}

export function officeMinisterTimelineKey(officeId: number, officeName: string): string {
  return `office-minister-timeline:${officeId}:${officeName}`
}
