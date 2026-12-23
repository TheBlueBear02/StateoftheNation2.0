import { useQuery } from './useQuery'
import { fetchGovernments, governmentsKey } from '../lib/queries/terms'
import type { GovernmentOption } from '../lib/dbTypes'

export type UseGovernmentListResult = {
  governments: GovernmentOption[]
  loading: boolean
  error: string | null
}

export function formatGovernmentLabel(government: GovernmentOption): string {
  const startYear = government.startDate
    ? new Date(government.startDate).getFullYear()
    : '?'
  const endYear = government.endDate
    ? new Date(government.endDate).getFullYear()
    : 'היום'

  return `הממשלה ה-${government.governmentNumber} (${endYear}–${startYear})`
}

const NO_GOVERNMENTS: GovernmentOption[] = []

/** All governments, newest first (shared cache: fetched once per session). */
export function useGovernmentList(): UseGovernmentListResult {
  const { data, loading, error } = useQuery(governmentsKey, fetchGovernments)
  return { governments: data ?? NO_GOVERNMENTS, loading, error }
}
