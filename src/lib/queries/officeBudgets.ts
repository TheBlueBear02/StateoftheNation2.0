import { fetchOfficeBudgetSnapshots } from '../fetchOfficeBudgetSnapshots'
import type { OfficeBudgetSnapshot } from '../governmentOfficeBudget'

export type OfficeBudgets = {
  byOfficeId: Map<number, OfficeBudgetSnapshot>
  byOfficeName: Map<string, OfficeBudgetSnapshot>
}

export const officeBudgetsKey = 'office-budgets'

/** Every office's budget series (one request set for all governments). */
export async function fetchOfficeBudgets(): Promise<OfficeBudgets> {
  const result = await fetchOfficeBudgetSnapshots()
  if (result.error) throw new Error(result.error)
  return { byOfficeId: result.byOfficeId, byOfficeName: result.byOfficeName }
}
