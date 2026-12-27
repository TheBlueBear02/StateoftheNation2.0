import {
  fetchOfficeDashboard,
  type OfficeDashboardIndex,
  type OfficeDashboardMinisterEra,
  type OfficeDashboardOffice,
} from '../fetchOfficeDashboard'
import { officeBudgetMatchKeys } from '../governmentOfficeBudget'
import { hasIndexPage } from '../indexPageMeta'
import { formatValue, pointPeriod } from '../../components/home/homeIndexes'
import { siteSeries } from '../../components/share/siteSeries'
import { db, throwIfError, unwrapRelation } from './db'

type OfficeRow = { id: number; name: string | null; knesset_category_name: string | null }

export type IndexPageEntry = { id: number; name: string; office: OfficeRow }

/** Every index with a page: shown, in a shown office, not a budget line, and with data. */
export async function listIndexPages(): Promise<IndexPageEntry[]> {
  const { data, error } = await db()
    .from('indexes')
    .select('id, name, office:offices!inner(id, name, knesset_category_name), index_data!inner(label)')
    .eq('is_shown', true)
    .eq('office.is_shown', true)
    .limit(1, { referencedTable: 'index_data' })
    .order('is_kpi', { ascending: false })
    .order('id')
  throwIfError(error)
  const out: IndexPageEntry[] = []
  for (const row of data ?? []) {
    const office = unwrapRelation<OfficeRow>(row.office as OfficeRow | OfficeRow[] | null)
    if (office && hasIndexPage(row.name)) out.push({ id: row.id, name: row.name, office })
  }
  return out
}

/**
 * Names of an office page's indexes. A ministry has a row per government and the indexes hang on
 * one of them, so the office is matched by id and then by name, as its budget is.
 */
export async function officeIndexNames(officeId: number, officeName: string): Promise<string[]> {
  const entries = await listIndexPages()
  const own = entries.filter((e) => e.office.id === officeId)
  if (own.length > 0) return own.map((e) => e.name)
  const keys = new Set(officeBudgetMatchKeys(officeName))
  return entries
    .filter(({ office }) =>
      [office.name, office.knesset_category_name].some((n) => n && officeBudgetMatchKeys(n).some((k) => keys.has(k))),
    )
    .map((e) => e.name)
}

export type RelatedIndex = { id: number; name: string; value: string; unit: string; period: string }

export type IndexPageData = {
  /** The index's office, with this index as its only one, so the page's payload stays small. */
  office: OfficeDashboardOffice
  index: OfficeDashboardIndex
  primeMinisterHistory: OfficeDashboardMinisterEra[]
  /** The office's other indexes. */
  related: RelatedIndex[]
}

/** One index with its office's ministers; null when there is no page for it. */
export async function fetchIndexPage(indexId: number): Promise<IndexPageData | null> {
  const { data: row, error } = await db()
    .from('indexes')
    .select('name, office_id')
    .eq('id', indexId)
    .eq('is_shown', true)
    .maybeSingle()
  throwIfError(error)
  if (!row || row.office_id == null || !hasIndexPage(row.name)) return null

  const result = await fetchOfficeDashboard({ officeId: row.office_id })
  if (result.error) throw new Error(result.error)
  const office = result.offices.find((o) => o.id === row.office_id)
  const index = office?.indexes.find((i) => i.id === indexId)
  if (!office || !index || index.points.length === 0) return null

  const related = office.indexes
    .filter((i) => i.id !== indexId && i.points.length > 0 && hasIndexPage(i.name))
    .map((i) => {
      const series = siteSeries(office, i)
      const last = series.values.length - 1
      return {
        id: i.id,
        name: i.name,
        value: formatValue(series, series.values[last]),
        unit: series.display.unit,
        period: pointPeriod(series, last),
      }
    })
  return {
    office: {
      ...office,
      indexes: [index],
      kpis: index.isKpi ? [index] : [],
      policies: index.isKpi ? [] : [index],
    },
    index,
    primeMinisterHistory: result.primeMinisterHistory,
    related,
  }
}
