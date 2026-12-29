import assert from 'node:assert/strict'
import test from 'node:test'
import type { HomeSeries } from '../home/homeIndexes'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import {
  buildShareCardModel,
  cardChange,
  ministerColumns,
  SHARE_CHART,
  sourceName,
  tickWidth,
  titleLayout,
  titleWithPeriod,
} from './shareCardModel.ts'

const NOW = Date.UTC(2026, 11, 25)

function series(over: Partial<HomeSeries> & Pick<HomeSeries, 'values' | 'labels' | 'dates'>): HomeSeries {
  return {
    key: 1,
    officeId: 1,
    indexId: 1,
    office: 'משרד',
    name: 'מדד',
    title: 'מדד ארוך',
    kind: 'bar',
    source: null,
    display: { unit: '', divisor: 1, decimals: 0 },
    points: over.values.map((value) => ({ axisLabel: null, value })),
    monthly: false,
    frequency: 'year',
    href: '/',
    ...over,
  }
}

// Real data: murders in Arab society, 2012 to 2025 (index 2).
const MURDER = [68, 58, 50, 58, 54, 72, 79, 93, 114, 128, 116, 244, 230, 252]
const murder = series({
  office: 'המשרד לביטחון לאומי',
  name: 'רצח בחברה הערבית',
  title: 'מספר מקרי הרצח בחברה הערבית בכל שנה',
  source: 'https://www.abrahaminitiatives.org.il/x',
  display: { unit: 'מקרי רצח', divisor: 1, decimals: 0 },
  values: MURDER,
  labels: MURDER.map((_, i) => String(2012 + i)),
  dates: MURDER.map((_, i) => `${2012 + i}-01-01`),
})

// Real data: housing price index, monthly, Jan 2016 to Sep 2026 (index 42).
const HOUSING = [381.4, 384, 389.1, 390.2, 391.1, 393.4, 396.1, 399.9, 404.2, 404.4, 402.8, 402.1, 402.8, 404.9, 406.8, 407.7, 409.5, 412.8, 414.3, 415.9, 414.6, 414.5, 411.9, 407.8, 406.3, 405.9, 406.5, 406.2, 409.2, 410.5, 408.1, 407.4, 406.6, 405.8, 405.5, 404.7, 408.3, 409.6, 410.8, 412.9, 414.1, 413.7, 414.9, 414.5, 416.6, 418.7, 419.1, 421.6, 423.7, 424.1, 423.7, 420.7, 422, 426.2, 426.2, 426.6, 427.9, 431.8, 435.7, 438.3, 439.2, 442.7, 448.5, 452.1, 454.4, 459.9, 465.4, 467.3, 471, 477.6, 485.7, 495.9, 503.8, 511.9, 517, 525.3, 536.3, 543.8, 553.6, 559.7, 565.3, 567, 567.6, 568.7, 568.7, 568.7, 567.6, 564.8, 561.4, 560.3, 559.2, 558.6, 557.5, 554.7, 558, 563, 569.2, 574.9, 579.5, 583.6, 587.1, 591.8, 593, 592.4, 593.6, 596.6, 599, 606.2, 609.8, 609.2, 608, 606.2, 605, 602, 600.8, 597.2, 593, 596, 600.8, 600.2, 599.6, 602, 599.6, 592.4, 593, 593.6, 589.4, 587.6, 588.8]
const months = HOUSING.map((_, i) => ({ y: 2016 + Math.floor(i / 12), m: (i % 12) + 1 }))
const housing = series({
  office: 'משרד האוצר',
  name: 'מדד מחירי הדירות',
  kind: 'line',
  monthly: true,
  frequency: 'month',
  source: 'https://www.cbs.gov.il/he/x',
  display: { unit: '', divisor: 1, decimals: 1 },
  values: HOUSING,
  labels: months.map(({ y, m }) => `01.${String(m).padStart(2, '0')}.${y}`),
  dates: months.map(({ y, m }) => `${y}-${String(m).padStart(2, '0')}-01`),
})

const era = (personId: number, fullName: string, startDate: string, endDate: string | null): OfficeDashboardMinisterEra => ({
  personId,
  fullName,
  imageUrl: null,
  factionName: null,
  factionColor: '#4169e1',
  startDate,
  endDate,
})

const values = (labels: { text: string; tone: string }[]) => labels.filter((l) => l.tone === 'value').map((l) => l.text)

