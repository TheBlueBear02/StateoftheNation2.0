/**
 * Share card ("version D" of the post design, agreed on the design canvas): the numbers and the
 * chart geometry for one index, as plain data. The site's share button and the social-post
 * renderer feed the same model to `ShareCard`, so a post and a shared image look the same.
 *
 * Kept free of React/DOM so it can be unit-tested with `node --test`.
 */
import { formatNumber, niceStep, percentChange, periodLabel, tickDecimals, yearOf } from '../charts/chartMath.ts'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import type { HomeSeries } from '../home/homeIndexes'

/** X post size (16:9). */
export const SHARE_CARD_SIZE = { width: 1200, height: 675 } as const

/** Chart box inside the card frame, and its plot insets. */
export const SHARE_CHART = { width: 1096, height: 320, left: 64, right: 28, top: 40, labelSize: 20 } as const

/**
 * Bars beyond this many are drawn as a line. As on the dashboard: monthly series (about 140 to
 * 220 months) stay bars, thin ones (4 to 7px).
 */
export const MAX_CARD_BARS = 400
const DAY = 86_400_000
const YEAR = 365.25 * DAY
/** A minister column narrower than this shows the name only, and below the second, nothing. */
const MIN_FACE_WIDTH = 46
const MIN_NAME_WIDTH = 30
/** Terms shorter than this are dropped, as on the site's minister band. */
const MIN_TERM_DAYS = 20

export type ShareTrend = 'up' | 'down' | 'flat'

export type ShareLabel = {
  x: number
  y: number
  text: string
  /** SVG text-anchor in RTL text: 'start' puts the right edge at x, 'end' the left edge. */
  anchor: 'start' | 'middle' | 'end'
  /** 'value' for numbers on the chart, 'note' for the small grey line over the peak. */
  tone: 'value' | 'note'
}

export type ShareDot = { x: number; y: number; tone: 'mid' | 'peak' | 'last' }

export type ShareBar = { x: number; y: number; width: number; height: number; latest: boolean }

export type ShareAxisLabel = { x: number; text: string; latest: boolean }

export type ShareChartModel = {
  kind: 'bar' | 'line'
  width: number
  height: number
  plotLeft: number
  plotRight: number
  /** Y of the x axis line. */
  baseline: number
  yTicks: { y: number; text: string }[]
  xLabels: ShareAxisLabel[]
  bars: ShareBar[]
  /** Line path and the closed area under it (line charts only). */
  linePath: string | null
  areaPath: string | null
  dots: ShareDot[]
  labels: ShareLabel[]
}

export type ShareMinisterColumn = {
  key: string
  width: number
  gap: boolean
  name: string
  imageUrl: string | null
  color: string | null
  initials: string
  showFace: boolean
  /** False in a column too narrow for even a cut name. */
  showName: boolean
}

export type ShareCardModel = {
  office: string
  /** The index's full description (its short name when it has none). */
  title: string
  /** Title type size in px and the most lines it may take (see {@link titleLayout}). */
  titleSize: number
  titleLines: number
  /** The big number: the latest value. */
  value: string
  /** Under the number: unit and period of the latest value. */
  unitLine: string
  change: { text: string; trend: ShareTrend } | null
  /** Human name of the data source, e.g. הלמ״ס; null when the index has none. */
  source: string | null
  chart: ShareChartModel
  /** Minister columns under the chart, sharing its plot insets; empty without eras. */
  ministers: ShareMinisterColumn[]
}

/** Names of the source sites the indexes link to; other sites show their host name. */
const SOURCE_NAMES: Record<string, string> = {
  'cbs.gov.il': 'הלמ״ס',
  'next.obudget.org': 'מפתח התקציב',
  'shkifut.education.gov.il': 'משרד החינוך',
  'shabak.gov.il': 'השב״כ',
  'data.worldbank.org': 'הבנק העולמי',
  'fs.knesset.gov.il': 'הכנסת',
  'idi.org.il': 'המכון הישראלי לדמוקרטיה',
  'iaa.gov.il': 'רשות שדות התעופה',
  'globes.co.il': 'גלובס',
  'en.wikipedia.org': 'ויקיפדיה',
  'he.wikipedia.org': 'ויקיפדיה',
  'abrahaminitiatives.org.il': 'יוזמות אברהם',
  'btl.gov.il': 'הביטוח הלאומי',
}

