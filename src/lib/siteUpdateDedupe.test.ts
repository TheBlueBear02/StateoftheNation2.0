import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collapseRepeatedUpdates, israelDay } from './siteUpdateDedupe.ts'

const row = (id: number, headline: string, occurred_at: string) => ({ id, headline, occurred_at })

test('the same headline on the same day appears once, newest kept', () => {
  const rows = [
    row(4, 'bus', '2026-12-19T14:27:00Z'),
    row(3, 'bus', '2026-12-19T14:26:00Z'),
    row(2, 'airport', '2026-12-19T13:59:00Z'),
    row(1, 'airport', '2026-12-19T13:54:00Z'),
  ]
  assert.deepEqual(collapseRepeatedUpdates(rows).map((r) => r.id), [4, 2])
})

test('the same headline on another day stays', () => {
  const rows = [row(2, 'bus', '2026-12-19T10:00:00Z'), row(1, 'bus', '2026-12-18T10:00:00Z')]
  assert.equal(collapseRepeatedUpdates(rows).length, 2)
})

test('days change at midnight in Israel', () => {
  assert.equal(israelDay(new Date('2026-12-19T22:30:00Z')), '2026-12-20')
})
