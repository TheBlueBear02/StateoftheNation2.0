/**
 * Office index update drafts: from a `site_updates` row of the office KPI pipeline to a ready
 * `social_posts` draft (facts, text, card, Red Flags). Pure functions; the server drafter
 * (src/server/socialDrafter.ts) feeds them the site's own data and saves the result.
 *
 * The text follows the approved template of the post type in Notion ("Office Index Update",
 * Layer 3 > Post Types): an opening line with the period, the new figure and the comparison
 * (month over month and year over year for monthly indexes), one calm big picture line, then
 * `מקור:` and `לעוד מידע ומדדים נוספים: stateofthenation.co.il` (always the site, not the index page).
 */

import {
  buildShareCardModel,
  comparisonIndex,
  isPercentIndex,
  sourceName,
  type ShareCardModel,
} from '../components/share/shareCardModel.ts'
import { formatNumber, percentChange, periodLabel, yearOf } from '../components/charts/chartMath.ts'
import type { HomeSeries } from '../components/home/homeIndexes'
import type { OfficeDashboardMinisterEra } from './fetchOfficeDashboard'
import { OFFICE_INDEX_UPDATE } from '../content/socialPostTypes.ts'
import { checkRedFlags, platformLength, PLATFORM_LIMITS, type RedFlagResult } from './socialRedFlags.ts'

/** The part of a `site_updates` row the drafter reads. */
export type SiteUpdateRow = {
  id: number
  event_type: string
  payload: { updated_indexes?: unknown } | null
  occurred_at: string
}

/** A published `index_data` row with the time it was added. */
export type IndexDataRow = { index_id: number; label: string; created_at: string }

/** Data added this long before a site update still counts as that update's new data. */
const NEW_BEFORE_MS = 2 * 86_400_000
/** ...and this long after it (the update row is written at the end of the run). */
const NEW_AFTER_MS = 3_600_000

/** Index names a site update says were updated. */
export function updatedIndexNames(update: SiteUpdateRow): string[] {
  const raw = update.payload?.updated_indexes
  return Array.isArray(raw) ? raw.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : []
}

/**
 * Index ids a site update published a new latest value for. The update names indexes only (and one
 * name, such as תקציב, belongs to many offices), so an index counts when its latest point on the
 * site is a row added around the update's time. Values still waiting for review are not in
 * `index_data`, so they never count.
 */
export function newLatestIndexes(
  update: SiteUpdateRow,
  indexes: Array<{ id: number; name: string; latestLabel: string | null }>,
  rows: IndexDataRow[],
): number[] {
  const names = new Set(updatedIndexNames(update))
  const at = Date.parse(update.occurred_at)
  if (names.size === 0 || Number.isNaN(at)) return []
  const added = new Set(
    rows
      .filter((r) => {
        const t = Date.parse(r.created_at)
        return t >= at - NEW_BEFORE_MS && t <= at + NEW_AFTER_MS
      })
      .map((r) => `${r.index_id}|${r.label}`),
  )
  return indexes
    .filter((i) => names.has(i.name) && i.latestLabel != null && added.has(`${i.id}|${i.latestLabel}`))
    .map((i) => i.id)
}

/** One comparison: the latest value against an earlier point. */
export type IndexComparison = {
  period: string
  value: number
  valueText: string
  /** Rounded as written in the post: percent (whole when 1 or more) or percentage points. */
  amount: number
  points: boolean
  text: string
}

export type OfficeIndexFacts = {
  /** null for a draft made by hand from the admin's index picker. */
  siteUpdateId: number | null
  indexId: number
  officeId: number
  office: string
  name: string
  title: string
  subject: string
  latestLabel: string
  period: string
  value: number
  valueText: string
  unit: string
  /** The previous point: the year before, or for a monthly index the month before. */
  previous: IndexComparison | null
  /** Monthly indexes: the same month a year before. */
  yearAgo: IndexComparison | null
  /** The big picture line and the numbers it uses. */
  context: {
    kind: 'streak' | 'high' | 'low' | 'years_ago' | 'none'
    line: string | null
    question: string | null
    numbers: number[]
    periods: string[]
  }
  sensitive: boolean
  source: string | null
  sourceUrl: string | null
  /** The link in the post: always the site itself (Amir, 25.12.2026). */
  link: string
  /** The index on the dashboard, for reference in the admin; not in the post. */
  indexUrl: string
}

