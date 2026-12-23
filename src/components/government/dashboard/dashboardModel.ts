import type {
  OfficeDashboardIndex,
  OfficeDashboardOffice,
} from '../../../lib/fetchOfficeDashboard'
import { UNIT_BY_INDEX } from '../../../hooks/useOfficeIndicators'
import { buildHomeSeries, type HomeSeries } from '../../home/homeIndexes'

/** Longest series the dashboard still draws as bars (see buildHomeSeries). */
const DASHBOARD_MAX_BARS = 400

export type IndexGroup = 'kpi' | 'policy'

export type DashboardIndex = {
  index: OfficeDashboardIndex
  /** Display series (values already divided, unit, labels, axis points). */
  series: HomeSeries
  group: IndexGroup
}

export type DashboardOffice = {
  office: OfficeDashboardOffice
  /** KPIs first, then policy indexes; only indexes that have data. */
  indexes: DashboardIndex[]
  /** Offices with a full index set (more than a budget line) get a tab of their own. */
  featured: boolean
}

export type EraMode = 'minister' | 'pm'

function toDashboardIndex(office: OfficeDashboardOffice, index: OfficeDashboardIndex, group: IndexGroup): DashboardIndex {
  // Like the old dashboard, a bar index stays bars at any length it has today (up to ~210
  // monthly points); only far longer series fall back to a line.
  const series = buildHomeSeries({ office, index }, DASHBOARD_MAX_BARS)
  const unit = UNIT_BY_INDEX[index.id]
  if (unit) series.display = { ...series.display, ...unit }
  return { index, series, group }
}

/** Offices with at least one charted index, in the fetch order (National Security first). */
export function buildDashboardOffices(offices: OfficeDashboardOffice[]): DashboardOffice[] {
  const out: DashboardOffice[] = []
  for (const office of offices) {
    const indexes = [
      ...office.kpis.map((index) => ({ index, group: 'kpi' as const })),
      ...office.policies.map((index) => ({ index, group: 'policy' as const })),
    ]
      .filter(({ index }) => index.points.length > 0)
      .map(({ index, group }) => toDashboardIndex(office, index, group))
    if (indexes.length === 0) continue
    out.push({ office, indexes, featured: indexes.length > 1 })
  }
  return out
}

/** `המשרד לביטחון לאומי` → `ביטחון לאומי`, `משרד האוצר` → `האוצר`; for tabs and chips. */
export function shortOfficeName(name: string): string {
  return name
    .replace(/^המשרד\s+ל/, '')
    .replace(/^משרד\s+/, '')
    .replace(/^השרה?\s+/, '')
    .trim()
}

/** The office's full name, always starting with "משרד" / "המשרד" (e.g. "משרד האוצר"). */
export function fullOfficeName(name: string): string {
  const trimmed = name.trim()
  return /^ה?משרד\s/.test(trimmed) ? trimmed : `משרד ${shortOfficeName(trimmed)}`
}

export function dashboardQuery(officeId: number, indexId: number | null): string {
  const params = new URLSearchParams()
  params.set('office', String(officeId))
  if (indexId != null) params.set('index', String(indexId))
  return params.toString()
}
