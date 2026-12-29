import assert from 'node:assert/strict'
import test from 'node:test'
import type { HomeSeries } from '../components/home/homeIndexes'
import type { OfficeDashboardMinisterEra } from './fetchOfficeDashboard'
import { averageDecimals, buildErasCardModel, eraSummaries } from '../components/share/shareErasModel.ts'
import { buildShareCardModel } from '../components/share/shareCardModel.ts'
import { officeIndexErasDraft } from './socialDraftsEras.ts'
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

const era = (personId: number, fullName: string, startDate: string, endDate: string | null) =>
  ({ personId, fullName, startDate, endDate, imageUrl: null, factionName: null, factionColor: null }) as OfficeDashboardMinisterEra

const ERAS = [
  era(1, 'גלעד ארדן', '2015-05-14', '2020-05-17'),
  era(2, 'אמיר אוחנה', '2020-05-17', '2021-06-13'),
  era(3, 'עמר בר לב', '2021-06-13', '2022-12-29'),
  era(4, 'איתמר בן גביר', '2022-12-29', null),
]
const NOW = Date.parse('2026-12-25T10:00:00Z')

test('era averages follow the dashboard: a year counts for whoever served most of it', () => {
  const s = eraSummaries(murder, ERAS, { now: NOW })
  assert.deepEqual(
    s.map((e) => [e.name, e.years, e.averageText]),
    [
      ['גלעד ארדן', '2015 עד 2020', '71'], // 2015 to 2019, 71.2 shown whole
      ['אמיר אוחנה', '2020 עד 2021', '114'], // 2020
      ['עמר בר לב', '2021 עד 2022', '122'], // 2021, 2022
      ['איתמר בן גביר', 'מ2022', '242'], // 2023 to 2025
    ],
  )
})

test('eras post: plain sentences, latest minister first, change over the term, source and link', () => {
  const draft = officeIndexErasDraft(murder, { eras: ERAS, now: NOW })!
  assert.equal(draft.post_type, 'office_index_eras')
  assert.equal(draft.visual.template, 'eras')
  assert.equal(
    draft.body,
    [
      'מספר מקרי הרצח בחברה הערבית עמד בממוצע על 242 בתקופת איתמר בן גביר, לעומת 122 בתקופת עמר בר לב, 114 בתקופת אמיר אוחנה ו71 בתקופת גלעד ארדן.',
      'מקור: יוזמות אברהם\nלעוד מידע ומדדים נוספים: stateofthenation.co.il',
    ].join('\n\n'),
  )
  assert.ok(platformLength(draft.body, 'x') <= 280)
  assert.equal(draft.red_flags.issues.length, 0, JSON.stringify(draft.red_flags.issues))
})

test('averages: whole for plain counts of 10 or more; money, %, scaled and small values keep a decimal', () => {
  const with_ = (display: HomeSeries['display']) => ({ ...murder, display })
  assert.equal(averageDecimals(with_({ unit: 'מקרי רצח', divisor: 1, decimals: 0 }), 71.2), 0)
  assert.equal(averageDecimals(with_({ unit: '', divisor: 1, decimals: 1 }), 588.84), 0)
  assert.equal(averageDecimals(with_({ unit: '', divisor: 1, decimals: 0 }), 3.5), 1)
  assert.equal(averageDecimals(with_({ unit: 'מיליארד ₪', divisor: 1e9, decimals: 1 }), 71.2), 1)
  assert.equal(averageDecimals(with_({ unit: '₪', divisor: 1, decimals: 0 }), 12345.6), 1)
  assert.equal(averageDecimals(with_({ unit: '%', divisor: 1, decimals: 1 }), 13.74), 1)
  assert.equal(averageDecimals(with_({ unit: 'מיליון', divisor: 1e6, decimals: 1 }), 71.2), 1)
})

test('no eras draft with fewer than two ministers', () => {
  assert.equal(officeIndexErasDraft(murder, { eras: ERAS.slice(3), now: NOW }), null)
})

test('eras card: the regular chart and timeline, the latest minister average in the header', () => {
  const model = buildErasCardModel(murder, ERAS, eraSummaries(murder, ERAS, { now: NOW }), { now: NOW })
  const regular = buildShareCardModel(murder, ERAS, { now: NOW })
  assert.deepEqual(model.chart, regular.chart)
  assert.deepEqual(model.ministers, regular.ministers)
  assert.equal(model.value, '242')
  assert.equal(model.unitLine, 'ממוצע בתקופת איתמר בן גביר')
  assert.deepEqual(model.change, { text: 'גבוה ב98% מתקופת עמר בר לב', trend: 'up' })
})
