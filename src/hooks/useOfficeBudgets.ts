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

  const key = [...new Set(officeIds.filter((id) => id != null))].sort((a, b) => a - b).join(',')

  useEffect(() => {
    let cancelled = false
    const ids = key ? key.split(',').map(Number) : []

    if (ids.length === 0) {
      setByOfficeId(new Map())
      setByOfficeName(new Map())
      setLoading(false)
      setError(null)
      return
    }

    void (async () => {
      setLoading(true)
      setError(null)
      const result = await fetchOfficeBudgetSnapshots(ids)
      if (cancelled) return
      setByOfficeId(result.byOfficeId)
      setByOfficeName(result.byOfficeName)
      setError(result.error)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [key])

  return { byOfficeId, byOfficeName, loading, error }
}