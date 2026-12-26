import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { coverageOf, healthOf, nextKey, overduePeriods, yearKeys } from './adminCoverage.ts'

const yearly = { frequency: 'yearly' as const, release: { window: '03-01..07-31' } }
const monthly = { frequency: 'monthly' as const, release: { min_lag_days: 3, max_lag_days: 30 } }
const day = (s: string) => new Date(`${s}T12:00:00`)

describe('adminCoverage', () => {
  it('yearly: data, gap, overdue, expected, future, none', () => {
    const input = { ...yearly, points: ['2019-01-01', '2021-01-01', '2023-01-01'], pending: [] }
    const s = coverageOf(input, day('2025-05-10'))
    assert.equal(s('2018'), 'none')
    assert.equal(s('2019'), 'data')
    assert.equal(s('2020'), 'gap')
    assert.equal(s('2024'), 'expected') // 2024 window = 2025-03-01..07-31
    assert.equal(s('2025'), 'future')
    const later = coverageOf(input, day('2025-09-01'))
    assert.equal(later('2024'), 'overdue')
  })

  it('pending wins over missing', () => {
    const input = { ...yearly, points: ['2023-01-01'], pending: ['2024-01-01'] }
    assert.equal(coverageOf(input, day('2025-09-01'))('2024'), 'pending')
  })

  it('monthly keys from month-end dates', () => {
    const input = { ...monthly, points: ['2025-08-31', '2025-09-30'], pending: [] }
    const s = coverageOf(input, day('2025-11-15'))
    assert.equal(s('2025-09'), 'data')
    assert.equal(s('2025-10'), 'expected') // window Nov 3..Nov 30
    assert.equal(s('2025-11'), 'future')
    assert.equal(yearKeys(2025, 'monthly').length, 12)
    assert.equal(nextKey('2025-12'), '2026-01')
  })

  it('health', () => {
    const base = { ...yearly, points: ['2023-01-01'], pending: [] as string[], checkStatus: null }
    assert.equal(healthOf(base, day('2025-05-10')), 'ok')
    assert.equal(healthOf(base, day('2025-09-01')), 'overdue')
    assert.equal(healthOf({ ...base, pending: ['2024-01-01'] }, day('2025-05-10')), 'pending')
    assert.equal(healthOf({ ...base, checkStatus: 'error' }, day('2025-05-10')), 'error')
    assert.equal(healthOf({ ...base, points: [] }, day('2025-05-10')), 'unknown')
  })

  it('counts overdue periods after the latest point', () => {
    const input = { ...yearly, points: ['2021-01-01'], pending: [] }
    // 2022 (window 2023) and 2023 (window 2024) overdue, 2024 window open in 2025-05
    assert.equal(overduePeriods(input, day('2025-05-10')), 2)
  })
})
