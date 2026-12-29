/**
 * The "minister eras comparison" card and the per-minister averages behind it and the post text.
 * Pure, so `node --test` can check it.
 */

import { formatNumber, percentChange } from '../charts/chartMath.ts'
import { eraAverages, type EraAverage } from '../government/dashboard/dashboardStats.ts'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import type { HomeSeries } from '../home/homeIndexes'
import { buildShareCardModel, isPercentIndex, type ShareCardModel } from './shareCardModel.ts'

/** Most ministers on one card: the latest ones. */
export const ERAS_MAX = 6

export type EraSummary = {
  personId: number
  name: string
  imageUrl: string | null
  color: string | null
  startYear: number | null
  endYear: number | null
  serving: boolean
  /** "2015 עד 2019", or "מ2023" for the serving minister. */
  years: string
  average: number
  averageText: string
  /** The value at the last point of the term (the latest value for the serving minister). */
  endValue: number
  endValueText: string
  count: number
  firstIndex: number
  /** The term's last point in the series. */
  lastIndex: number
}

const yearOf = (iso: string | null) => (iso ? Number(iso.slice(0, 4)) || null : null)

/**
 * Decimals for a minister's average. A plain count (no ₪, no %, not scaled to מיליון etc.) of 10 or
 * more is shown whole (242, not 241.7). Money, percentages, scaled and small values keep one more
 * decimal than the index.
 */
export function averageDecimals(series: HomeSeries, average: number): number {
  const { unit, divisor, decimals } = series.display
  const plainCount = !unit.includes('₪') && !isPercentIndex(series) && divisor === 1
  if (plainCount && Math.abs(average) >= 10) return 0
  return Math.max(decimals, 1)
}

/** The averages of the latest ministers, oldest first, as the card and the post text show them. */
export function eraSummaries(
  series: HomeSeries,
  eras: OfficeDashboardMinisterEra[],
  { now = Date.now(), max = ERAS_MAX }: { now?: number; max?: number } = {},
): EraSummary[] {
  const all: EraAverage[] = eraAverages(eras, series.values, series.labels, series.dates, series.monthly, now)
  const percent = isPercentIndex(series)
  return all.slice(-max).map((e) => {
    const decimals = averageDecimals(series, e.average)
    const startYear = yearOf(e.startDate)
    const endYear = yearOf(e.endDate)
    const serving = e.endDate == null
    const years = serving
      ? `מ${startYear ?? ''}`
      : startYear === endYear
        ? `${startYear ?? ''}`
        : `${startYear ?? ''} עד ${endYear ?? ''}`
    return {
      personId: e.personId,
      name: e.fullName,
      imageUrl: e.imageUrl,
      color: e.factionColor,
      startYear,
      endYear,
      serving,
      years,
      average: Number(e.average.toFixed(decimals)),
      // Without a trailing zero (242, not 242.0).
      averageText: `${formatNumber(e.average, decimals).replace(/\.0+$/, '')}${percent ? '%' : ''}`,
      // As the chart shows the point: the index's own decimals.
      endValue: series.values[e.lastIndex]!,
      endValueText: `${formatNumber(series.values[e.lastIndex]!, series.display.decimals)}${percent ? '%' : ''}`,
      count: e.count,
      firstIndex: e.firstIndex,
      lastIndex: e.lastIndex,
    }
  })
}

/**
 * The card: the same chart and minister timeline as the share card; only the header changes.
 * The big number is the current minister's average, with the change from the minister before.
 */
export function buildErasCardModel(
  series: HomeSeries,
  eras: OfficeDashboardMinisterEra[],
  summaries: EraSummary[],
  { now }: { now?: number } = {},
): ShareCardModel {
  const base = buildShareCardModel(series, eras, { start: 0, now, titlePeriod: false })
  const n = summaries.length
  const current = summaries[n - 1]
  const previous = summaries[n - 2]
  let change: ShareCardModel['change'] = null
  if (current && previous) {
    const points = isPercentIndex(series)
    const raw = points ? current.average - previous.average : percentChange(previous.average, current.average)
    if (raw != null && Number.isFinite(raw)) {
      const size = Math.abs(raw)
      const by = points ? `${formatNumber(size, 1)} נקודות אחוז` : `${formatNumber(size, size >= 10 ? 0 : 1)}%`
      change =
        size < 0.05
          ? { text: `ללא שינוי לעומת תקופת ${previous.name}`, trend: 'flat' }
          : { text: `${raw > 0 ? 'גבוה' : 'נמוך'} ב${by} מתקופת ${previous.name}`, trend: raw > 0 ? 'up' : 'down' }
    }
  }
  return {
    ...base,
    value: current?.averageText ?? base.value,
    unitLine: current ? `ממוצע בתקופת ${current.name}` : base.unitLine,
    change: current ? change : base.change,
  }
}

/**
 * The term ends to compare, oldest first: one per minister, and when two ministers' terms end on the
 * same point (a short term next to a long one), only the later minister keeps it.
 */
export function eraEnds(summaries: EraSummary[]): EraSummary[] {
  return summaries.filter((s, i) => summaries[i + 1]?.lastIndex !== s.lastIndex)
}

/**
 * The end-of-term card: the regular chart and minister band, with the value at the end of each
 * term labelled on the chart. The big number is the latest value, with the change from the end of
 * the term before.
 */
export function buildEraEndsCardModel(
  series: HomeSeries,
  eras: OfficeDashboardMinisterEra[],
  summaries: EraSummary[],
  { now }: { now?: number } = {},
): ShareCardModel {
  const ends = eraEnds(summaries)
  const base = buildShareCardModel(series, eras, { start: 0, now, marks: ends.map((e) => e.lastIndex) })
  // The minister before the one whose term holds the latest point.
  const last = series.values.length - 1
  const latest = series.values[last]!
  const previous = [...ends].reverse().find((e) => e.lastIndex < last)
  let change: ShareCardModel['change'] = null
  if (previous) {
    const points = isPercentIndex(series)
    const raw = points ? latest - previous.endValue : percentChange(previous.endValue, latest)
    if (raw != null && Number.isFinite(raw)) {
      const size = Math.abs(raw)
      const by = points ? `${formatNumber(size, 1)} נקודות אחוז` : `${formatNumber(size, size >= 10 ? 0 : 1)}%`
      change =
        size < 0.05
          ? { text: `ללא שינוי מסוף תקופת ${previous.name}`, trend: 'flat' }
          : { text: `${raw > 0 ? 'גבוה' : 'נמוך'} ב${by} מסוף תקופת ${previous.name}`, trend: raw > 0 ? 'up' : 'down' }
    }
  }
  return { ...base, change: previous ? change : base.change }
}