/** The site's own domain, the one link every post carries. */
export const POST_LINK = 'stateofthenation.co.il'
export const SITE_ORIGIN = 'https://www.stateofthenation.co.il'

const SENSITIVE_RE = /רצח|נרצח|פיגוע|טרור|הרוג|נהרג|חלל|ירי|אלימות|חטוף|נפגע|התאבד/

const YEAR_ORDINALS = ['', 'ראשונה', 'שנייה', 'שלישית', 'רביעית', 'חמישית', 'שישית', 'שביעית', 'שמינית', 'תשיעית', 'עשירית']
const MONTH_ORDINALS = ['', 'ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני', 'תשיעי', 'עשירי']

export function period(series: HomeSeries, i: number): string {
  const raw = series.labels[i] ?? ''
  return series.monthly ? periodLabel(raw) : yearOf(raw)
}

export function valueText(series: HomeSeries, value: number): string {
  const unit = series.display.unit.trim()
  const number = formatNumber(value, series.display.decimals)
  if (unit === '%') return `${number}%`
  return unit ? `${number} ${unit}` : number
}

/** "מספר בוגרי תואר שלישי בכל שנה" → "מספר בוגרי תואר שלישי", to put the period after it. */
export function indexSubject(title: string): string {
  return title
    .trim()
    .replace(/\s+(בכל|לכל|מדי)\s+(שנה|חודש|רבעון)$/, '')
    .replace(/\s+(בשנה|בחודש|לשנה|לחודש)$/, '')
    .trim()
}

/**
 * "ירידה של כ10% לעומת 2024 (7,460)": percent change rounded to whole numbers (with "כ" when
 * rounded) from 1% up, one decimal below that; percentage points for a percentage index.
 */
export function compareTo(series: HomeSeries, last: number, prev: number): IndexComparison | null {
  if (prev < 0 || prev >= last) return null
  const now = series.values[last]!
  const then = series.values[prev]!
  const points = isPercentIndex(series)
  const raw = points ? now - then : percentChange(then, now)
  if (raw == null || !Number.isFinite(raw)) return null
  const size = Math.abs(raw)
  const whole = !points && size >= 1
  const amount = whole ? Math.round(size) : Math.round(size * 10) / 10
  const approx = whole && Math.abs(size - amount) >= 0.05 ? 'כ' : ''
  const by = points ? `${formatNumber(amount, 1)} נקודות אחוז` : `${approx}${formatNumber(amount, whole ? 0 : 1)}%`
  const p = period(series, prev)
  const v = valueText(series, then)
  const signed = raw < 0 ? -amount : amount
  const text =
    amount === 0
      ? `ללא שינוי לעומת ${p} (${v})`
      : `${raw > 0 ? 'עלייה' : 'ירידה'} של ${by} לעומת ${p} (${v})`
  return { period: p, value: then, valueText: v, amount: signed, points, text }
}

/**
 * The big picture line, from the data only:
 *   a run of rises or falls ("זו כבר שנה שנייה ברציפות של ירידה"), else
 *   the highest or lowest value since some period, else
 *   the value five years before.
 * A neutral question ends a run line, never on sensitive topics.
 */
