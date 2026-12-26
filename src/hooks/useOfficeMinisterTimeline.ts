import {
  fetchOfficeMinisterTimeline,
  officeMinisterTimelineKey,
  type OfficeMinisterSpan,
} from '../lib/queries/officeMinisterTimeline'
import { useQuery } from './useQuery'

export type { OfficeMinisterSpan }

const NO_SPANS: OfficeMinisterSpan[] = []

/**
 * Every head of the ministry on record, across governments, oldest first. Null inputs load nothing.
 * An extra: if it fails to load, the page stays without the strip and the list.
 */
export function useOfficeMinisterTimeline(
  officeId: number | null,
  officeName: string | null,
): OfficeMinisterSpan[] {
  const { data } = useQuery(
    officeId != null && officeName ? officeMinisterTimelineKey(officeId, officeName) : null,
    () => fetchOfficeMinisterTimeline(officeId!, officeName!),
  )
  return data ?? NO_SPANS
}
