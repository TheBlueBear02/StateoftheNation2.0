'use client'

import { formatCurrentTermLabel } from '../lib/termLabel'
import { findActive } from '../lib/queries/terms'
import { useGovernmentList } from './useGovernmentList'
import { useKnessetList } from './useKnessetList'

/**
 * Header line for the active government and Knesset (`knessets.is_active`, `governments.is_active`).
 * Built from the cached term lists, so it costs no extra request; server-rendered pages seed
 * those lists and refresh them in the background once they are stale.
 */
export function useCurrentTermLabel(): string {
  const { knessets } = useKnessetList()
  const { governments } = useGovernmentList()
  return formatCurrentTermLabel(
    findActive(governments)?.governmentNumber ?? null,
    findActive(knessets)?.knessetNumber ?? null,
  )
}
