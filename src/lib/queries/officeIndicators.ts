import { isSubYearly, yearOf } from '../../components/charts/chartMath'
import { buildHomeSeries, type HomeSeries, type IndexDisplay } from '../../components/home/homeIndexes'
import { normalizeFrequency, type IndexDataRow, type IndexRow } from '../dbTypes'
import type { OfficeDashboardIndex, OfficeDashboardOffice } from '../fetchOfficeDashboard'
import { db, throwIfError } from './db'

const MAX_INDICATORS = 4
const PAGE = 1000

/** Units the `indexes` table states only in its description text, keyed by `indexes.id`. */
export const UNIT_BY_INDEX: Record<number, Pick<IndexDisplay, 'unit' | 'decimals'>> = {
  15: { unit: '%', decimals: 1 },
  21: { unit: '%', decimals: 1 },
  32: { unit: '%', decimals: 1 },
  39: { unit: '%', decimals: 1 },
  40: { unit: '%', decimals: 1 },
  46: { unit: '%', decimals: 1 },
  34: { unit: '%', decimals: 1 },
  37: { unit: '%', decimals: 1 },
  38: { unit: '%', decimals: 1 },
  76: { unit: '%', decimals: 1 },
  84: { unit: '%', decimals: 1 },
  87: { unit: '%', decimals: 1 },
  89: { unit: '%', decimals: 1 },
  90: { unit: '%', decimals: 1 },
  91: { unit: '%', decimals: 1 },
  94: { unit: '%', decimals: 1 },
  97: { unit: '%', decimals: 1 },
  98: { unit: '%', decimals: 1 },
  102: { unit: '%', decimals: 1 },
  103: { unit: '%', decimals: 1 },
  44: { unit: '₪', decimals: 0 },
  47: { unit: 'דולר', decimals: 0 },
  79: { unit: 'חודשים', decimals: 1 },
  80: { unit: 'חודשים', decimals: 1 },
  85: { unit: 'שנים', decimals: 1 },
  92: { unit: 'GWh', decimals: 0 },
  93: { unit: 'אלפי טונות', decimals: 0 },
  95: { unit: 'ק"ג', decimals: 2 },
  96: { unit: 'ק"ג', decimals: 2 },
  99: { unit: 'מיליון דולר', decimals: 0 },
  104: { unit: 'מיליון דולר', decimals: 0 },
}

export type OfficeIndicator = { series: HomeSeries; info: string | null }

type Term = { startDate: string | null; endDate: string | null }

/** Points known by the end of the term; empty when none of them fall inside a finished term. */
function pointsForTerm(rows: IndexDataRow[], term: Term): IndexDataRow[] {
  if (!term.endDate) return rows
  const end = term.endDate.slice(0, 10)
  const monthly = isSubYearly(rows.map((row) => row.label))
  const kept = rows.filter((row) =>
    monthly ? row.recorded_at.slice(0, 10) <= end : yearOf(row.label) <= end.slice(0, 4),
  )
  const last = kept[kept.length - 1]
  return last && yearOf(last.label) >= (term.startDate ?? '').slice(0, 4) ? kept : []
}

async function fetchPoints(indexIds: number[]): Promise<IndexDataRow[]> {
  const rows: IndexDataRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from('index_data')
      // `*` so source_url is read once it exists, and nothing breaks before.
      .select('*')
      .in('index_id', indexIds)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    throwIfError(error)
    const chunk = (data ?? []) as IndexDataRow[]
    rows.push(...chunk)
    if (chunk.length < PAGE) return rows
  }
}

export function officeIndicatorsKey(
  kpiOfficeId: number,
  startDate: string | null,
  endDate: string | null,
): string {
  return `office-indicators:${kpiOfficeId}:${startDate ?? ''}:${endDate ?? ''}`
}

/** Up to four main indicators of the KPI office, limited to points known by the end of the term. */
export async function fetchOfficeIndicators(
  kpiOfficeId: number,
  startDate: string | null,
  endDate: string | null,
): Promise<OfficeIndicator[]> {
  const { data, error } = await db()
    .from('indexes')
    // `*` so the frequency column is read once it exists, and nothing breaks before.
    .select('*')
    .eq('office_id', kpiOfficeId)
    .eq('is_kpi', true)
    .eq('is_shown', true)
    .order('alert', { ascending: false })
    .order('id', { ascending: true })
  throwIfError(error)
  const rows = (data ?? []) as IndexRow[]
  if (rows.length === 0) return []

  const points = await fetchPoints(rows.map((row) => row.id))
  const result: OfficeIndicator[] = []
  for (const row of rows) {
    const own = pointsForTerm(points.filter((point) => point.index_id === row.id), { startDate, endDate })
    if (own.length === 0) continue
    const index: OfficeDashboardIndex = {
      id: row.id,
      name: row.name,
      info: row.info,
      icon: row.icon ?? '',
      isKpi: row.is_kpi,
      alert: row.alert,
      higherIsBetter: row.higher_is_better,
      chartType: row.chart_type === 'bar' ? 'bar' : 'line',
      source: row.source,
      frequency: normalizeFrequency(row.frequency),
      points: own.map((p) => ({ label: p.label, value: Number(p.value), recordedAt: p.recorded_at, sourceUrl: p.source_url ?? null })),
      latestValue: null,
      previousValue: null,
      percentChange: null,
      latestLabel: null,
    }
    const series = buildHomeSeries({
      office: { id: row.office_id, name: '' } as OfficeDashboardOffice,
      index,
    })
    const unit = UNIT_BY_INDEX[row.id]
    if (unit) series.display = { ...series.display, ...unit }
    result.push({ series, info: row.info?.trim() || null })
    if (result.length === MAX_INDICATORS) break
  }
  return result
}