test('source names: known sites by name, others by host, none without a link', () => {
  assert.equal(sourceName('https://www.cbs.gov.il/he/a'), 'הלמ״ס')
  assert.equal(sourceName('https://public.tableau.com/x'), 'public.tableau.com')
  assert.equal(sourceName(null), null)
  assert.equal(sourceName('  '), null)
})

test('bar card: header numbers, change line and value labels every 3 years with the latest', () => {
  const m = buildShareCardModel(murder, [], { now: NOW })
  // The period of the big number joins the title; a leftover "בכל שנה" goes.
  assert.equal(m.title, 'מספר מקרי הרצח בחברה הערבית ב2025')
  assert.equal(m.titleSize, 42)
  assert.equal(m.chart.height, 320)
  assert.equal(m.value, '252')
  assert.equal(m.unitLine, 'מקרי רצח')
  assert.deepEqual(m.change, { text: 'עלייה של 9.6% לעומת 2024', trend: 'up' })
  assert.equal(m.source, 'יוזמות אברהם')
  assert.equal(m.chart.kind, 'bar')
  assert.equal(m.chart.bars.length, 14)
  assert.equal(m.chart.bars.filter((b) => b.latest).length, 1)
  // 2013, 2016, 2019, 2022 and 2025 (the latest, which is also the peak).
  assert.deepEqual(values(m.chart.labels), ['58', '54', '93', '116', '252'])
  assert.deepEqual(
    m.chart.xLabels.map((l) => l.text),
    ['2013', '2015', '2017', '2019', '2021', '2023', '2025'],
  )
})

test('line card: yearly change for monthly data, peak with its month, latest labelled above it', () => {
  const m = buildShareCardModel(housing, [], { now: NOW })
  assert.equal(m.value, '588.8')
  assert.equal(m.unitLine, '')
  assert.deepEqual(m.change, { text: 'ירידה של 0.7% לעומת ספטמבר 2025', trend: 'down' })
  assert.equal(m.chart.kind, 'line')
  assert.ok(m.chart.linePath?.startsWith('M64 '))
  // January of 2017, 2020 and 2023 (every 3 years back from 2026), the peak, and the latest.
  assert.deepEqual(values(m.chart.labels), ['402.8', '423.7', '568.7', '609.8', '588.8'])
  assert.ok(m.chart.labels.some((l) => l.text === 'שיא, ינואר 2025'))
  assert.deepEqual(m.chart.xLabels.map((l) => l.text), ['2018', '2020', '2022', '2024', '2026'])
  assert.deepEqual(m.chart.dots.map((d) => d.tone), ['mid', 'mid', 'mid', 'peak', 'last'])
})

test('no labels or text cross the chart: every label inside the chart box', () => {
  for (const s of [murder, housing]) {
    const { chart } = buildShareCardModel(s, [], { now: NOW })
    for (const l of chart.labels) {
      assert.ok(l.x > 0 && l.x < chart.width, `${l.text} x ${l.x}`)
      assert.ok(l.y > 0 && l.y < chart.height, `${l.text} y ${l.y}`)
    }
  }
})

test('range window: the chart starts at the window, the change still compares the latest point', () => {
  const m = buildShareCardModel(murder, [], { start: 9, now: NOW })
  assert.equal(m.chart.bars.length, 5)
  assert.equal(m.change?.text, 'עלייה של 9.6% לעומת 2024')
})

test('flat change and no change for a single point', () => {
  const flat = series({ values: [5, 5], labels: ['2024', '2025'], dates: ['2024-01-01', '2025-01-01'] })
  assert.deepEqual(cardChange(flat), { text: 'ללא שינוי לעומת 2024', trend: 'flat' })
  const one = series({ values: [5], labels: ['2025'], dates: ['2025-01-01'] })
  assert.equal(cardChange(one), null)
})

