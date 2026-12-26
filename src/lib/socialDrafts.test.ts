import assert from 'node:assert/strict'
import test from 'node:test'
import type { HomeSeries } from '../components/home/homeIndexes'
import { newLatestIndexes, officeIndexDraft, updatedIndexNames, type SiteUpdateRow } from './socialDrafts.ts'
import { platformLength } from './socialRedFlags.ts'

const MURDER = [68, 58, 50, 58, 54, 72, 79, 93, 114, 128, 116, 244, 230, 252]
const murder: HomeSeries = {
  key: 2,
  officeId: 2011,
  indexId: 2,
  office: 'המשרד לביטחון לאומי',
  name: 'רצח בחברה הערבית',
  title: 'מספר מקרי הרצח בחברה הערבית בכל שנה',
  kind: 'bar',
  source: 'https://www.abrahaminitiatives.org.il/x',
  display: { unit: 'מקרי רצח', divisor: 1, decimals: 0 },
  values: MURDER,
  labels: MURDER.map((_, i) => String(2012 + i)),
  dates: MURDER.map((_, i) => `${2012 + i}-01-01`),
  points: MURDER.map((value) => ({ axisLabel: null, value })),
  monthly: false,
  frequency: 'year',
  href: '/government/dashboard?office=2011&index=2',
}

const update: SiteUpdateRow = {
  id: 121,
  event_type: 'office-kpis',
  payload: { updated_indexes: ['רצח בחברה הערבית', 'תקציב'] },
  occurred_at: '2026-12-24T22:09:20Z',
}

test('updated index names come from the payload, junk ignored', () => {
  assert.deepEqual(updatedIndexNames(update), ['רצח בחברה הערבית', 'תקציב'])
  assert.deepEqual(updatedIndexNames({ ...update, payload: { updated_indexes: 'x' } }), [])
  assert.deepEqual(updatedIndexNames({ ...update, payload: null }), [])
})

test('an index counts only when its latest point was added around the update', () => {
  const indexes = [
    { id: 2, name: 'רצח בחברה הערבית', latestLabel: '2025' },
    // Two offices share the name תקציב: only the one with a new latest row counts.
    { id: 9, name: 'תקציב', latestLabel: '2025' },
    { id: 11, name: 'תקציב', latestLabel: '2025' },
    { id: 50, name: 'לא בעדכון', latestLabel: '2025' },
  ]
  const rows = [
    { index_id: 2, label: '2025', created_at: '2026-12-24T22:05:00Z' },
    { index_id: 11, label: '2025', created_at: '2026-12-23T10:00:00Z' },
    // Too old: added a week before the update.
    { index_id: 9, label: '2025', created_at: '2026-12-17T10:00:00Z' },
    // New row, but not the latest point (a backfill of an old year).
    { index_id: 50, label: '2025', created_at: '2026-12-24T22:00:00Z' },
  ]
  assert.deepEqual(newLatestIndexes(update, indexes, rows), [2, 11])
})

const NOW = Date.parse('2026-12-25T10:00:00Z')
const draftOf = (series: HomeSeries) => officeIndexDraft(series, update, { eras: [], now: NOW })

test('draft follows the Notion template: opening, big picture, source and deep link', () => {
  const draft = draftOf(murder)
  assert.equal(draft.post_type, 'office_index_update')
  assert.equal(draft.status, 'draft')
  assert.equal(draft.dedupe_key, 'office_index_update:2:2025:x')
  assert.equal(draft.scheduled_at, '2026-12-25T10:00:00.000Z')
  assert.equal(draft.visual.index, 2)
  assert.equal(draft.facts.indexUrl, 'https://www.stateofthenation.co.il/government/dashboard?office=2011&index=2')
  assert.equal(draft.visual.card.value, '252')
  assert.equal(draft.facts.previous?.value, 230)
  assert.equal(draft.facts.previous?.amount, 10)
  // 244 → 230 → 252 is no run, 252 is the highest ever: calm line, no question (sensitive topic).
  assert.equal(draft.facts.sensitive, true)
  assert.equal(
    draft.body,
    [
      'מספר מקרי הרצח בחברה הערבית ב2025 עמד על 252 מקרי רצח. זוהי עלייה של כ10% לעומת 2024 (230 מקרי רצח).',
      '',
      'זה הערך הגבוה ביותר מאז תחילת הנתונים ב2012.',
      '',
      'מקור: יוזמות אברהם',
      'לעוד מידע ומדדים נוספים: stateofthenation.co.il',
    ].join('\n'),
  )
  assert.equal(draft.red_flags.ok, true, JSON.stringify(draft.red_flags.issues))
  assert.equal(draft.red_flags.issues.length, 0, JSON.stringify(draft.red_flags.issues))
})

const ACCIDENTS: HomeSeries = {
  ...murder,
  indexId: 12,
  officeId: 294,
  office: 'משרד התחבורה',
  name: 'תאונות דרכים',
  title: 'מספר תאונות הדרכים בכל שנה',
  source: 'https://www.police.gov.il/x',
  display: { unit: '', divisor: 1, decimals: 0 },
  values: [8200, 8092, 7460, 6739],
  labels: ['2022', '2023', '2024', '2025'],
  dates: ['2022-01-01', '2023-01-01', '2024-01-01', '2025-01-01'],
  href: '/government/dashboard?office=294&index=12',
}

