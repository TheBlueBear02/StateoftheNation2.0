import type { GovernmentOption } from '../lib/dbTypes'
import {
  fetchOfficeTermPeople,
  officeTermPeopleKey,
  type OfficePerson,
} from '../lib/queries/officeTermPeople'
import { useQuery } from './useQuery'

export type { OfficePerson }

export type UseOfficeTermPeopleResult = {
  people: OfficePerson[]
  loading: boolean
  error: string | null
}

const NO_PEOPLE: OfficePerson[] = []

/** Every minister and deputy the office had during its government, with dates per role. */
export function useOfficeTermPeople(
  officeId: number | null,
  government: GovernmentOption | null,
  nextStartDate: string | null,
): UseOfficeTermPeopleResult {
  const { data, loading, error } = useQuery(
    officeId != null && government ? officeTermPeopleKey(officeId, government, nextStartDate) : null,
    () => fetchOfficeTermPeople(officeId!, government!, nextStartDate),
  )
  return { people: data ?? NO_PEOPLE, loading, error }
}
