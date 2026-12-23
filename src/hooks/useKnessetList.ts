import { useQuery } from './useQuery'
import { fetchKnessets, knessetsKey } from '../lib/queries/terms'
import type { KnessetOption } from '../lib/dbTypes'

export type UseKnessetListResult = {
  knessets: KnessetOption[]
  loading: boolean
  error: string | null
}

export function formatKnessetTitle(term: KnessetOption): string {
  return `הכנסת ה-${term.knessetNumber}`
}

export function formatKnessetMembersTitle(term: KnessetOption): string {
  return `חברי הכנסת ה-${term.knessetNumber}`
}

export function formatKnessetLabel(term: KnessetOption): string {
  const startYear = term.startDate
    ? new Date(term.startDate).getFullYear()
    : '?'
  const endYear = term.endDate
    ? new Date(term.endDate).getFullYear()
    : 'היום'

  return `הכנסת ה-${term.knessetNumber} (${startYear}–${endYear})`
}

const NO_KNESSETS: KnessetOption[] = []

/** All Knesset terms, newest first (shared cache: fetched once per session). */
export function useKnessetList(): UseKnessetListResult {
  const { data, loading, error } = useQuery(knessetsKey, fetchKnessets)
  return { knessets: data ?? NO_KNESSETS, loading, error }
}
