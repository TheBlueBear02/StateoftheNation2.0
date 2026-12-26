import type { OfficeKpiCandidate } from '../../../lib/officeKpiPipeline'

/**
 * The values approve-all can publish, oldest first so the newest one sets the source link last.
 * A period with several competing values needs a person to choose, so all of them are skipped.
 */
export function bulkApprovable<T extends Pick<OfficeKpiCandidate, 'recordedAt'>>(
  candidates: T[],
): { list: T[]; skipped: number } {
  const day = (c: T) => c.recordedAt.slice(0, 10)
  const count = new Map<string, number>()
  for (const c of candidates) count.set(day(c), (count.get(day(c)) ?? 0) + 1)
  const list = candidates.filter((c) => count.get(day(c)) === 1).sort((a, b) => day(a).localeCompare(day(b)))
  return { list, skipped: candidates.length - list.length }
}
