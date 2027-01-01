import { periodLabel, yearOf } from '../components/charts/chartMath'
import { indexDisplay } from '../components/home/homeIndexes'
import {
  officeBudgetMatchKeys,
  pickBudgetIndexRow,
  type OfficeBudgetSnapshot,
} from './governmentOfficeBudget'
import type { IndexChartType, IndexDataRow, IndexRow } from './dbTypes'
import { supabase, supabaseConfigError } from './supabase'

const INDEX_DATA_PAGE = 1000

async function fetchIndexData(indexIds: number[]): Promise<{ rows: IndexDataRow[]; error: string | null }> {
  if (!supabase || indexIds.length === 0) return { rows: [], error: null }
  const rows: IndexDataRow[] = []
  let from = 0
  for (;;) {
    const to = from + INDEX_DATA_PAGE - 1
    const { data, error } = await supabase
      .from('index_data')
      // `*` so source_url is read once it exists, and nothing breaks before.
      .select('*')
      .in('index_id', indexIds)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
    if (error) return { rows: [], error: error.message }
    const chunk = (data ?? []) as IndexDataRow[]
    rows.push(...chunk)
    if (chunk.length < INDEX_DATA_PAGE) break
    from += INDEX_DATA_PAGE
  }
  return { rows, error: null }
}

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const n = Number(value.replace(/,/g, ''))
    if (Number.isFinite(n)) return n
  }
  return 0
}

function periodForLabel(label: string): string {
  const y = yearOf(label)
  return y && y !== label ? y : periodLabel(label)
}

function rememberName(
  map: Map<string, OfficeBudgetSnapshot>,
  name: string | null | undefined,
  snap: OfficeBudgetSnapshot,
) {
  for (const key of officeBudgetMatchKeys(name ?? '')) {
    if (!map.has(key)) map.set(key, snap)
  }
}

/**
 * Latest תקציב index per KPI office. Government terms use separate office rows,
 * so callers should resolve by id and then by name / alias.
 */
export async function fetchOfficeBudgetSnapshots(): Promise<{
  byOfficeId: Map<number, OfficeBudgetSnapshot>
  byOfficeName: Map<string, OfficeBudgetSnapshot>
  error: string | null
}> {
  const empty = {
    byOfficeId: new Map<number, OfficeBudgetSnapshot>(),
    byOfficeName: new Map<string, OfficeBudgetSnapshot>(),
    error: null as string | null,
  }

  if (supabaseConfigError || !supabase) {
    return { ...empty, error: supabaseConfigError ?? 'Supabase client is not configured' }
  }

  const { data: indexRows, error: indexError } = await supabase
    .from('indexes')
    .select('id, office_id, name, info, icon, is_kpi, alert, higher_is_better, chart_type, source, is_shown')
    .eq('name', 'תקציב')
    .eq('is_shown', true)

  if (indexError) {
    return { ...empty, error: indexError.message }
  }

  const byOffice = new Map<number, IndexRow[]>()
  for (const row of (indexRows ?? []) as IndexRow[]) {
    const list = byOffice.get(row.office_id) ?? []
    list.push(row)
    byOffice.set(row.office_id, list)
  }

  const chosen: IndexRow[] = []
  for (const list of byOffice.values()) {
    const pick = pickBudgetIndexRow(list)
    if (pick) chosen.push(pick)
  }

  if (chosen.length === 0) return empty

  const { rows: dataRows, error: dataError } = await fetchIndexData(chosen.map((r) => r.id))
  if (dataError) return { ...empty, error: dataError }

  const dataByIndex = new Map<number, IndexDataRow[]>()
  for (const point of dataRows) {
    const list = dataByIndex.get(point.index_id) ?? []
    list.push(point)
    dataByIndex.set(point.index_id, list)
  }

  const kpiOfficeIds = [...new Set(chosen.map((row) => row.office_id))]
  const { data: officeRows } = await supabase
    .from('offices')
    .select('id, name, knesset_category_name')
    .in('id', kpiOfficeIds)

  const namesById = new Map<number, string[]>()
  for (const row of officeRows ?? []) {
    const id = (row as { id: number }).id
    const names = [
      (row as { name?: string | null }).name,
      (row as { knesset_category_name?: string | null }).knesset_category_name,
    ]
      .map((value) => value?.trim() ?? '')
      .filter(Boolean)
    namesById.set(id, names)
  }

  const byOfficeId = new Map<number, OfficeBudgetSnapshot>()
  const byOfficeName = new Map<string, OfficeBudgetSnapshot>()

  for (const row of chosen) {
    const points = (dataByIndex.get(row.id) ?? []).slice().sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))
    const latest = points.length > 0 ? points[points.length - 1]! : null
    if (!latest) continue

    const chartType: IndexChartType =
      row.chart_type === 'bar' || row.chart_type === 'pie' || row.chart_type === 'line'
        ? row.chart_type
        : 'line'

    const display = indexDisplay({
      id: row.id,
      name: row.name,
      info: row.info,
      icon: row.icon ?? '',
      isKpi: Boolean(row.is_kpi),
      alert: Boolean(row.alert),
      higherIsBetter: row.higher_is_better ?? true,
      chartType,
      source: row.source,
      points: points.map((p) => ({
        label: p.label,
        value: toNumber(p.value),
        recordedAt: p.recorded_at,
      })),
      latestValue: toNumber(latest.value),
      previousValue: null,
      percentChange: null,
      latestLabel: latest.label,
    })

    const snap: OfficeBudgetSnapshot = {
      officeId: row.office_id,
      indexId: row.id,
      latestValue: toNumber(latest.value),
      latestLabel: latest.label,
      period: periodForLabel(latest.label),
      display,
      href: `/government/dashboard?office=${row.office_id}&index=${row.id}`,
      source: row.source,
      years: points.map((p) => ({
        year: Number(yearOf(p.label)) || Number(p.recorded_at.slice(0, 4)),
        value: toNumber(p.value),
        label: p.label,
        sourceUrl: p.source_url ?? null,
      })),
    }
    byOfficeId.set(row.office_id, snap)
    for (const officeName of namesById.get(row.office_id) ?? []) {
      rememberName(byOfficeName, officeName, snap)
    }
  }

  return { byOfficeId, byOfficeName, error: null }
}