export function sourceName(source: string | null | undefined): string | null {
  const raw = source?.trim()
  if (!raw) return null
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '')
    return SOURCE_NAMES[host] ?? host
  } catch {
    return raw
  }
}

function toTime(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso)
  return Number.isNaN(t) ? null : t
}

function initials(fullName: string): string {
  const parts = fullName.replace(/['׳"״]/g, '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2)
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`
}

const round = (n: number) => Math.round(n * 10) / 10

/** The comparison point for the change line: a year back for monthly data, else the point before. */
export function comparisonIndex(series: HomeSeries, last: number): number {
  if (!series.monthly) return last - 1
  const lastTime = toTime(series.dates[last])
  if (lastTime == null) return last - 1
  for (let i = last - 1; i >= 0; i--) {
    const t = toTime(series.dates[i])
    if (t != null && lastTime - t >= YEAR - 20 * DAY) return i
  }
  return last - 1
}

function period(series: HomeSeries, i: number): string {
  const raw = series.labels[i] ?? ''
  return series.monthly ? periodLabel(raw) : yearOf(raw)
}

/**
 * The card title with the period of the big number: "מספר תאונות הדרכים ב2025". A leftover
 * "בכל שנה" ending is dropped, a "בשנה" / "בחודש" in the title becomes the period, and in a title
 * of several sentences the period goes after the first.
 */
export function titleWithPeriod(title: string, when: string): string {
  const subject = title.trim().replace(/\s+(בכל|לכל|מדי)\s+(שנה|חודש|רבעון)$/, '')
  if (!when) return subject
  // "מחיר ליטר דלק בתחילת השנה" → "מחיר ליטר דלק בתחילת 2025", not "...בתחילת השנה ב2025".
  const at = /\s(בתחילת|בסוף|במהלך)\s+השנה$/.exec(subject)
  if (at && /^\d{4}$/.test(when)) return `${subject.slice(0, at.index)} ${at[1]} ${when}`
  // "...בפיגועים בחודש" → "...בפיגועים באוקטובר 2026"; "...שנפתחו בשנה לכל אלף" → "...שנפתחו ב2025 לכל אלף".
  const word = /^\d{4}$/.test(when) ? 'בשנה' : 'בחודש'
  const inTitle = new RegExp(`(^|\\s)${word}(?=[\\s,.:]|$)`).exec(subject)
  if (inTitle) {
    const start = inTitle.index + inTitle[1]!.length
    return `${subject.slice(0, start)}ב${when}${subject.slice(start + word.length)}`
  }
  const dot = subject.indexOf('. ')
  return dot > 0 ? `${subject.slice(0, dot)} ב${when}${subject.slice(dot)}` : `${subject} ב${when}`
}

/** True for an index that is itself a percentage (its change is told in percentage points). */
export function isPercentIndex(series: HomeSeries): boolean {
  return series.display.unit.trim() === '%'
}

/**
 * The change of the latest value against its comparison point: in percent, or in percentage points
 * for an index that is itself a percentage. Against a zero, where no percent can be told, the plain
 * difference (`absolute`). Rounded to one decimal, sign kept; null only with a single point.
 */
export function latestChange(
  series: HomeSeries,
): { amount: number; points: boolean; absolute: boolean; prev: number } | null {
  const last = series.values.length - 1
  if (last < 1) return null
  const prev = comparisonIndex(series, last)
  const now = series.values[last]!
  const before = series.values[prev]!
  const points = isPercentIndex(series)
  const raw = points ? now - before : percentChange(before, now)
  if (raw != null && Number.isFinite(raw)) return { amount: Math.round(raw * 10) / 10, points, absolute: false, prev }
  if (!Number.isFinite(now) || !Number.isFinite(before)) return null
  return { amount: now - before, points, absolute: true, prev }
}

/** "עלייה של 9.6% לעומת 2024" or "...של 0.1 נקודות אחוז...": neutral words, no sign, no dash. */
export function cardChange(series: HomeSeries): ShareCardModel['change'] {
  const change = latestChange(series)
  if (!change) return null
  const than = `לעומת ${period(series, change.prev)}`
  if (change.amount === 0) return { text: `ללא שינוי ${than}`, trend: 'flat' }
  // From zero: "עלייה של 2 לעומת אוקטובר 2025 (0)".
  const decimals = series.display.decimals
  const size = formatNumber(Math.abs(change.amount), change.absolute ? decimals : 1)
  const by = change.absolute ? size : change.points ? `${size} נקודות אחוז` : `${size}%`
  const tail = change.absolute ? ` (${formatNumber(series.values[change.prev], decimals)})` : ''
  return change.amount > 0
    ? { text: `עלייה של ${by} ${than}${tail}`, trend: 'up' }
    : { text: `ירידה של ${by} ${than}${tail}`, trend: 'down' }
}

/** Year step for the axis, so a long series gets at most ~6 year labels. */
function yearStep(spanYears: number): number {
  for (const step of [1, 2, 5, 10, 20]) if (spanYears / step <= 6) return step
  return 50
}

/** Years between value labels: every 3 for a decade or so, wider for longer series. */
function labelEvery(spanYears: number): number {
  return Math.max(3, Math.ceil(spanYears / 5))
}

/**
 * Title size for its length, on the header's text column (~820px beside the logo): one big line for
 * short titles, smaller type on up to three lines for the long descriptions. Line counts are an
 * estimate (Heebo bold runs about half an em per character); the card clamps at `lines` anyway.
 */
export function titleLayout(title: string): { size: number; lines: number; extra: number } {
  const len = title.trim().length
  const oneLine = 42 * 1.1
  if (len <= 36) return { size: 42, lines: 1, extra: 0 }
  if (len <= 46) return { size: 34, lines: 1, extra: 0 }
  const lines = Math.min(3, Math.ceil(len / 54))
  return { size: 28, lines, extra: Math.max(0, Math.ceil(lines * 28 * 1.15 - oneLine)) }
}

/** Rough width of an axis tick in Heebo at `size` px: digits ~0.56em, % ~0.8em, . and , ~0.28em. */
export function tickWidth(text: string, size: number): number {
  let em = 0
  for (const ch of text) em += ch === '%' ? 0.8 : ch === '.' || ch === ',' ? 0.28 : 0.56
  return em * size
}

/** Labelled points closer than this (px) would overlap: the older one is left out. */
const MARK_GAP = 64

/**
 * The marked points to label, newest first kept: the latest point always, then each mark that is
 * not too close to one already kept. Local indexes (from the chart's first point).
 */
function spacedMarks(marks: number[], last: number, xOf: (i: number) => number): Set<number> {
  const kept: number[] = [last]
  for (const i of [...new Set(marks)].filter((m) => m >= 0 && m < last).sort((a, b) => b - a)) {
    if (kept.every((k) => Math.abs(xOf(k) - xOf(i)) >= MARK_GAP)) kept.push(i)
  }
  return new Set(kept)
}

/**
 * @param marks Series indexes to label instead of the usual ones (every few years and the peak):
 *   the end of each minister's term on the end-of-term card. The latest point is always labelled.
 */
function buildChart(series: HomeSeries, start: number, h: number, marks?: number[]): ShareChartModel {
  const { width: w, left: minPadL, right: padR, top: padT, labelSize } = SHARE_CHART
  const padB = labelSize + 16
  const values = series.values.slice(start)
  const labels = series.labels.slice(start)
  const dates = series.dates.slice(start)
  const n = values.length
  const last = n - 1
  const decimals = series.display.decimals
  const kind: 'bar' | 'line' = series.kind === 'bar' && n <= MAX_CARD_BARS ? 'bar' : 'line'

  const max = Math.max(...values)
  const min = Math.min(...values)
  const lo = kind === 'line' ? min : Math.min(0, min)
  const step = niceStep((max - lo) / 4 || Math.abs(max) || 1)
  const top = Math.ceil(max / step) * step || step
  const bottom = Math.floor(lo / step) * step
  const ih = h - padT - padB
  const y = (v: number) => padT + ih - ((v - bottom) / (top - bottom || 1)) * ih
  const baseline = padT + ih
  const tickDec = tickDecimals(step)
  // A percentage carries its % on the axis ticks and on the value labels.
  const unitSuffix = isPercentIndex(series) ? '%' : ''
  const yTicks: ShareChartModel['yTicks'] = []
  for (let t = bottom; t <= top + step / 1e6; t += step) yTicks.push({ y: round(y(t)), text: `${formatNumber(t, tickDec)}${unitSuffix}` })
  // Room for the longest tick (drawn 12px left of the plot, +1px): wider only when a tick would be cut.
  const padL = Math.max(minPadL, Math.ceil(Math.max(0, ...yTicks.map((t) => tickWidth(t.text, labelSize)))) + 13)
  const iw = w - padL - padR

  const fmt = (v: number) => `${formatNumber(v, decimals)}${unitSuffix}`
  const peak = values.indexOf(max)
  const times = dates.map((d) => toTime(d))
  const years = labels.map((l) => Number(yearOf(l)))
  const firstYear = years[0] ?? 0
  const lastYear = years[last] ?? firstYear
  const spanYears = Math.max(1, lastYear - firstYear + (kind === 'bar' ? 1 : 0))
  const every = labelEvery(spanYears)
  const localMarks = marks?.map((m) => m - start)

  const chart: ShareChartModel = {
    kind,
    width: w,
    height: h,
    plotLeft: padL,
    plotRight: w - padR,
    baseline: round(baseline),
    yTicks,
    xLabels: [],
    bars: [],
    linePath: null,
    areaPath: null,
    dots: [],
    labels: [],
  }
  if (kind === 'bar') {
    const slot = iw / n
    const bw = slot * 0.66
    const zero = y(Math.max(bottom, 0))
    const xEvery = Math.ceil(n / 7)
    // Monthly bars: year labels at each labelled January, value labels a whole number of years
    // back from the latest month (same month), and not crowding the latest or the peak.
    const ystep = yearStep(spanYears)
    const crowds = (i: number) => (Math.abs(i - last) < 9 && i !== last) || (Math.abs(i - peak) < 9 && i !== peak)
    const marked = localMarks ? spacedMarks(localMarks, last, (i) => padL + i * slot + slot / 2) : null
    values.forEach((v, i) => {
      const x = padL + i * slot + (slot - bw) / 2
      const yy = y(v)
      chart.bars.push({
        x: round(x),
        y: round(Math.min(yy, zero)),
        width: round(bw),
        height: round(Math.abs(zero - yy)),
        latest: i === last,
      })
      const cx = round(x + bw / 2)
      if (series.monthly) {
        const yr = years[i]!
        const january = (dates[i] ?? '').slice(5, 7) === '01' && (i === 0 || years[i - 1] !== yr)
        if (january && yr % ystep === 0 && cx > padL + 24) chart.xLabels.push({ x: cx, text: String(yr), latest: false })
      } else if ((last - i) % xEvery === 0) {
        chart.xLabels.push({ x: cx, text: labels[i]!, latest: i === last })
      }
      // The latest, every few years back from it, and the peak.
      const labelled = marked
        ? marked.has(i)
        : series.monthly
          ? i === last || i === peak || ((last - i) % (every * 12) === 0 && !crowds(i))
          : (last - i) % every === 0 || i === peak
      if (labelled) {
        chart.labels.push({ x: cx, y: round(Math.min(yy, zero) - 12), text: fmt(v), anchor: 'middle', tone: 'value' })
      }
    })
    chart.baseline = round(zero)
    return chart
  }

  const x = (i: number) => padL + (n > 1 ? (i / (n - 1)) * iw : iw / 2)
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${round(x(i))} ${round(y(v))}`).join(' ')
  chart.linePath = path
  chart.areaPath = `${path} L${round(x(last))} ${round(baseline)} L${padL} ${round(baseline)} Z`

  // Year labels on the axis, at the first point of each labelled year (its January for monthly data).
  const ystep = yearStep(spanYears)
  values.forEach((_, i) => {
    const yr = years[i]!
    if (i > 0 && years[i - 1] === yr) return
    // A monthly series that starts mid-year gets no label for that first, partial year.
    if (series.monthly && (dates[i] ?? '').slice(5, 7) !== '01') return
    if (yr % ystep !== 0 || x(i) <= padL + 24) return
    chart.xLabels.push({ x: round(x(i)), text: String(yr), latest: false })
  })

  // Marked points: a dot and its value at each mark, and the latest point; no peak.
  if (localMarks) {
    const marked = spacedMarks(localMarks, last, x)
    for (const i of [...marked].sort((a, b) => a - b)) {
      const v = values[i]!
      chart.dots.push({ x: round(x(i)), y: round(y(v)), tone: i === last ? 'last' : 'mid' })
      if (i === last) {
        chart.labels.push({ x: round(x(i) + 6), y: round(y(v) - 16), text: fmt(v), anchor: 'start', tone: 'value' })
        continue
      }
      const atEdge = x(i) < padL + 70
      chart.labels.push({
        x: round(atEdge ? x(i) - 6 : x(i) + 6),
        y: round(y(v) - 14),
        text: fmt(v),
        anchor: atEdge ? 'end' : 'start',
        tone: 'value',
      })
    }
    return chart
  }

  const tLast = times[last]
  const tPeak = times[peak]
  const near = (a: number | null | undefined, b: number | null | undefined) =>
    a != null && b != null && Math.abs(a - b) < YEAR - DAY
  // Every few years back from the latest year, away from the latest point and the peak.
  values.forEach((v, i) => {
    const yr = years[i]!
    if (i > 0 && years[i - 1] === yr) return
    if ((lastYear - yr) % every !== 0 || i === last || i === peak) return
    if (near(times[i], tLast) || near(times[i], tPeak)) return
    chart.dots.push({ x: round(x(i)), y: round(y(v)), tone: 'mid' })
    // Up and to the left of the point, clear of a rising line; near the left edge, to the right
    // instead, so it does not run over the y axis numbers.
    const atEdge = x(i) < padL + 70
    chart.labels.push({
      x: round(atEdge ? x(i) - 6 : x(i) + 6),
      y: round(y(v) - 14),
      text: fmt(v),
      anchor: atEdge ? 'end' : 'start',
      tone: 'value',
    })
  })

  // The peak: dot, value and "שיא, <period>" above it; centered unless that would cross the plot edge.
  const px = x(peak)
  const peakAnchor: ShareLabel['anchor'] = px < padL + 60 ? 'end' : px > w - padR - 60 ? 'start' : 'middle'
  const peakX = peakAnchor === 'middle' ? px : peakAnchor === 'end' ? px - 6 : px + 6
  if (peak !== last) chart.dots.push({ x: round(px), y: round(y(max)), tone: 'peak' })
  // The note line goes only where it fits above the plot; the value label always shows.
  if (y(max) - 44 >= 14) {
    chart.labels.push({ x: round(peakX), y: round(y(max) - 44), text: `שיא, ${period(series, start + peak)}`, anchor: peakAnchor, tone: 'note' })
  }
  chart.labels.push({ x: round(peakX), y: round(y(max) - 18), text: fmt(max), anchor: peakAnchor, tone: 'value' })

  // The latest point: above it, reaching left so it stays inside the plot. Left out when the
  // peak's label sits right next to it (the latest value is also the big number).
  chart.dots.push({ x: round(x(last)), y: round(y(values[last]!)), tone: 'last' })
  if (peak !== last && !near(tLast, tPeak)) {
    chart.labels.push({ x: round(x(last) + 6), y: round(y(values[last]!) - 16), text: fmt(values[last]!), anchor: 'start', tone: 'value' })
  }
  return chart
}

