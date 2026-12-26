import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildHomeSeries, latestFact } from './homeIndexes.ts'

function series(indexId: number, points: { label: string; value: number }[]) {
  return buildHomeSeries({
    office: { id: 1, name: 'משרד' },
    index: {
      id: indexId,
      name: 'מדד',
      info: null,
      icon: '',
      isKpi: true,
      alert: false,
      higherIsBetter: null,
      chartType: 'line',
      source: null,
      points: points.map((p) => ({ ...p, recordedAt: `${p.label}-12-31` })),
      latestValue: null,
      previousValue: null,
      percentChange: null,
      latestLabel: null,
    },
  } as Parameters<typeof buildHomeSeries>[0])
}

describe('latestFact', () => {
  it('fills the value and period into an index fact template', () => {
    const s = series(22, [
      { label: '2023', value: 400 },
      { label: '2024', value: 459 },
    ])
    assert.equal(latestFact(s), 'בשנת 2024 נהרגו 459 בני אדם בתאונות דרכים.')
  })

  it('keeps the series serializable (no functions in display)', () => {
    const s = series(41, [{ label: '2024', value: 1.2e12 }])
    assert.deepEqual(JSON.parse(JSON.stringify(s.display)), s.display)
  })

  it('falls back to name, period and value when there is no template', () => {
    assert.equal(latestFact(series(999, [{ label: '2024', value: 7 }])), 'מדד (2024): 7.')
  })

  it('returns null for an index whose fact is turned off', () => {
    assert.equal(latestFact(series(42, [{ label: '2024', value: 3.5 }])), null)
  })
})
