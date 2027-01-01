import { formatNumber, isSubYearly, percentChange, periodLabel, yearOf } from '../charts/chartMath.ts'
import type { TimeSeriesPoint } from '../charts/TimeSeriesChart'
import type { OfficeDashboardIndex } from '../../lib/fetchOfficeDashboard'
import type { HotOfficeIndexSlide } from '../../lib/hotOfficeIndexes'

/**
 * Presentation for the homepage index charts, boxes and fast facts.
 * The `indexes` table has no unit / scale column, so the unit words and the
 * divisor live here, keyed by `indexes.id`. Indexes without an entry fall back
 * to an automatic scale (מיליון / מיליארד / טריליון) and no unit word.
 */
export type IndexDisplay = {
  /** Unit after the number, e.g. `מקרי רצח`, `טריליון ₪`. */
  unit: string
  /** Raw value ÷ divisor = displayed value. */
  divisor: number
  decimals: number
  /**
   * One sentence for the fast-facts band, with `{value}` (already formatted) and `{period}`
   * slots; null = no fact. A string, not a function, so the series can be sent from the server.
   */
  fact?: string | null
}

export const HOME_INDEX_DISPLAY: Record<number, IndexDisplay> = {
  2: {
    unit: 'מקרי רצח',
    divisor: 1,
    decimals: 0,
    fact: 'בשנת {period} היו {value} מקרי רצח בחברה הערבית.',
  },
  22: {
    unit: 'הרוגים',
    divisor: 1,
    decimals: 0,
    fact: 'בשנת {period} נהרגו {value} בני אדם בתאונות דרכים.',
  },
  41: {
    unit: 'טריליון ₪',
    divisor: 1e12,
    decimals: 2,
    fact: 'החוב הממשלתי ב־{period} עמד על {value} טריליון ₪.',
  },
  11: {
    unit: 'מיליארד ₪',
    divisor: 1e9,
    decimals: 1,
    fact: 'תקציב משרד החינוך בפועל ב־{period} היה {value} מיליארד ₪.',
  },
  42: {
    unit: '',
    divisor: 1,
    decimals: 1,
    fact: null,
  },
}

function autoDisplay(index: OfficeDashboardIndex): IndexDisplay {
  const values = index.points.map((p) => Math.abs(p.value))
  const max = values.length ? Math.max(...values) : 0
  if (max >= 1e12) return { unit: 'טריליון', divisor: 1e12, decimals: 2 }
  if (max >= 1e9) return { unit: 'מיליארד', divisor: 1e9, decimals: 1 }
  if (max >= 1e6) return { unit: 'מיליון', divisor: 1e6, decimals: 1 }
  const hasFraction = index.points.some((p) => !Number.isInteger(p.value))
  return { unit: '', divisor: 1, decimals: hasFraction ? 1 : 0 }
}

export function indexDisplay(index: OfficeDashboardIndex): IndexDisplay {
  return HOME_INDEX_DISPLAY[index.id] ?? autoDisplay(index)
}

export type HomeSeries = {
  key: number
  officeId: number
  indexId: number
  office: string
  /** Short name (boxes) and long title (chart). */
  name: string
  title: string
  kind: 'bar' | 'line'
  source: string | null
  display: IndexDisplay
  /** Display values (already divided). */
  values: number[]
  /** Raw DB labels, e.g. `2025` or `01.06.2026`. */
  labels: string[]
  /** ISO dates of each point. */
  dates: string[]
  points: TimeSeriesPoint[]
  /** True when the labels are dates (monthly or finer): drives axis and period labels. */
  monthly: boolean
  /**
   * How often the index gets a value, as indexes.frequency says (the labels decide while that
   * column is missing). Shown next to the title: titles no longer say "בכל שנה".
   */
  frequency: 'year' | 'month'
  href: string
}

export function dashboardHref(officeId: number, indexId: number): string {
  return `/government/dashboard?office=${officeId}&index=${indexId}`
}

/**
 * @param maxBars Longest bar series drawn as bars; longer ones become lines. The small
 *   homepage chart keeps the default; the dashboard's large chart allows more.
 */
export function buildHomeSeries(slide: HotOfficeIndexSlide, maxBars = 60): HomeSeries {
  const { office, index } = slide
  const display = indexDisplay(index)
  const labels = index.points.map((p) => p.label)
  const monthly = isSubYearly(labels)
  const values = index.points.map((p) => p.value / display.divisor)
  const n = labels.length
  const points: TimeSeriesPoint[] = labels.map((label, i) => {
    let axisLabel: string | null = yearOf(label)
    if (monthly) {
      const isYearStart = i === 0 || yearOf(labels[i - 1]!) !== yearOf(label)
      axisLabel = isYearStart || i === n - 1 ? yearOf(label) : null
    }
    return {
      axisLabel,
      value: values[i]!,
      period: monthly ? periodLabel(label) : label,
      sourceUrl: index.points[i]!.sourceUrl ?? null,
    }
  })
  // Bars cannot be drawn for 1000+ points; very long series read better as lines.
  const kind: 'bar' | 'line' =
    index.chartType === 'bar' && n <= maxBars ? 'bar' : 'line'
  return {
    key: index.id,
    officeId: office.id,
    indexId: index.id,
    office: office.name,
    name: index.name,
    title: index.info?.trim() || index.name,
    kind,
    source: index.source,
    display,
    values,
    labels,
    dates: index.points.map((p) => p.recordedAt),
    points,
    monthly,
    frequency: index.frequency ?? (monthly ? 'month' : 'year'),
    href: dashboardHref(office.id, index.id),
  }
}

/** "נתון שנתי" / "נתון חודשי": the mark next to an index title. */
export function frequencyLabel(series: Pick<HomeSeries, 'frequency'>): string {
  return series.frequency === 'month' ? 'נתון חודשי' : 'נתון שנתי'
}

export function formatValue(series: HomeSeries, value: number | null | undefined): string {
  return formatNumber(value, series.display.decimals)
}

export function pointPeriod(series: HomeSeries, i: number): string {
  const raw = series.labels[i] ?? ''
  return series.monthly ? periodLabel(raw) : raw
}

export function changeAt(series: HomeSeries, i: number, floor = 0): number | null {
  if (i <= floor) return null
  return percentChange(series.values[i - 1], series.values[i])
}

/** Fast-fact sentence for the latest point. */
export function latestFact(series: HomeSeries): string | null {
  const n = series.values.length
  if (n === 0 || series.display.fact === null) return null
  const value = formatValue(series, series.values[n - 1])
  const period = pointPeriod(series, n - 1)
  if (series.display.fact) {
    return series.display.fact.replace('{value}', value).replace('{period}', period)
  }
  const unit = series.display.unit ? ` ${series.display.unit}` : ''
  return `${series.name} (${period}): ${value}${unit}.`
}

const SPARK_YEARS = 5

/** Sparkline path in a 100×30 box: the last 5 calendar years up to the latest point. */
export function sparkPath({ values, labels }: HomeSeries): string {
  const lastYear = Number(yearOf(labels[labels.length - 1] ?? ''))
  const v = values.filter((_, i) => Number(yearOf(labels[i]!)) > lastYear - SPARK_YEARS)
  if (v.length < 2) return ''
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const span = hi - lo || 1
  return v
    .map((y, i) => {
      const x = 2 + (96 * i) / (v.length - 1)
      const yy = 26 - (22 * (y - lo)) / span
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${yy.toFixed(1)}`
    })
    .join(' ')
}
