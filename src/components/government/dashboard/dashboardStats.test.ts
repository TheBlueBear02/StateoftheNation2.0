import assert from 'node:assert/strict'
import test from 'node:test'
import { changeTone, eraAverages, mergeEras, seriesStats, termChange } from './dashboardStats.ts'

const era = (personId: number, startDate: string, endDate: string) => ({
  personId,
  fullName: `שר ${personId}`,
  imageUrl: null,
  factionName: null,
  factionColor: null,
  startDate,
  endDate,
})

const NOW = Date.UTC(2026, 11, 22)

test('seriesStats: latest, change, newest high/low', () => {
  const s = seriesStats([10, 20, 5, 20, 15], ['2021', '2022', '2023', '2024', '2025'])
  assert.equal(s.latest?.value, 15)
  assert.equal(s.previous?.label, '2024')
  assert.equal(s.changePct, -25)
  assert.equal(s.high?.label, '2024')
  assert.equal(s.low?.label, '2023')
})

test('seriesStats: empty and single point', () => {
  assert.equal(seriesStats([], []).latest, null)
  const one = seriesStats([3], ['2025'])
  assert.equal(one.previous, null)
  assert.equal(one.changePct, null)
})

test('mergeEras joins the same person and marks the serving one', () => {
  const merged = mergeEras(
    [era(1, '2015-01-01', '2018-06-01'), era(1, '2018-06-01', '2020-01-01'), era(2, '2020-01-01', '')],
    NOW,
  )
  assert.equal(merged.length, 2)
  assert.equal(merged[0]!.endDate, '2020-01-01')
  assert.equal(merged[1]!.endDate, null)
})

test('eraAverages yearly: a year belongs to whoever served half of it', () => {
  const labels = ['2019', '2020', '2021', '2022']
  const values = [10, 20, 30, 40]
  const dates = labels.map((y) => `${y}-01-01`)
  const res = eraAverages(
    [era(1, '2018-01-01', '2020-09-01'), era(2, '2020-09-01', '2022-12-31')],
    values,
    labels,
    dates,
    false,
    NOW,
  )
  assert.deepEqual(
    res.map((r) => [r.personId, r.average, r.count]),
    [
      [1, 15, 2],
      [2, 35, 2],
    ],
  )
})

test('eraAverages yearly: a short tenure falls back to its longest-overlap year', () => {
  const res = eraAverages(
    [era(1, '2020-01-01', '2021-03-01'), era(2, '2021-03-01', '2021-05-01'), era(3, '2021-05-01', '')],
    [1, 2, 3],
    ['2020', '2021', '2022'],
    ['2020-01-01', '2021-01-01', '2022-01-01'],
    false,
    NOW,
  )
  const short = res.find((r) => r.personId === 2)!
  assert.equal(short.count, 1)
  assert.equal(short.firstIndex, 1)
})

test('eraAverages monthly uses point dates; termChange starts before the term', () => {
  const dates = ['2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01']
  const labels = ['01.01.2024', '01.02.2024', '01.03.2024', '01.04.2024']
  const values = [100, 110, 120, 90]
  const res = eraAverages(
    [era(1, '2023-01-01', '2024-02-15'), era(2, '2024-02-15', '')],
    values,
    labels,
    dates,
    true,
    NOW,
  )
  assert.equal(res[1]!.average, 105)
  const tc = termChange(res[1]!, values, labels)!
  assert.equal(tc.from.value, 110)
  assert.equal(tc.to.value, 90)
})

test('changeTone respects higher_is_better', () => {
  assert.equal(changeTone(5, true), 'good')
  assert.equal(changeTone(5, false), 'bad')
  assert.equal(changeTone(0, false), 'flat')
  assert.equal(changeTone(null, true), 'flat')
})