/** Time span the chart's x axis covers, as the site's minister band reads it. */
function chartDomain(kind: 'bar' | 'line', labels: string[], dates: string[]): [number, number] | null {
  if (labels.length === 0) return null
  // Monthly bars: from the first month to the end of the latest one.
  if (kind === 'bar' && !/^\d{4}$/.test(labels[0]!.trim()) && dates.length > 1) {
    const a = toTime(dates[0])
    const b = toTime(dates[dates.length - 1])
    const before = toTime(dates[dates.length - 2])
    if (a != null && b != null && before != null && b > a) return [a, b + (b - before)]
  }
  if (kind === 'bar') {
    const first = Number(yearOf(labels[0]!))
    const last = Number(yearOf(labels[labels.length - 1]!))
    if (Number.isFinite(first) && Number.isFinite(last)) return [Date.UTC(first, 0, 1), Date.UTC(last + 1, 0, 1)]
  }
  const a = toTime(dates[0])
  const b = toTime(dates[dates.length - 1])
  return a != null && b != null && b > a ? [a, b] : null
}

/**
 * Minister columns, as on the site's band: each as wide as the time in office within the chart,
 * time with no minister kept as an empty column so later columns stay under their years.
 */
export function ministerColumns(
  eras: OfficeDashboardMinisterEra[],
  kind: 'bar' | 'line',
  labels: string[],
  dates: string[],
  now = Date.now(),
  /** The chart's plot width, so the columns sit under it (wider axis labels narrow it). */
  plot = SHARE_CHART.width - SHARE_CHART.left - SHARE_CHART.right,
): ShareMinisterColumn[] {
  const domain = chartDomain(kind, labels, dates)
  if (!domain || eras.length === 0) return []
  const [d0, d1] = domain
  const segs: Array<{ days: number; era: OfficeDashboardMinisterEra | null }> = []
  let cursor = d0
  const addGap = (until: number) => {
    if (until - cursor >= DAY * MIN_TERM_DAYS) segs.push({ days: (until - cursor) / DAY, era: null })
  }
  for (const era of eras) {
    const s = toTime(era.startDate)
    if (s == null) continue
    const e = toTime(era.endDate) ?? now
    const from = Math.max(s, d0, cursor)
    const to = Math.min(e, d1)
    if (to - from < DAY * MIN_TERM_DAYS) continue
    addGap(from)
    cursor = to
    const prev = segs[segs.length - 1]
    if (prev?.era && prev.era.personId === era.personId) {
      prev.days += (to - from) / DAY
      continue
    }
    segs.push({ days: (to - from) / DAY, era })
  }
  addGap(Math.min(d1, now))
  const total = segs.reduce((sum, s) => sum + s.days, 0)
  if (total <= 0 || !segs.some((s) => s.era)) return []
  return segs.map((s, i) => {
    const width = round((s.days / total) * plot)
    if (!s.era) {
      return { key: `gap-${i}`, width, gap: true, name: '', imageUrl: null, color: null, initials: '', showFace: false, showName: false }
    }
    return {
      key: `${s.era.personId}-${i}`,
      width,
      gap: false,
      name: s.era.fullName,
      imageUrl: s.era.imageUrl,
      color: s.era.factionColor,
      initials: initials(s.era.fullName),
      showFace: width >= MIN_FACE_WIDTH,
      showName: width >= MIN_NAME_WIDTH,
    }
  })
}

