/**
 * What happened to a value a pipeline run staged or published, looked up from
 * its index_data_candidates row now (the run summary only has the status at
 * run time).
 *
 * A run change has no candidate id, so it is matched on index, period label
 * and method. Approving with an edited value rewrites the candidate's value,
 * so when no candidate has the same value, the one reviewed from the
 * dashboard is taken.
 */

export type ChangeReview = 'auto' | 'pending' | 'approved' | 'edited' | 'rejected' | 'superseded'

export type ReviewCandidate = {
  index_id: number
  label: string
  value: number | string
  method: string
  status: string
  reviewed_by: string | null
  reviewed_at: string | null
}

export type ChangeKey = {
  index_id: number
  label: string
  value: number
  method: string
}

export type ChangeReviewInfo = {
  review: ChangeReview
  reviewed_at: string | null
  /** The published value when it differs from the run's value (edited on approve). */
  final_value: number | null
}

const keyOf = (c: { index_id: number; label: string; method: string }) => `${c.index_id}|${c.label}|${c.method}`

export function groupCandidates(cands: ReviewCandidate[]): Map<string, ReviewCandidate[]> {
  const out = new Map<string, ReviewCandidate[]>()
  for (const c of cands) {
    const k = keyOf(c)
    const list = out.get(k) ?? []
    list.push(c)
    out.set(k, list)
  }
  return out
}

export function reviewOf(change: ChangeKey, byKey: Map<string, ReviewCandidate[]>): ChangeReviewInfo | null {
  const list = byKey.get(keyOf(change))
  if (!list?.length) return null
  const cand =
    list.find((c) => Number(c.value) === change.value) ??
    list.find((c) => c.status === 'published' && c.reviewed_by) ??
    list.find((c) => c.status === 'rejected')
  if (!cand) return null

  const value = Number(cand.value)
  const reviewed_at = cand.reviewed_at ?? null
  switch (cand.status) {
    case 'pending':
      return { review: 'pending', reviewed_at: null, final_value: null }
    case 'approved':
      return { review: 'approved', reviewed_at, final_value: null }
    case 'rejected':
      return { review: 'rejected', reviewed_at, final_value: null }
    case 'superseded':
      return { review: 'superseded', reviewed_at, final_value: null }
    case 'published':
      if (!cand.reviewed_by) return { review: 'auto', reviewed_at: null, final_value: null }
      return value === change.value
        ? { review: 'approved', reviewed_at, final_value: null }
        : { review: 'edited', reviewed_at, final_value: value }
    default:
      return null
  }
}
