import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dayKeyOf,
  israelLocalInput,
  israelLocalToIso,
  monthGrid,
  moveToDay,
  shiftAnchor,
  visibleRange,
  weekDays,
} from './calendarMath.ts'

test('Israel wall clock to ISO in winter (UTC+2) and summer (UTC+3)', () => {
  assert.equal(israelLocalToIso('2026-12-26T09:00'), '2026-12-26T07:00:00.000Z')
  assert.equal(israelLocalToIso('2026-07-01T09:00'), '2026-07-01T06:00:00.000Z')
  assert.equal(israelLocalInput('2026-07-01T06:00:00.000Z'), '2026-07-01T09:00')
  assert.equal(israelLocalToIso('not a date'), null)
})

test('a late evening post in UTC belongs to the next Israeli day', () => {
  assert.equal(dayKeyOf(new Date('2026-12-25T23:30:00Z')), '2026-12-26')
})

test('weeks start on Sunday and the month grid covers whole weeks', () => {
  assert.deepEqual(weekDays('2026-12-25'), [
    '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26',
  ])
  const grid = monthGrid('2026-12-25')
  assert.equal(grid[0][0], '2026-11-29')
  assert.equal(grid.at(-1)?.at(-1), '2027-01-02')
  assert.equal(grid.length, 5)
})

test('navigation and visible range', () => {
  assert.equal(shiftAnchor('2026-12-25', 'month', 1), '2027-01-01')
  assert.equal(shiftAnchor('2026-12-25', 'week', -1), '2026-12-18')
  assert.deepEqual(visibleRange(weekDays('2026-12-25')), {
    from: '2026-12-19T22:00:00.000Z',
    to: '2026-12-26T22:00:00.000Z',
  })
})

test('dropping on a day keeps the hour, or uses 09:00', () => {
  assert.equal(moveToDay('2026-12-26T16:30:00.000Z', '2026-12-28'), '2026-12-28T16:30:00.000Z')
  assert.equal(moveToDay(null, '2026-12-28'), '2026-12-28T07:00:00.000Z')
})
