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
  /** State of one period key (`YYYY` or `YYYY-MM`). */
  stateOf: (key: string) => CellState
  /** Year of the first published point, or null when the series is empty. */
  firstYear: number | null
  overdue: number
  pending: number
  latest: { d: string; v: number; l: string } | null
}

export function buildRows(offices: OfficeKpiCoverageOffice[], today: Date): MatrixRow[] {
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
        stateOf: state,
        firstYear: index.points.length ? Number(index.points[0]!.d.slice(0, 4)) : null,
        overdue: reg ? overduePeriods(input, today) : 0,
        pending: index.candidates.length,
        latest: index.points.at(-1) ?? null,
      })
    }
  }
  return rows
}

/** The period cells of one year column (1 for yearly, 12 for monthly). */
export function yearCells(row: MatrixRow, year: number) {
  const frequency = row.index.registry?.frequency ?? 'yearly'
  return yearKeys(year, frequency).map((key) => ({ key, state: row.stateOf(key) }))
}

/** How many years a row can scroll back before its window starts at the first point. */
export function maxShift(row: MatrixRow, years: number[]): number {
  if (row.firstYear == null || years.length === 0) return 0
  return Math.max(0, years[0]! - row.firstYear)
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

export type MatrixFilter = 'all' | 'attention' | 'pending' | 'overdue' | 'error' | 'hidden'

/** Late data matters only for an index the site shows. */
export function isOverdue(row: MatrixRow): boolean {
  return row.index.shown && row.health === 'overdue'
}

/** Anything to handle; a hidden index that is merely late does not count. */
export function needsAttention(row: MatrixRow): boolean {
  return row.health === 'overdue' ? isOverdue(row) : row.health !== 'ok'
}

export function matchesFilter(row: MatrixRow, filter: MatrixFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'attention':
      return needsAttention(row)
    case 'pending':
      return row.pending > 0
    case 'overdue':
      return isOverdue(row)
    case 'error':
      return row.health === 'error'
    case 'hidden':
      return !row.index.shown
  }
}
