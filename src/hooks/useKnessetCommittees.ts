import type { KnessetCommittee } from '../lib/committeeTypes'
import {
  fetchKnessetCommittees,
  knessetCommitteesKey,
} from '../lib/queries/knessetCommittees'
import { useQuery } from './useQuery'

export type UseKnessetCommitteesResult = {
  committees: KnessetCommittee[]
  loading: boolean
  error: string | null
}

const NO_COMMITTEES: KnessetCommittee[] = []

/** Committees of one Knesset. `enabled = false` waits (and reports loading) until the caller is ready. */
export function useKnessetCommittees(
  knessetId: number | null,
  enabled = true,
): UseKnessetCommitteesResult {
  const { data, loading, error } = useQuery(
    enabled && knessetId != null ? knessetCommitteesKey(knessetId) : null,
    () => fetchKnessetCommittees(knessetId!),
  )
  return { committees: data ?? NO_COMMITTEES, loading: !enabled || loading, error }
}
