import { useEffect, useState } from 'react'
import { buildHomeSeries, type HomeSeries, type IndexDisplay } from '../components/home/homeIndexes'
import { isSubYearly, yearOf } from '../components/charts/chartMath'
import type { OfficeDashboardIndex, OfficeDashboardOffice } from '../lib/fetchOfficeDashboard'
import { supabase, supabaseConfigError, type IndexDataRow, type IndexRow } from '../lib/supabase'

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
  44: { unit: '₪', decimals: 0 },
  47: { unit: 'דולר', decimals: 0 },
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
    const { data, error } = await supabase!
      .from('index_data')
      .select('id, index_id, label, value, recorded_at')
      .in('index_id', indexIds)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const chunk = (data ?? []) as IndexDataRow[]
    rows.push(...chunk)
    if (chunk.length < PAGE) return rows
  }
}

/** Up to four main indicators of the ministry that holds `kpiOfficeId`'s indexes. */
export function useOfficeIndicators(
  kpiOfficeId: number | null,
  startDate: string | null,
  endDate: string | null,
): { indicators: OfficeIndicator[] } {
  const [indicators, setIndicators] = useState<OfficeIndicator[]>([])

  useEffect(() => {
    let cancelled = false
    setIndicators([])
    if (kpiOfficeId == null || supabaseConfigError || !supabase) return

    async function load() {
      const { data, error } = await supabase!
        .from('indexes')
        .select('id, office_id, name, info, icon, is_kpi, alert, higher_is_better, chart_type, source, is_shown')
        .eq('office_id', kpiOfficeId!)
        .eq('is_kpi', true)
        .eq('is_shown', true)
        .order('alert', { ascending: false })
        .order('id', { ascending: true })
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as IndexRow[]
      if (rows.length === 0) return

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
          points: own.map((p) => ({ label: p.label, value: Number(p.value), recordedAt: p.recorded_at })),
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
      if (!cancelled) setIndicators(result)
    }

    // Indicators are an extra: if they fail to load, the section stays hidden.
    load().catch((error: unknown) => console.error('Office indicators failed to load', error))
    return () => {
      cancelled = true
    }
  }, [kpiOfficeId, startDate, endDate])

  return { indicators }
}
