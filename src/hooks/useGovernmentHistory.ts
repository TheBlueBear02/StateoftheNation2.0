import type { GovernmentHistoryPoint } from '../lib/governmentHistory'
import { fetchGovernmentHistory, governmentHistoryKey } from '../lib/queries/governmentHistory'
import { useQuery } from './useQuery'

export type UseGovernmentHistoryResult = {
  points: GovernmentHistoryPoint[]
  loading: boolean
  error: string | null
}

const NO_POINTS: GovernmentHistoryPoint[] = []

/** End-of-term office, people, and women figures for every government. */
export function useGovernmentHistory(): UseGovernmentHistoryResult {
  const { data, loading, error } = useQuery(governmentHistoryKey, fetchGovernmentHistory)
  return { points: data ?? NO_POINTS, loading, error }
}