test('minister columns: widths follow the terms, short terms dropped, same person merged', () => {
  const eras = [
    era(1, "יצחק אהרונוביץ'", '2009-03-31', '2015-05-14'),
    era(2, 'יריב לוין', '2015-05-14', '2015-05-25'),
    era(3, 'גלעד ארדן', '2015-05-25', '2020-05-17'),
    era(4, 'אמיר אוחנה', '2020-05-17', '2021-06-13'),
    era(5, 'עמר בר לב', '2021-06-13', '2022-12-29'),
    era(6, 'איתמר בן גביר', '2022-12-29', '2026-12-10'),
    era(7, 'יאיר גולן', '2026-12-10', null),
  ]
  const cols = ministerColumns(eras, 'bar', murder.labels, murder.dates, NOW)
  assert.deepEqual(
    cols.map((c) => c.name),
    ["יצחק אהרונוביץ'", 'גלעד ארדן', 'אמיר אוחנה', 'עמר בר לב', 'איתמר בן גביר'],
  )
  const total = cols.reduce((s, c) => s + c.width, 0)
  assert.ok(Math.abs(total - (1096 - 64 - 28)) < 1, `total ${total}`)
  assert.equal(cols[0]!.initials, 'יא')
  assert.ok(cols.every((c) => c.showFace === c.width >= 46))
  assert.ok(cols.every((c) => c.showName === c.width >= 30))

  const merged = ministerColumns(
    [era(1, 'א ב', '2012-01-01', '2016-01-01'), era(1, 'א ב', '2016-01-01', '2026-01-01')],
    'bar',
    murder.labels,
    murder.dates,
    NOW,
  )
  assert.equal(merged.length, 1)
  assert.deepEqual(ministerColumns([], 'bar', murder.labels, murder.dates, NOW), [])
})

test('a gap with no minister stays an empty column', () => {
  const cols = ministerColumns(
    [era(1, 'א ב', '2012-01-01', '2015-01-01'), era(2, 'ג ד', '2018-01-01', null)],
    'bar',
    murder.labels,
    murder.dates,
    NOW,
  )
  assert.deepEqual(cols.map((c) => c.gap), [false, true, false])
})

test('title size: one big line when short, smaller and on more lines when long, chart gives way', () => {
  assert.deepEqual(titleLayout('מספר מקרי הרצח בחברה הערבית בכל שנה'), { size: 42, lines: 1, extra: 0 })
  assert.equal(titleLayout('א'.repeat(44)).size, 34)
  const long = titleLayout('א'.repeat(141))
  assert.equal(long.size, 28)
  assert.equal(long.lines, 3)
  const m = buildShareCardModel(series({ ...murder, title: 'א'.repeat(141) }), [], { now: NOW })
  assert.equal(m.chart.height, 320 - long.extra)
  assert.equal(m.titleLines, 3)
  // A blank description falls back to the short name.
  assert.equal(buildShareCardModel(series({ ...murder, title: '  ' }), [], { now: NOW }).title, 'רצח בחברה הערבית ב2025')
})

test('a percentage index: % in the big number, change in percentage points', () => {
  const rate = series({ display: { unit: '%', divisor: 1, decimals: 1 }, values: [70.9, 71], labels: ['2023', '2024'], dates: ['2023-01-01', '2024-01-01'] })
  const m = buildShareCardModel(rate, [], { now: NOW })
  assert.equal(m.value, '71.0%')
  assert.equal(m.unitLine, '')
  assert.deepEqual(m.change, { text: 'עלייה של 0.1 נקודות אחוז לעומת 2023', trend: 'up' })
  // The chart's value labels and axis ticks carry the % too.
  const values = m.chart.labels.filter((l) => l.tone === 'value').map((l) => l.text)
  assert.ok(values.length > 0)
  assert.ok(values.every((t) => t.endsWith('%')), JSON.stringify(values))
  assert.ok(m.chart.yTicks.length > 0)
  assert.ok(m.chart.yTicks.every((t) => t.text.endsWith('%')), JSON.stringify(m.chart.yTicks))
})

test('a count index: chart value labels and axis ticks without %, usual left edge', () => {
  const m = buildShareCardModel(series(murder), [], { now: NOW })
  assert.ok(m.chart.labels.filter((l) => l.tone === 'value').every((l) => !l.text.includes('%')))
  assert.ok(m.chart.yTicks.every((t) => !t.text.includes('%')))
  assert.equal(m.chart.plotLeft, SHARE_CHART.left)
})

test('wide % ticks move the plot right, and the minister band stays under it', () => {
  const rate = series({
    kind: 'line',
    display: { unit: '%', divisor: 1, decimals: 1 },
    values: [10.2, 12.9, 15.4, 19.1],
    labels: ['2020', '2021', '2022', '2023'],
    dates: ['2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'],
  })
  const m = buildShareCardModel(rate, [era(1, 'א ב', '2019-01-01', null)], { now: NOW })
  assert.ok(m.chart.yTicks.some((t) => t.text === '12.5%'), JSON.stringify(m.chart.yTicks))
  assert.ok(m.chart.plotLeft > SHARE_CHART.left)
  const widest = Math.max(...m.chart.yTicks.map((t) => tickWidth(t.text, SHARE_CHART.labelSize)))
  assert.ok(m.chart.plotLeft - 12 >= widest, `${m.chart.plotLeft} vs ${widest}: ${JSON.stringify(m.chart.yTicks)}`)
  const band = m.ministers.reduce((sum, c) => sum + c.width, 0)
  assert.ok(Math.abs(band - (m.chart.plotRight - m.chart.plotLeft)) <= m.ministers.length)
})

