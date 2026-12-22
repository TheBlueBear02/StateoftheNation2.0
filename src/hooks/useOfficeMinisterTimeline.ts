import { useEffect, useState } from 'react'
import { partyColorForEra, shortFactionLabel } from '../lib/fetchOfficeDashboard'
import { officeBudgetMatchKeys } from '../lib/governmentOfficeBudget'
import { buildMinisterTimeline, type MinisterSpan } from '../lib/officeMinisterTimeline'
import {
  supabase,
  supabaseConfigError,
  type GovernmentAppointmentRow,
  type GovernmentMembershipFactionRow,
} from '../lib/supabase'
import { buildFactionMap, normalizeAppointments } from './useGovernmentMinisters'

export type OfficeMinisterSpan = MinisterSpan & {
  fullName: string
  imageUrl: string | null
  factionName: string | null
  factionColor: string
}

type OfficeNameRow = { id: number; name: string | null; knesset_category_name: string | null }

async function fetchTimeline(officeId: number, officeName: string): Promise<OfficeMinisterSpan[]> {
  const db = supabase!
  // Every government has its own office rows; a ministry is followed by name, with the
  // same renamed-office rules that match it to its budget.
  const keys = officeBudgetMatchKeys(officeName)
  const officeColumns = 'id, name, knesset_category_name'
  const [byName, byCategory] = await Promise.all([
    db.from('offices').select(officeColumns).in('name', keys),
    db.from('offices').select(officeColumns).in('knesset_category_name', keys),
  ])
  const officeError = byName.error ?? byCategory.error
  if (officeError) throw new Error(officeError.message)
  const officeIds = new Set([officeId])
  for (const row of [...(byName.data ?? []), ...(byCategory.data ?? [])] as OfficeNameRow[]) {
    const shown = row.knesset_category_name?.trim() || row.name?.trim() || ''
    if (officeBudgetMatchKeys(shown).some((key) => keys.includes(key))) officeIds.add(row.id)
  }

  const { data, error } = await db
    .from('minister_appointments')
    .select('*, person:people(full_name, image_url), office:offices(name, knesset_category_name)')
    .in('office_id', [...officeIds])
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as GovernmentAppointmentRow[]
  const info = new Map(normalizeAppointments(rows, new Map()).map((item) => [item.id, item]))
  const people = new Map([...info.values()].map((item) => [item.personId, item]))

  const spans = buildMinisterTimeline(
    rows.map((row) => ({
      personId: row.person_id,
      dutyDesc: row.duty_desc,
      officeName: info.get(row.id)!.officeName,
      positionTypeId: row.position_type_id ?? null,
      isActing: Boolean(row.is_acting),
      startDate: row.start_date,
      endDate: row.end_date,
    })),
  )
  if (spans.length === 0) return []

  const { data: factionData, error: factionError } = await db
    .from('knesset_memberships')
    .select(
      'person_id, faction_id, start_date, end_date, faction:knesset_factions(name, short_name, logo_url, color, is_coalition)',
    )
    .in('person_id', [...new Set(spans.map((span) => span.personId))])
  if (factionError) throw new Error(factionError.message)
  const memberships = (factionData ?? []) as unknown as GovernmentMembershipFactionRow[]

  return spans.map((span) => {
    // Party on the day the person took the ministry.
    const known = memberships.filter(
      (row) => row.person_id === span.personId && (row.start_date ?? '') <= span.startDate,
    )
    const faction = buildFactionMap(known).get(span.personId)
    const person = people.get(span.personId)!
    // Short party names and one color per party, as in the homepage's minister band.
    const factionName = shortFactionLabel(null, faction?.factionName)
    return {
      ...span,
      fullName: person.fullName,
      imageUrl: person.imageUrl,
      factionName,
      factionColor: partyColorForEra(factionName, faction?.factionColor),
    }
  })
}

/** Every head of the ministry on record, across governments, oldest first. Null inputs load nothing. */
export function useOfficeMinisterTimeline(
  officeId: number | null,
  officeName: string | null,
): OfficeMinisterSpan[] {
  const [spans, setSpans] = useState<OfficeMinisterSpan[]>([])

  useEffect(() => {
    let cancelled = false
    setSpans([])
    if (officeId == null || !officeName || supabaseConfigError || !supabase) return
    fetchTimeline(officeId, officeName)
      .then((result) => {
        if (!cancelled) setSpans(result)
      })
      // An extra: if it fails to load, the page stays without the strip and the list.
      .catch((error: unknown) => console.error('Office minister timeline failed to load', error))
    return () => {
      cancelled = true
    }
  }, [officeId, officeName])

  return spans
}
