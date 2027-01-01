import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildHomeSeries, latestFact } from './homeIndexes.ts'

function series(indexId: number, points: { label: string; value: number; sourceUrl?: string }[]) {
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

describe('chart points', () => {
  it('carry the year and their own source link', () => {
    const s = series(999, [
      { label: '2023', value: 1 },
      { label: '2024', value: 2, sourceUrl: 'https://example.org/2024' },
    ])
    assert.deepEqual(s.points.map((p) => p.period), ['2023', '2024'])
    assert.deepEqual(s.points.map((p) => p.sourceUrl), [null, 'https://example.org/2024'])
  })

  it('carry the month for monthly series, also where the axis has no label', () => {
    const s = series(999, [
      { label: '01.08.2025', value: 1 },
      { label: '01.09.2025', value: 2 },
      { label: '01.10.2025', value: 3 },
    ])
    assert.equal(s.points[1]!.period, 'ספטמבר 2025')
    assert.equal(s.points[1]!.axisLabel, null)
  })
})