test('title with period: after the first sentence of a long title, monthly periods in words', () => {
  assert.equal(titleWithPeriod('מספר תאונות הדרכים', '2025'), 'מספר תאונות הדרכים ב2025')
  assert.equal(titleWithPeriod('מדד מחירי הדירות בכל חודש', 'ספטמבר 2026'), 'מדד מחירי הדירות בספטמבר 2026')
  assert.equal(titleWithPeriod('מדד ג׳יני לאחר מיסים. המגמה הרצויה היא ירידה.', '2024'), 'מדד ג׳יני לאחר מיסים ב2024. המגמה הרצויה היא ירידה.')
  assert.equal(titleWithPeriod('מספר תאונות הדרכים', ''), 'מספר תאונות הדרכים')
  assert.equal(titleWithPeriod('מחיר ליטר דלק בתחילת השנה', '2025'), 'מחיר ליטר דלק בתחילת 2025')
})

test('a long monthly bar series stays bars: thin bars, year labels, few value labels', () => {
  const m = buildShareCardModel({ ...housing, kind: 'bar' }, [], { now: NOW })
  assert.equal(m.chart.kind, 'bar')
  assert.equal(m.chart.bars.length, HOUSING.length)
  assert.ok(m.chart.bars[0]!.width > 3 && m.chart.bars[0]!.width < 7, `bar width ${m.chart.bars[0]!.width}`)
  // Years under the axis, not month names.
  assert.ok(m.chart.xLabels.length > 0 && m.chart.xLabels.every((l) => /^\d{4}$/.test(l.text)), JSON.stringify(m.chart.xLabels))
  // The latest, the peak and a few years back: not a label every few months.
  assert.ok(m.chart.labels.length <= 6, `${m.chart.labels.length} labels`)
})

test('monthly bars: the minister row spans the months, not whole years', () => {
  const eras = [era(1, 'שר א', '2015-01-01', '2021-06-13'), era(2, 'שר ב', '2021-06-13', null)]
  const m = buildShareCardModel({ ...housing, kind: 'bar' }, eras, { now: NOW })
  const width = m.ministers.reduce((sum, c) => sum + c.width, 0)
  assert.ok(Math.abs(width - (m.chart.plotRight - m.chart.plotLeft)) < 2, `${width}`)
})

test('a "בחודש" / "בשנה" in the title becomes the period', () => {
  assert.equal(titleWithPeriod('מספר נרצחים בפיגועים בחודש', 'אוקטובר 2026'), 'מספר נרצחים בפיגועים באוקטובר 2026')
  assert.equal(
    titleWithPeriod('מספר הפיגועים בחודש בשטחי ישראל ויהודה ושומרון', 'אוקטובר 2026'),
    'מספר הפיגועים באוקטובר 2026 בשטחי ישראל ויהודה ושומרון',
  )
  assert.equal(titleWithPeriod('מספר הנשים שנרצחו בשנה, מכל מניע', '2025'), 'מספר הנשים שנרצחו ב2025, מכל מניע')
  // Not inside another word, and only the word that matches the period.
  assert.equal(titleWithPeriod('מספר הפטירות של תינוקות עד גיל שנה', '2024'), 'מספר הפטירות של תינוקות עד גיל שנה ב2024')
})

test('there is always a line beside the big number: change from zero, else the frequency', () => {
  const fromZero = series({
    monthly: true,
    frequency: 'month',
    values: [0, 3, 2],
    labels: ['31.10.2025', '30.09.2026', '31.10.2026'],
    dates: ['2025-10-31', '2026-09-30', '2026-10-31'],
  })
  const m = buildShareCardModel(fromZero, [], { now: NOW })
  assert.deepEqual(m.change, { text: 'עלייה של 2 לעומת אוקטובר 2025 (0)', trend: 'up' })
  const zeros = buildShareCardModel(series({ ...fromZero, values: [0, 3, 0] }), [], { now: NOW })
  assert.deepEqual(zeros.change, { text: 'ללא שינוי לעומת אוקטובר 2025', trend: 'flat' })
  const one = buildShareCardModel(series({ values: [5], labels: ['2025'], dates: ['2025-01-01'] }), [], { now: NOW })
  assert.equal(one.change, null)
  assert.equal(one.unitLine, 'נתון שנתי')
})