/**
 * @param start First point shown (the chart's range window); the change line always compares the
 *   latest point with its own comparison point, whatever the range.
 */
export function buildShareCardModel(
  series: HomeSeries,
  eras: OfficeDashboardMinisterEra[],
  {
    start = 0,
    now,
    titlePeriod = true,
    marks,
  }: {
    start?: number
    now?: number
    /** False on the eras card, which is about many periods. */
    titlePeriod?: boolean
    /** Series indexes to label on the chart instead of the usual ones (see buildChart). */
    marks?: number[]
  } = {},
): ShareCardModel {
  const n = series.values.length
  const from = Math.max(0, Math.min(start, n - 2))
  const last = n - 1
  const plain = series.title.trim() || series.name
  const title = titlePeriod ? titleWithPeriod(plain, period(series, last)) : plain
  const layout = titleLayout(title)
  // A title on more lines takes its room from the chart, so the card keeps its size.
  const chart = buildChart(series, from, SHARE_CHART.height - layout.extra, marks)
  const unit = series.display.unit
  // A percentage carries its % in the big number; other units go on the line under it.
  const percent = isPercentIndex(series)
  // The period is in the title; the line keeps only the unit (none for a percentage). With no unit
  // and no change to show, the frequency, so the number never stands alone.
  const change = cardChange(series)
  const unitText = percent ? '' : unit.trim()
  const unitLine = unitText || (change ? '' : series.frequency === 'month' ? 'נתון חודשי' : 'נתון שנתי')
  return {
    office: series.office,
    title,
    titleSize: layout.size,
    titleLines: layout.lines,
    value: `${formatNumber(series.values[last], series.display.decimals)}${percent ? '%' : ''}`,
    unitLine,
    change,
    source: sourceName(series.source),
    chart,
    ministers: ministerColumns(eras, chart.kind, series.labels.slice(from), series.dates.slice(from), now, chart.plotRight - chart.plotLeft),
  }
}
