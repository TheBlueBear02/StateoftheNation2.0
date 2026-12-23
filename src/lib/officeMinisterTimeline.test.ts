import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildMinisterTimeline,
  previousMinisters,
  sameMinistryLineage,
  spansInYear,
  yearShare,
  type MinisterStint,
} from './officeMinisterTimeline.ts'

function stint(
  personId: number,
  dutyDesc: string,
  startDate: string,
  endDate: string | null,
  extra: Partial<MinisterStint> = {},
): MinisterStint {
  return {
    personId, dutyDesc, startDate, endDate,
    officeName: 'משרד האוצר', positionTypeId: null, isActing: false, ...extra,
  }
}

test('joins election splits and short gaps of one minister', () => {
  assert.deepEqual(
    buildMinisterTimeline([
      stint(1, 'שר האוצר', '2009-03-31', '2013-02-05'),
      stint(1, 'שר האוצר', '2013-02-05', '2013-03-18'),
      stint(1, 'שר האוצר', '2013-04-01', null),
    ]),
    [{ personId: 1, startDate: '2009-03-31', endDate: null }],
  )
})

test('leaves out deputies and extra ministers', () => {
  const spans = buildMinisterTimeline([
    stint(1, 'שר האוצר', '2022-12-29', '2026-12-10'),
    stint(2, 'שר נוסף במשרד האוצר', '2024-11-08', '2026-12-10'),
    stint(3, 'שר במשרד האוצר', '2023-01-01', '2023-05-01'),
    stint(4, 'סגן שר האוצר', '2023-01-01', '2023-05-01'),
  ])
  assert.deepEqual(spans.map((span) => span.personId), [1])
})

test('a stand-in fills in only while there is no minister', () => {
  assert.deepEqual(
    buildMinisterTimeline([
      stint(1, 'שר האוצר', '2019-01-01', '2019-08-18'),
      stint(2, 'ממלא מקום שר האוצר', '2019-08-15', '2019-11-18'),
      stint(1, 'שר האוצר', '2019-11-18', '2020-05-17'),
    ]),
    [
      { personId: 1, startDate: '2019-01-01', endDate: '2019-08-18' },
      { personId: 2, startDate: '2019-08-18', endDate: '2019-11-18' },
      { personId: 1, startDate: '2019-11-18', endDate: '2020-05-17' },
    ],
  )
})

test('a stand-in under two months is left out', () => {
  assert.deepEqual(
    buildMinisterTimeline([
      stint(1, 'שר האוצר', '2024-01-01', '2025-01-19'),
      stint(2, 'ממלא מקום שר האוצר', '2025-01-19', '2025-03-19'),
      stint(1, 'שר האוצר', '2025-03-19', null),
    ]),
    [{ personId: 1, startDate: '2024-01-01', endDate: null }],
  )
})

test('one minister\'s runs under 3 months apart are one era', () => {
  const spans = buildMinisterTimeline([
    stint(1, 'שר האוצר', '2020-01-01', '2021-01-01'),
    stint(1, 'שר האוצר', '2021-03-15', '2022-01-01'),
    stint(1, 'שר האוצר', '2022-06-01', '2023-01-01'),
  ])
  assert.deepEqual(spans.map((span) => [span.startDate, span.endDate]), [
    ['2020-01-01', '2022-01-01'],
    ['2022-06-01', '2023-01-01'],
  ])
})

test('a long vacancy stays a gap', () => {
  const spans = buildMinisterTimeline([
    stint(1, 'שר האוצר', '2015-01-01', '2016-01-01'),
    stint(1, 'שר האוצר', '2018-01-01', '2019-01-01'),
  ])
  assert.equal(spans.length, 2)
})

test('the Prime Minister\'s Office shows only prime ministers', () => {
  const office = { officeName: 'משרד ראש הממשלה' }
  const spans = buildMinisterTimeline([
    stint(1, 'ראש הממשלה', '2026-12-10', null, office),
    stint(2, 'ממלא מקום ראש הממשלה', '2026-12-10', null, office),
    stint(3, 'שר במשרד ראש הממשלה', '2026-12-10', null, office),
  ])
  assert.deepEqual(spans.map((span) => span.personId), [1])
})

test('dates line up with the year columns, also across a missing year', () => {
  assert.equal(yearShare([2009, 2010], '2009-01-01'), 0)
  assert.equal(yearShare([2009, 2010], '2010-01-01'), 0.5)
  assert.ok(Math.abs(yearShare([2009, 2010], '2010-07-02') - 0.75) < 0.01)
  assert.equal(yearShare([2009, 2010, 2014, 2015], '2012-05-01'), 0.5)
  assert.equal(yearShare([2009, 2010], '2008-05-01'), 0)
  assert.equal(yearShare([2009, 2010], '2030-01-01'), 1)
})

test('lists the spans of one calendar year', () => {
  const spans = [
    { personId: 1, startDate: '2013-03-18', endDate: '2015-01-01' },
    { personId: 2, startDate: '2015-01-01', endDate: null },
  ]
  assert.deepEqual(spansInYear(spans, 2015).map((span) => span.personId), [2])
  assert.deepEqual(spansInYear(spans, 2014).map((span) => span.personId), [1])
})

test('previous ministers come before the shown tenure, newest first', () => {
  const spans = [
    { personId: 1, startDate: '2009-01-01', endDate: '2013-01-01' },
    { personId: 2, startDate: '2013-01-01', endDate: '2015-01-01' },
    { personId: 1, startDate: '2015-01-01', endDate: '2020-01-01' },
    { personId: 3, startDate: '2020-01-01', endDate: null },
  ]
  const starts = (personId: number | null, termStart: string, termEnd: string | null, limit?: number) =>
    previousMinisters(spans, { personId, termStart, termEnd }, limit).map((span) => span.startDate.slice(0, 4))
  assert.deepEqual(starts(3, '2020-01-01', null), ['2015', '2013', '2009'])
  assert.deepEqual(starts(3, '2020-01-01', null, 2), ['2015', '2013'])
  // The page of an older government uses that government's own tenure.
  assert.deepEqual(starts(1, '2009-01-01', '2013-01-01'), [])
  assert.deepEqual(starts(1, '2017-01-01', '2020-01-01'), ['2013', '2009'])
  assert.deepEqual(starts(null, '2015-01-01', '2020-01-01'), ['2013', '2009'])
})

test('older names of the same ministry share a lineage', () => {
  assert.ok(sameMinistryLineage('משרד התחבורה', 'משרד התחבורה והבטיחות בדרכים'))
  assert.ok(sameMinistryLineage('משרד החינוך, התרבות והספורט', 'משרד החינוך'))
  assert.ok(sameMinistryLineage('משרד החינוך והתרבות', 'משרד החינוך'))
  assert.ok(!sameMinistryLineage('משרד הכלכלה והתכנון', 'משרד הכלכלה והתעשייה'))
  assert.ok(!sameMinistryLineage('משרד הפנים', 'משרד החוץ'))
  assert.ok(!sameMinistryLineage('משרד ראש הממשלה', 'משרד התחבורה'))
  assert.ok(!sameMinistryLineage('משרד ראש הממשלה', 'משרד ראש הממשלה החלופי'))
  assert.ok(!sameMinistryLineage('משרד הפיתוח', 'המשרד לפיתוח הנגב והגליל'))
  assert.ok(!sameMinistryLineage('משרד הכלכלה', 'משרד הכלכלה והתכנון'))
  assert.ok(sameMinistryLineage('המשרד לפיתוח הנגב והגליל', 'הפיתוח הנגב והגליל'))
})
