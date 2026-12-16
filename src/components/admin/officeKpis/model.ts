import {
  coverageOf,
  healthOf,
  overduePeriods,
  yearKeys,
  type CellState,
  type Health,
} from '../../../lib/adminCoverage'
import type { OfficeKpiCoverageIndex, OfficeKpiCoverageOffice } from '../../../lib/officeKpiPipeline'

export type MatrixRow = {
  index: OfficeKpiCoverageIndex
  officeId: number
  officeName: string
  health: Health
  /** One entry per year column: the period states inside it (1 for yearly, 12 for monthly). */
  years: { year: number; cells: { key: string; state: CellState }[] }[]
  overdue: number
  pending: number
  latest: { d: string; v: number; l: string } | null
}

export function buildRows(
  offices: OfficeKpiCoverageOffice[],
  years: number[],
  today: Date,
): MatrixRow[] {
  const rows: MatrixRow[] = []
  for (const office of offices) {
    for (const index of office.indexes) {
      const reg = index.registry
      const frequency = reg?.frequency ?? 'yearly'
      const input = {
        frequency,
        release: reg?.release ?? {},
        points: index.points.map((p) => p.d),
        pending: index.candidates.map((c) => c.recordedAt),
      }
      const state = coverageOf(input, today)
      const health: Health = reg
        ? healthOf({ ...input, checkStatus: index.check?.status ?? null }, today)
        : 'unknown'
      rows.push({
        index,
        officeId: office.officeId,
        officeName: office.officeName,
        health,
        years: years.map((year) => ({
          year,
          cells: yearKeys(year, frequency).map((key) => ({ key, state: state(key) })),
        })),
        overdue: reg ? overduePeriods(input, today) : 0,
        pending: index.candidates.length,
        latest: index.points.at(-1) ?? null,
      })
    }
  }
  return rows
}

export const HEALTH_HE: Record<Health, string> = {
  ok: 'מעודכן',
  pending: 'ממתין לאישור',
  overdue: 'באיחור',
  error: 'הבדיקה נכשלה',
  unknown: 'אין מידע',
}

export const CELL_HE: Record<CellState, string> = {
  data: 'באתר',
  pending: 'ממתין לאישור',
  gap: 'חסר',
  overdue: 'באיחור',
  expected: 'צפוי עכשיו',
  future: 'עוד לא צפוי',
  none: 'לפני תחילת הסדרה',
}

export type MatrixFilter = 'all' | 'attention' | 'pending' | 'overdue' | 'error'

export function matchesFilter(row: MatrixRow, filter: MatrixFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'attention':
      return row.health !== 'ok'
    case 'pending':
      return row.pending > 0
    case 'overdue':
      return row.health === 'overdue'
    case 'error':
      return row.health === 'error'
  }
}
