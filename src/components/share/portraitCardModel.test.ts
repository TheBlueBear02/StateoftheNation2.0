import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { HomeSeries } from '../home/homeIndexes'
import { PORTRAIT_CONTENT, portraitTitle, toPortraitCard } from './portraitCardModel.ts'
import { buildShareCardModel } from './shareCardModel.ts'

const YEARS = Array.from({ length: 14 }, (_, i) => 2012 + i)
const VALUES = [68, 58, 50, 58, 54, 72, 79, 93, 114, 128, 116, 244, 230, 252]
const series = (kind: 'bar' | 'line'): HomeSeries => ({
  key: 2, officeId: 1, indexId: 2, office: 'המשרד לביטחון לאומי', name: 'רצח', title: 'מספר מקרי הרצח', kind, source: null,
  display: { unit: 'מקרי רצח', divisor: 1, decimals: 0 }, values: VALUES, labels: YEARS.map(String),
  dates: YEARS.map((y) => `${y}-01-01`), points: VALUES.map((value) => ({ axisLabel: null, value })), monthly: false, frequency: 'year', href: '/',
})
const era = (personId: number, startDate: string, endDate: string | null) => ({
  personId, fullName: `שר ${personId}`, imageUrl: null, factionName: null, factionColor: null, startDate, endDate,
})

test('the portrait card keeps the numbers and moves the chart into its own box', () => {
  for (const kind of ['bar', 'line'] as const) {
    const wide = buildShareCardModel(series(kind), [era(1, '2012-01-01', '2020-01-01'), era(2, '2020-01-01', null)], { now: Date.UTC(2026, 11, 25) })
    const card = toPortraitCard(wide)
    assert.equal(card.value, wide.value)
    assert.deepEqual(card.change, wide.change)
    assert.deepEqual(card.chart.labels.map((l) => l.text), wide.chart.labels.map((l) => l.text))
    assert.equal(card.chart.width, PORTRAIT_CONTENT.width)
    for (const l of card.chart.labels) assert.ok(l.y > 14 && l.y < card.chart.height, `${l.text} at ${l.y}`)
    for (const b of card.chart.bars) {
      assert.ok(b.x >= card.chart.plotLeft && b.x + b.width <= card.chart.plotRight)
      assert.ok(Math.abs(b.y + b.height - card.chart.baseline) < 0.5, 'a bar stands on the axis')
    }
    const width = card.ministers.reduce((sum, c) => sum + c.width, 0)
    assert.ok(Math.abs(width - (card.chart.plotRight - card.chart.plotLeft)) < 1, 'ministers stay under their years')
  }
})

test('the wide card is not changed', () => {
  const wide = buildShareCardModel(series('line'), [])
  const before = JSON.stringify(wide)
  toPortraitCard(wide)
  assert.equal(JSON.stringify(wide), before)
})

test('longer titles get smaller type and more lines', () => {
  assert.deepEqual(portraitTitle('מדד קצר'), { size: 64, lines: 1 })
  assert.equal(portraitTitle('א'.repeat(50)).lines, 2)
  assert.equal(portraitTitle('א'.repeat(100)).lines, 3)
  assert.equal(portraitTitle('א'.repeat(150)).lines, 4)
})
