import {
  fetchOfficeIndicators,
  officeIndicatorsKey,
  type OfficeIndicator,
} from '../lib/queries/officeIndicators'
import { useQuery } from './useQuery'

export { UNIT_BY_INDEX } from '../lib/queries/officeIndicators'
export type { OfficeIndicator }

const NO_INDICATORS: OfficeIndicator[] = []

/**
 * Up to four main indicators of the ministry that holds `kpiOfficeId`'s indexes.
 * Indicators are an extra: if they fail to load, the section stays hidden.
 */
export function useOfficeIndicators(
  kpiOfficeId: number | null,
  startDate: string | null,
  endDate: string | null,
): { indicators: OfficeIndicator[] } {
  const { data } = useQuery(
    kpiOfficeId != null ? officeIndicatorsKey(kpiOfficeId, startDate, endDate) : null,
    () => fetchOfficeIndicators(kpiOfficeId!, startDate, endDate),
  )
  return { indicators: data ?? NO_INDICATORS }
}
