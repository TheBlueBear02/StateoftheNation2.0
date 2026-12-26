import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { groupCandidates, reviewOf, type ReviewCandidate } from './runChangeReview.ts'

const change = { index_id: 7, label: '2023', value: 302946, method: 'llm' }
const cand = (over: Partial<ReviewCandidate>): ReviewCandidate => ({
  index_id: 7,
  label: '2023',
  value: 302946,
  method: 'llm',
  status: 'pending',
  reviewed_by: null,
  reviewed_at: null,
  ...over,
})
const review = (...cands: ReviewCandidate[]) => reviewOf(change, groupCandidates(cands))

describe('runChangeReview', () => {
  it('pending, auto-published, approved, rejected, superseded', () => {
    assert.equal(review(cand({}))?.review, 'pending')
    assert.equal(review(cand({ status: 'published' }))?.review, 'auto')
    const at = '2026-12-18T10:00:00Z'
    assert.deepEqual(review(cand({ status: 'published', reviewed_by: 'dashboard-edit', reviewed_at: at })), {
      review: 'approved',
      reviewed_at: at,
      final_value: null,
    })
    assert.equal(review(cand({ status: 'rejected', reviewed_by: 'dashboard-edit' }))?.review, 'rejected')
    assert.equal(review(cand({ status: 'superseded' }))?.review, 'superseded')
  })

  it('numeric strings from PostgREST match', () => {
    assert.equal(review(cand({ value: '302946', status: 'published' }))?.review, 'auto')
  })

  it('approved with an edited value', () => {
    const r = review(cand({ value: 303000, status: 'published', reviewed_by: 'dashboard-edit' }))
    assert.equal(r?.review, 'edited')
    assert.equal(r?.final_value, 303000)
  })

  it('exact value wins over another reviewed candidate for the same period', () => {
    const r = review(
      cand({ value: 1, status: 'published', reviewed_by: 'dashboard-edit' }),
      cand({ status: 'rejected', reviewed_by: 'dashboard-edit' }),
    )
    assert.equal(r?.review, 'rejected')
  })

  it('no candidate for the period, other method or other index', () => {
    assert.equal(review(), null)
    assert.equal(review(cand({ method: 'api' })), null)
    assert.equal(review(cand({ index_id: 8 })), null)
    assert.equal(review(cand({ value: 1 })), null)
  })
})
