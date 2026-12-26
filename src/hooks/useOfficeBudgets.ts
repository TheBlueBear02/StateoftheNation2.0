import type { OfficeBudgetSnapshot } from '../lib/governmentOfficeBudget'
import { fetchOfficeBudgets, officeBudgetsKey } from '../lib/queries/officeBudgets'
import { useQuery } from './useQuery'

export type UseOfficeBudgetsResult = {
  byOfficeId: Map<number, OfficeBudgetSnapshot>
  byOfficeName: Map<string, OfficeBudgetSnapshot>
  loading: boolean
  error: string | null
}

const NO_BY_ID = new Map<number, OfficeBudgetSnapshot>()
const NO_BY_NAME = new Map<string, OfficeBudgetSnapshot>()

/**
 * Budget series for every office. The data covers all offices, so it is fetched once and
 * shared; it waits until the caller has offices to show (`officeIds` not empty).
 */
export function useOfficeBudgets(officeIds: number[]): UseOfficeBudgetsResult {
  const { data, loading, error } = useQuery(
    officeIds.length > 0 ? officeBudgetsKey : null,
    fetchOfficeBudgets,
  )
  return {
    byOfficeId: data?.byOfficeId ?? NO_BY_ID,
    byOfficeName: data?.byOfficeName ?? NO_BY_NAME,
    loading,
    error,
  }
}
