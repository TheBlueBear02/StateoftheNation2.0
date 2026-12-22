import { useEffect, useState } from 'react'
import { compositionSnapshotDate } from '../lib/governmentSnapshot'
import {
  buildOfficeTermPeople,
  officePersonKey,
  type OfficePersonKind,
  type OfficeRole,
} from '../lib/officeTermPeople'
import {
  supabase,
  supabaseConfigError,
  type GovernmentAppointmentRow,
  type GovernmentMembershipFactionRow,
  type GovernmentOption,
} from '../lib/supabase'
import { buildFactionMap, normalizeAppointments } from './useGovernmentMinisters'

export type OfficePerson = {
  key: string
  personId: number
  kind: OfficePersonKind
  fullName: string
  imageUrl: string | null
  officeName: string
  factionId: number | null
  factionName: string | null
  factionColor: string | null
  roles: OfficeRole[]
}

export type UseOfficeTermPeopleResult = {
  people: OfficePerson[]
  loading: boolean
  error: string | null
}

/** Every minister and deputy the office had during its government, with dates per role. */
export function useOfficeTermPeople(
  officeId: number | null,
  government: GovernmentOption | null,
  nextStartDate: string | null,
): UseOfficeTermPeopleResult {
  const [people, setPeople] = useState<OfficePerson[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      setPeople([])

      if (officeId == null || !government) {
        setLoading(false)
        return
      }
      if (supabaseConfigError || !supabase) {
        setError(supabaseConfigError ?? 'Supabase client is not configured')
        setLoading(false)
        return
      }

      const { data, error: rowsError } = await supabase
        .from('minister_appointments')
        // `*` so the page still loads where position_type_id has not been added yet.
        .select('*, person:people(full_name, image_url), office:offices(name, knesset_category_name)')
        .eq('government_id', government.id)
        .eq('office_id', officeId)
      if (cancelled) return
      if (rowsError) {
        setError(rowsError.message)
        setLoading(false)
        return
      }

      const rows = (data ?? []) as unknown as GovernmentAppointmentRow[]
      const refDate = compositionSnapshotDate(government.endDate, nextStartDate)
      const personIds = [...new Set(rows.map((row) => row.person_id))]

      const { data: factionData, error: factionError } = await supabase
        .from('knesset_memberships')
        .select(
          'person_id, faction_id, start_date, end_date, faction:knesset_factions(name, short_name, logo_url, color, is_coalition)',
        )
        .in('person_id', personIds)
        .lte('start_date', refDate)
      if (cancelled) return
      if (factionError) {
        setError(factionError.message)
        setLoading(false)
        return
      }

      // Party as of the person's last day in the office, not the end of the government.
      const lastDay = new Map<number, string>()
      for (const row of rows) {
        const end = row.end_date?.slice(0, 10) ?? refDate
        if (end > (lastDay.get(row.person_id) ?? '')) lastDay.set(row.person_id, end)
      }
      const factionRows = ((factionData ?? []) as unknown as GovernmentMembershipFactionRow[]).filter(
        (row) => (row.start_date ?? '') <= (lastDay.get(row.person_id) ?? refDate),
      )

      const appointments = normalizeAppointments(rows, buildFactionMap(factionRows))
      const kindOf = (roleKind: string): OfficePersonKind =>
        roleKind === 'deputyMinister' ? 'deputy' : 'minister'
      const termPeople = buildOfficeTermPeople(
        appointments.map((appointment, i) => ({
          personId: appointment.personId,
          kind: kindOf(appointment.roleKind),
          title: appointment.roleTitle,
          startDate: rows[i]!.start_date,
          endDate: rows[i]!.end_date,
        })),
        government.endDate ? refDate : null,
      )

      const byPerson = new Map(appointments.map((appointment) => [appointment.personId, appointment]))
      setPeople(
        termPeople.map((person) => {
          const info = byPerson.get(person.personId)!
          return {
            key: officePersonKey(person.personId, person.kind),
            personId: person.personId,
            kind: person.kind,
            fullName: info.fullName,
            imageUrl: info.imageUrl,
            officeName: info.officeName,
            factionId: info.factionId,
            factionName: info.factionName,
            factionColor: info.factionColor,
            roles: person.roles,
          }
        }),
      )
      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [officeId, government, nextStartDate])

  return { people, loading, error }
}
