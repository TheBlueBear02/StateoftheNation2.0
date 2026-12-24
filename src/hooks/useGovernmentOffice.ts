import {
  fetchGovernmentOffice,
  governmentOfficeKey,
  type GovernmentOfficeRecord,
} from '../lib/queries/governmentOffice'
import { useQuery } from './useQuery'

export type { GovernmentOfficeRecord }

export type UseGovernmentOfficeResult = {
  office: GovernmentOfficeRecord | null
  loading: boolean
  error: string | null
  missing: boolean
}

/** Resolve one ministry row and the single government that appointed people to it. */
export function useGovernmentOffice(officeId: number | null): UseGovernmentOfficeResult {
  const { data, loading, error } = useQuery(
    officeId != null ? governmentOfficeKey(officeId) : null,
    () => fetchGovernmentOffice(officeId!),
  )
  return {
    office: data ?? null,
    loading,
    error,
    missing: officeId == null || data === null,
  }
}