test('a run of falls reads like the approved Notion example, with the neutral question', () => {
  const draft = draftOf(ACCIDENTS)
  const [opening, picture] = draft.body.split('\n\n')
  assert.equal(opening, 'מספר תאונות הדרכים ב2025 עמד על 6,739. זוהי ירידה של כ10% לעומת 2024 (7,460).')
  assert.equal(picture, 'אחרי 8,092 ב2023 ו7,460 ב2024, זו כבר שנה שלישית ברציפות של ירידה. האם המגמה הזו תימשך גם ב2026?')
  assert.equal(draft.red_flags.issues.length, 0, JSON.stringify(draft.red_flags.issues))
})

test('monthly index: month over month and year over year in the opening line', () => {
  const months = Array.from({ length: 14 }, (_, i) => i)
  const monthly: HomeSeries = {
    ...ACCIDENTS,
    title: 'מספר נוסעים בנתב"ג בכל חודש',
    monthly: true,
    frequency: 'month',
    values: months.map((i) => 1000 + i * 10),
    labels: months.map((i) => `1.${((i + 9) % 12) + 1}.${2025 + Math.floor((i + 9) / 12)}`),
    dates: months.map((i) => `${2025 + Math.floor((i + 9) / 12)}-${String(((i + 9) % 12) + 1).padStart(2, '0')}-01`),
  }
  const draft = draftOf(monthly)
  const [opening] = draft.body.split('\n\n')
  assert.match(opening!, /^מספר נוסעים בנתב"ג בנובמבר 2026 עמד על 1,130\. זוהי עלייה של 0\.9% לעומת אוקטובר 2026 \(1,120\) ועלייה של כ12% לעומת נובמבר 2025 \(1,010\)\.$/)
  assert.equal(draft.red_flags.issues.length, 0, JSON.stringify(draft.red_flags.issues))
})

test('a long description still fits X: the question, then the big picture line give way', () => {
  const long = { ...ACCIDENTS, title: 'א '.repeat(120).trim() }
  const body = draftOf(long).body
  assert.ok(platformLength(body, 'x') <= 280)
})

test('a dash in the index name is flagged, not silently changed', () => {
  const dashed = { ...murder, title: 'תלמידים בכיתות ז-יב' }
  const draft = draftOf(dashed)
  assert.ok(draft.body.includes('ז-יב'))
  assert.equal(draft.red_flags.ok, false)
  assert.ok(draft.red_flags.issues.some((i) => i.code === 'dash'))
})

test('a percentage index: % on the value, change in percentage points', () => {
  const rate: HomeSeries = {
    ...murder,
    indexId: 21,
    name: 'זכאים לתעודת בגרות',
    title: 'אחוז הזכאים לתעודת בגרות בכל שנה',
    display: { unit: '%', divisor: 1, decimals: 1 },
    values: [70.9, 71],
    labels: ['2023', '2024'],
    dates: ['2023-01-01', '2024-01-01'],
  }
  const draft = draftOf(rate)
  assert.ok(draft.body.startsWith('אחוז הזכאים לתעודת בגרות ב2024 עמד על 71.0%. זוהי עלייה של 0.1 נקודות אחוז לעומת 2023 (70.9%).'))
  assert.equal(draft.facts.previous?.points, true)
  assert.equal(draft.red_flags.issues.length, 0, JSON.stringify(draft.red_flags.issues))
})

test('a draft made by hand from the index picker: same text, its own key, no site update', () => {
  const auto = draftOf(ACCIDENTS)
  const manual = officeIndexDraft(ACCIDENTS, null, { eras: [], now: NOW })
  assert.equal(manual.body, auto.body)
  assert.equal(manual.created_by, 'manual')
  assert.equal(manual.source_update_id, null)
  assert.equal(manual.facts.siteUpdateId, null)
  assert.equal(manual.dedupe_key, `office_index_update:12:2025:x:manual:${NOW}`)
  assert.notEqual(manual.dedupe_key, auto.dedupe_key)
})

test('a feminine subject takes "עמדה", and no change reads as a sentence of its own', () => {
  const cost: HomeSeries = {
    ...ACCIDENTS,
    title: 'עלות ממוצעת לתלמיד בכל שנה',
    values: [25344, 25344],
    labels: ['2024', '2025'],
    dates: ['2024-01-01', '2025-01-01'],
  }
  const [opening] = draftOf(cost).body.split('\n\n')
  assert.equal(opening, 'עלות ממוצעת לתלמיד ב2025 עמדה על 25,344. הנתון לא השתנה לעומת 2024 (25,344).')
})

test('a run is counted on the values as written: 7.24 then 7.21 is not a fall', () => {
  const fuel: HomeSeries = {
    ...ACCIDENTS,
    title: 'מחיר ליטר דלק',
    display: { unit: '', divisor: 1, decimals: 1 },
    values: [7.0, 7.24, 7.21, 6.9],
    labels: ['2023', '2024', '2025', '2026'],
    dates: ['2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01'],
  }
  assert.ok(!draftOf(fuel).body.includes('ברציפות'))
})
