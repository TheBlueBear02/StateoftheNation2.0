import { useMemo } from 'react'
import type { KnessetOption } from '../lib/dbTypes'
import { buildFactionGroups, type FactionGroup } from '../lib/factionGroups'
import {
  fetchKnessetMembers,
  knessetMembersKey,
  type KnessetMember,
} from '../lib/queries/knessetMembers'
import { useQuery } from './useQuery'

export type { KnessetMember }

export type UseKnessetMembersResult = {
  members: KnessetMember[]
  factionGroups: FactionGroup[]
  hasCoalitionData: boolean
  loading: boolean
  error: string | null
}

const NO_MEMBERS: KnessetMember[] = []

export function useKnessetMembers(term: KnessetOption | null): UseKnessetMembersResult {
  const { data, loading, error } = useQuery(
    term ? knessetMembersKey(term) : null,
    () => fetchKnessetMembers(term!),
  )
  const members = data ?? NO_MEMBERS

  const hasCoalitionData = useMemo(
    () => members.some((member) => member.isCoalition),
    [members],
  )

  const factionGroups = useMemo(
    () => buildFactionGroups(members, { splitByBloc: hasCoalitionData }),
    [members, hasCoalitionData],
  )

  return { members, factionGroups, hasCoalitionData, loading, error }
}
