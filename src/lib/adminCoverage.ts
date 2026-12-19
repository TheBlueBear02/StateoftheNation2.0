/**
 * Period coverage + health for the office KPI admin dashboard (/admin/pipelines/office-kpis).
 * Pure functions so they can be unit-tested with `node --test`.
 */
import {
  isCurrentThroughExpected,
  releaseWindow,
  type Frequency,
  type ReleaseSpec,
} from './officeKpiPeriods.ts'

/** What one period of one index looks like on the coverage matrix. */
export type CellState =
  | 'data' // published on the site
  | 'pending' // a staged value waits for review
  | 'gap' // missing inside the series (older than the latest point)
  | 'overdue' // missing and its release window has ended
  | 'expected' // missing, release window is open now
  | 'future' // not expected yet
  | 'none' // before the series starts

/** One status dot per index. */
export type Health = 'ok' | 'pending' | 'overdue' | 'error' | 'unknown'

export type CoverageInput = {
  frequency: Frequency
  release: ReleaseSpec
  /** recorded_at of every published point (ISO date or timestamp). */
  points: string[]
  /** recorded_at of every pending / approved candidate. */
  pending: string[]
}

/** `YYYY` for yearly series, `YYYY-MM` for monthly ones. */
export function periodKey(iso: string, frequency: Frequency): string {
  return frequency === 'yearly' ? iso.slice(0, 4) : iso.slice(0, 7)
}

/** First day of a period key, as an ISO date. */
export function keyStart(key: string): string {
  return key.length === 4 ? `${key}-01-01` : `${key}-01`
}

/** The period keys shown in one year column. */
export function yearKeys(year: number, frequency: Frequency): string[] {
  if (frequency === 'yearly') return [String(year)]
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
}

function utcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/** Pre-computes the lookups once per index, then answers per period. */
export function coverageOf(input: CoverageInput, today: Date) {
  const have = new Set(input.points.map((p) => periodKey(p, input.frequency)))
  const waiting = new Set(input.pending.map((p) => periodKey(p, input.frequency)))
  const sorted = [...have].sort()
  const first = sorted[0] ?? null
  const latest = sorted.at(-1) ?? null
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())

  return (key: string): CellState => {
    if (have.has(key)) return 'data'
    if (waiting.has(key)) return 'pending'
    if (!first || !latest || key < first) return 'none'
    if (key < latest) return 'gap'
    const { start, end } = releaseWindow(keyStart(key), input.frequency, input.release)
    if (todayUtc > utcDay(end)) return 'overdue'
    if (todayUtc >= utcDay(start)) return 'expected'
    return 'future'
  }
}

export type HealthInput = CoverageInput & {
  /** kpi_check_state.status of the period being hunted, if any. */
  checkStatus: string | null
}

export function healthOf(input: HealthInput, today: Date): Health {
  if (input.points.length === 0) return 'unknown'
  if (input.checkStatus === 'error') return 'error'
  const latest = [...input.points].sort().at(-1)!.slice(0, 10)
  const { upToDate } = isCurrentThroughExpected(latest, input.frequency, input.release, today)
  if (!upToDate) return 'overdue'
  if (input.pending.length > 0) return 'pending'
  return 'ok'
}

/** Count of missing periods whose release window has already ended (after the latest point). */
export function overduePeriods(input: CoverageInput, today: Date): number {
  const state = coverageOf(input, today)
  const latest = [...input.points].sort().at(-1)
  if (!latest) return 0
  let key = periodKey(latest, input.frequency)
  let n = 0
  for (let i = 0; i < 240; i += 1) {
    key = nextKey(key)
    const s = state(key)
    if (s === 'overdue') n += 1
    else if (s !== 'pending') break
  }
  return n
}

export function nextKey(key: string): string {
  if (key.length === 4) return String(Number(key) + 1)
  const y = Number(key.slice(0, 4))
  const m = Number(key.slice(5, 7))
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** The last `count` calendar years, oldest first. */
export function recentYears(today: Date, count: number): number[] {
  const y = today.getFullYear()
  return Array.from({ length: count }, (_, i) => y - count + 1 + i)
}
