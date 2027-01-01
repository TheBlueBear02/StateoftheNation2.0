import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildYScale,
  isSubYearly,
  niceStep,
  percentChange,
  periodLabel,
  thinLabels,
  tickDecimals,
  tooltipBox,
  windowFor,
} from './chartMath.ts'

describe('chartMath', () => {
  it('tickDecimals keeps the decimals of the step', () => {
    assert.equal(tickDecimals(100), 0)
    assert.equal(tickDecimals(25), 0)
    assert.equal(tickDecimals(2.5), 1)
    assert.equal(tickDecimals(0.5), 1)
    assert.equal(tickDecimals(0.25), 2)
    assert.equal(tickDecimals(0.1), 1)
    assert.equal(tickDecimals(0.02), 2)
  })

  it('niceStep rounds up to 1/2/2.5/5/10', () => {
    assert.equal(niceStep(84), 100)
    assert.equal(niceStep(0.3), 0.5)
    assert.equal(niceStep(22), 25)
  })

  it('bar scale starts at zero and covers the max', () => {
    const s = buildYScale([68, 252], 3, true)
    assert.equal(s.min, 0)
    assert.ok(s.max >= 252)
    assert.deepEqual(s.ticks, [0, 100, 200, 300])
  })

  it('percentChange guards zero and missing values', () => {
    assert.equal(percentChange(0, 5), null)
    assert.equal(percentChange(undefined, 5), null)
    assert.ok(Math.abs(percentChange(230, 252)! - 9.565) < 0.01)
  })

  it('windowFor keeps the last N points', () => {
    assert.deepEqual(windowFor(14, 5), { start: 9, end: 14 })
    assert.deepEqual(windowFor(14, 0), { start: 0, end: 14 })
    assert.deepEqual(windowFor(3, 5), { start: 0, end: 3 })
  })

  it('periodLabel turns dd.mm.yyyy into a Hebrew month', () => {
    assert.equal(periodLabel('01.06.2026'), 'יוני 2026')
    assert.equal(periodLabel('2025'), '2025')
  })

  it('isSubYearly detects monthly series', () => {
    assert.equal(isSubYearly(['2024', '2025']), false)
    assert.equal(isSubYearly(['01.01.2025', '01.02.2025']), true)
  })

  it('thinLabels always keeps the latest label and avoids overlap', () => {
    const xs = [0, 10, 20, 30, 40]
    const picked = thinLabels(xs, ['2021', '2022', '2023', '2024', '2025'])
    assert.equal(picked[0], 4)
    assert.ok(picked.length < 5)
  })
})

describe('tooltipBox', () => {
  const bounds = { left: 0, right: 400, bottom: 200 }
  const lines = ['ספטמבר 2025', '1,234']

  it('sits above the point and is centred on it', () => {
    const box = tooltipBox(200, 120, lines, bounds)
    assert.equal(box.x + box.width / 2, 200)
    assert.equal(box.y + box.height, 110)
  })

  it('goes below a point near the top', () => {
    assert.equal(tooltipBox(200, 20, lines, bounds).y, 32)
  })

  it('stays inside the chart at both ends', () => {
    assert.equal(tooltipBox(2, 120, lines, bounds).x, 0)
    const end = tooltipBox(398, 120, lines, bounds)
    assert.equal(end.x + end.width, 400)
  })
})
