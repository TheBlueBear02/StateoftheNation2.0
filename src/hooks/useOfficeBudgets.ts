import { useEffect, useState } from 'react'
import { fetchOfficeBudgetSnapshots } from '../lib/fetchOfficeBudgetSnapshots'
import type { OfficeBudgetSnapshot } from '../lib/governmentOfficeBudget'

export type UseOfficeBudgetsResult = {
  byOfficeId: Map<number, OfficeBudgetSnapshot>
  byOfficeName: Map<string, OfficeBudgetSnapshot>
  loading: boolean
  error: string | null
}

export function useOfficeBudgets(officeIds: number[]): UseOfficeBudgetsResult {
  const [byOfficeId, setByOfficeId] = useState<Map<number, OfficeBudgetSnapshot>>(new Map())
  const [byOfficeName, setByOfficeName] = useState<Map<string, OfficeBudgetSnapshot>>(new Map())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The fetch returns every office's budgets, so it runs once and not again per government.
  const enabled = officeIds.length > 0

  useEffect(() => {
    let cancelled = false

    if (!enabled) {
      setByOfficeId(new Map())
      setByOfficeName(new Map())
      setLoading(false)
      setError(null)
      return
    }

    void (async () => {
      setLoading(true)
      setError(null)
      const result = await fetchOfficeBudgetSnapshots()
      if (cancelled) return
      setByOfficeId(result.byOfficeId)
      setByOfficeName(result.byOfficeName)
      setError(result.error)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [enabled])

  return { byOfficeId, byOfficeName, loading, error }
}