export function bigPicture(series: HomeSeries, sensitive: boolean): OfficeIndexFacts['context'] {
  const none: OfficeIndexFacts['context'] = { kind: 'none', line: null, question: null, numbers: [], periods: [] }
  const values = series.values
  const last = values.length - 1
  if (last < 2) return none
  const monthly = series.monthly
  const v = (i: number) => valueText(series, values[i]!)
  const p = (i: number) => period(series, i)

  // A run of changes in one direction, step by step (year to year, or month to month), on the
  // values as the post writes them, so "7.2 then 7.2" is never called a fall.
  const shown = values.map((x) => Number(x.toFixed(series.display.decimals)))
  const step = (i: number) => Math.sign(shown[i]! - shown[i - 1]!)
  const dir = step(last)
  let run = 0
  if (dir !== 0) for (let i = last; i > 0 && step(i) === dir; i--) run++
  if (run >= 2) {
    const word = dir > 0 ? 'עלייה' : 'ירידה'
    const ord = (monthly ? MONTH_ORDINALS : YEAR_ORDINALS)[run]
    const what = ord
      ? `זו כבר ${monthly ? 'חודש' : 'שנה'} ${ord} ברציפות של ${word}`
      : `זה כבר ${run} ${monthly ? 'חודשים' : 'שנים'} ברציפות של ${word}`
    const line = `אחרי ${v(last - 2)} ב${p(last - 2)} ו${v(last - 1)} ב${p(last - 1)}, ${what}.`
    const nextYear = Number(yearOf(series.labels[last] ?? '')) + 1
    const question = sensitive
      ? null
      : monthly
        ? 'האם המגמה הזו תימשך גם בחודש הבא?'
        : `האם המגמה הזו תימשך גם ב${nextYear}?`
    return {
      kind: 'streak',
      line,
      question,
      numbers: [values[last - 2]!, values[last - 1]!, nextYear, run],
      periods: [p(last - 2), p(last - 1)],
    }
  }

  // Highest or lowest since: the last earlier point that was as high (low), at least 3 steps back.
  if (values.length >= 5) {
    const now = values[last]!
    for (const kind of ['high', 'low'] as const) {
      const beats = (x: number) => (kind === 'high' ? x >= now : x <= now)
      let j = -1
      for (let i = last - 1; i >= 0; i--) if (beats(values[i]!)) { j = i; break }
      const word = kind === 'high' ? 'הגבוה' : 'הנמוך'
      if (j === -1) {
        return {
          kind,
          line: `זה הערך ${word} ביותר מאז תחילת הנתונים ב${p(0)}.`,
          question: null,
          numbers: [],
          periods: [p(0)],
        }
      }
      if (last - j >= (monthly ? 12 : 4)) {
        return {
          kind,
          line: `זה הערך ${word} ביותר מאז ${p(j)} (${v(j)}).`,
          question: null,
          numbers: [values[j]!],
          periods: [p(j)],
        }
      }
    }
  }

  // Five years before, for a yearly index.
  if (!monthly && last >= 5) {
    const j = last - 5
    return {
      kind: 'years_ago',
      line: `לפני חמש שנים, ב${p(j)}, עמד הנתון על ${v(j)}.`,
      question: null,
      numbers: [values[j]!],
      periods: [p(j)],
    }
  }
  return none
}

/** The verified facts a draft may use, all read from the series the site shows. */
export function officeIndexFacts(series: HomeSeries, siteUpdateId: number | null): OfficeIndexFacts {
  const last = series.values.length - 1
  const title = series.title.trim() || series.name
  const sensitive = SENSITIVE_RE.test(`${series.name} ${title}`)
  const previous = compareTo(series, last, last - 1)
  const yearIdx = series.monthly ? comparisonIndex(series, last) : -1
  const yearAgo = series.monthly && yearIdx !== last - 1 ? compareTo(series, last, yearIdx) : null
  return {
    siteUpdateId,
    indexId: series.indexId,
    officeId: series.officeId,
    office: series.office,
    name: series.name,
    title,
    subject: indexSubject(title),
    latestLabel: series.labels[last] ?? '',
    period: period(series, last),
    value: series.values[last]!,
    valueText: valueText(series, series.values[last]!),
    unit: series.display.unit,
    previous,
    yearAgo,
    context: bigPicture(series, sensitive),
    sensitive,
    source: sourceName(series.source),
    sourceUrl: series.source,
    link: POST_LINK,
    indexUrl: `${SITE_ORIGIN}${series.href}`,
  }
}

/** Subjects whose first word is feminine take "עמדה על" ("עלות ממוצעת לתלמיד ... עמדה על"). */
const FEMININE_HEADS = new Set([
  'עלות', 'הוצאה', 'הוצאת', 'הכנסה', 'הכנסת', 'תוחלת', 'צריכת', 'צריכה', 'כמות', 'רמת', 'רמה',
  'תמותת', 'תמותה', 'יתרת', 'יתרה', 'תפוסת', 'תפוסה', 'השקעה', 'השקעת', 'תשואת', 'תשואה',
  'אינפלציה', 'האינפלציה', 'צמיחה', 'הצמיחה', 'אבטלה', 'האבטלה', 'עלייה', 'ירידה',
])

export function standsOn(subject: string): 'עמד' | 'עמדה' {
  const head = subject.trim().split(/\s+/)[0] ?? ''
  return FEMININE_HEADS.has(head) ? 'עמדה' : 'עמד'
}

/**
 * The opening in plain sentences:
 *   "מספר תאונות הדרכים ב2025 עמד על 6,739. זוהי ירידה של כ10% לעומת 2024 (7,460)."
 * A monthly index adds the year before: "...לעומת ספטמבר 2026 (254) וירידה של כ5% לעומת אוקטובר 2025 (400)."
 */
export function openingLine(facts: OfficeIndexFacts, subject: string): string {
  const first = `${subject} ב${facts.period} ${standsOn(subject)} על ${facts.valueText}.`
  const changes = [facts.previous, facts.yearAgo].filter((c): c is IndexComparison => c != null)
  if (changes.length === 0) return first
  const [a, b] = changes
  const second =
    a!.amount === 0
      ? `הנתון לא השתנה לעומת ${a!.period} (${a!.valueText})${b ? `, וביחס לשנה הקודמת זוהי ${b.text}` : ''}.`
      : `זוהי ${a!.text}${b ? ` ו${b.text}` : ''}.`
  return `${first} ${second}`
}

/**
 * Post text in the Notion template's shape. When it is too long for X, the question goes first,
 * then the big picture line, then the long description gives way to the short index name.
 */
export function officeIndexPostBody(facts: OfficeIndexFacts): string {
  const opening = (subject: string) => openingLine(facts, subject)
  const footer = [facts.source ? `מקור: ${facts.source}` : null, `לעוד מידע ומדדים נוספים: ${facts.link}`]
    .filter(Boolean)
    .join('\n')
  const { line, question } = facts.context
  const build = (subject: string, picture: string | null) =>
    [opening(subject), picture, footer].filter(Boolean).join('\n\n')
  const tries = [
    build(facts.subject, line && question ? `${line} ${question}` : line),
    build(facts.subject, line),
    build(facts.subject, null),
    build(facts.name, null),
  ]
  return tries.find((t) => platformLength(t, 'x') <= PLATFORM_LIMITS.x) ?? tries[tries.length - 1]!
}

/** A `social_posts` row ready to insert. */
export type SocialDraftInsert = {
  post_type: string
  platform: 'x'
  status: 'draft'
  title: string
  body: string
  facts: OfficeIndexFacts
  visual: { template: 'chart'; index: number; format: 'x'; card: ShareCardModel }
  red_flags: RedFlagResult
  source_update_id: number | null
  /** The day the draft was made, so it shows on that day in the calendar. Still a draft. */
  scheduled_at: string
  created_by: 'auto' | 'manual'
  dedupe_key: string
}

/**
 * One draft per index per data point: the dedupe key holds the index and its latest label, so
 * running again, or a second update about the same value, never makes a second draft. The card
 * is stored with the draft, so its image matches the numbers in the text.
 *
 * `update: null` is a draft Amir asked for from the admin's index picker: same text and card, made
 * by hand, and a key of its own, so it can be made again whenever he wants.
 */
export function officeIndexDraft(
  series: HomeSeries,
  update: SiteUpdateRow | null,
  { eras, now }: { eras: OfficeDashboardMinisterEra[]; now: number },
): SocialDraftInsert {
  const facts = officeIndexFacts(series, update?.id ?? null)
  const key = `${OFFICE_INDEX_UPDATE.key}:${facts.indexId}:${facts.latestLabel}:x`
  const body = officeIndexPostBody(facts)
  return {
    post_type: OFFICE_INDEX_UPDATE.key,
    platform: 'x',
    status: 'draft',
    title: `${facts.name}, ${facts.period}`,
    body,
    facts,
    visual: {
      template: 'chart',
      index: facts.indexId,
      format: 'x',
      card: buildShareCardModel(series, eras, { start: 0, now }),
    },
    red_flags: checkRedFlags(body, { platform: 'x', facts }),
    source_update_id: update?.id ?? null,
    scheduled_at: new Date(now).toISOString(),
    created_by: update ? 'auto' : 'manual',
    dedupe_key: update ? key : `${key}:manual:${now}`,
  }
}
