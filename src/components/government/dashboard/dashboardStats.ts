/**
 * Pure numbers behind the government dashboard (key figures and averages per minister).
 * Only type imports, so `node --test` can run the tests without a bundler.
 */
import type { OfficeDashboardMinisterEra } from '../../../lib/fetchOfficeDashboard'

export type StatPoint = { index: number; value: number; label: string }

export type SeriesStats = {
  latest: StatPoint | null
  previous: StatPoint | null
  /** Latest vs previous point, in percent; null when it cannot be computed. */
  changePct: number | null
  high: StatPoint | null
  low: StatPoint | null
}

function pct(prev: number, next: number): number | null {
  if (!Number.isFinite(prev) || !Number.isFinite(next) || prev === 0) return null
  return ((next - prev) / Math.abs(prev)) * 100
}

/** Latest point, change from the one before, and the highest / lowest point on record. */
export function seriesStats(values: number[], labels: string[]): SeriesStats {
  const n = values.length
  if (n === 0) return { latest: null, previous: null, changePct: null, high: null, low: null }
  const at = (i: number): StatPoint => ({ index: i, value: values[i]!, label: labels[i] ?? '' })
  let hi = 0
  let lo = 0
  for (let i = 1; i < n; i++) {
    // Ties go to the newer point: "the highest since" reads better than the first time.
    if (values[i]! >= values[hi]!) hi = i
    if (values[i]! <= values[lo]!) lo = i
  }
  const latest = at(n - 1)
  const previous = n > 1 ? at(n - 2) : null
  return {
    latest,
    previous,
    changePct: previous ? pct(previous.value, latest.value) : null,
    high: at(hi),
    low: at(lo),
  }
}

export type EraAverage = {
  personId: number
  fullName: string
  imageUrl: string | null
  factionName: string | null
  factionColor: string | null
  startDate: string
  /** null while the person still serves. */
  endDate: string | null
  average: number
  /** Points that went into the average. */
  count: number
  firstIndex: number
  lastIndex: number
}

const DAY = 86_400_000
const HALF_YEAR_DAYS = 183

function toTime(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso)
  return Number.isNaN(t) ? null : t
}

function yearOfLabel(label: string): number | null {
  const m = /(\d{4})\s*$/.exec(label.trim())
  return m ? Number(m[1]) : null
}

type MergedEra = Omit<EraAverage, 'average' | 'count' | 'firstIndex' | 'lastIndex'> & {
  from: number
  to: number
}

/** Consecutive terms of the same person become one era; an empty or future end = still serving. */
export function mergeEras(eras: OfficeDashboardMinisterEra[], now = Date.now()): MergedEra[] {
  const sorted = [...eras]
    .filter((era) => toTime(era.startDate) != null)
    .sort((a, b) => toTime(a.startDate)! - toTime(b.startDate)!)
  const out: MergedEra[] = []
  for (const era of sorted) {
    const from = toTime(era.startDate)!
    const endTime = toTime(era.endDate)
    const current = endTime == null || endTime >= now
    const to = current ? now : endTime
    const prev = out[out.length - 1]
    if (prev && prev.personId === era.personId) {
      prev.to = Math.max(prev.to, to)
      prev.endDate = current ? null : era.endDate
      continue
    }
    out.push({
      personId: era.personId,
      fullName: era.fullName,
      imageUrl: era.imageUrl,
      factionName: era.factionName,
      factionColor: era.factionColor,
      startDate: era.startDate,
      endDate: current ? null : era.endDate,
      from,
      to,
    })
  }
  return out
}

function overlapDays(from: number, to: number, year: number): number {
  const y0 = Date.UTC(year, 0, 1)
  const y1 = Date.UTC(year + 1, 0, 1)
  return Math.max(0, Math.min(to, y1) - Math.max(from, y0)) / DAY
}

/**
 * Average of the series for each minister (or prime minister), oldest first.
 * Yearly series: a year counts for whoever served at least half of it; a short
 * tenure with no such year falls back to its longest-overlap year.
 * Monthly / daily series: a point counts for whoever served on its date.
 * Eras with no points are left out.
 */
export function eraAverages(
  eras: OfficeDashboardMinisterEra[],
  values: number[],
  labels: string[],
  dates: string[],
  monthly: boolean,
  now = Date.now(),
): EraAverage[] {
  const merged = mergeEras(eras, now)
  const out: EraAverage[] = []
  for (const era of merged) {
    const picked: number[] = []
    if (monthly) {
      for (let i = 0; i < values.length; i++) {
        const t = toTime(dates[i])
        if (t != null && t >= era.from && t <= era.to) picked.push(i)
      }
    } else {
      let best = -1
      let bestDays = 0
      for (let i = 0; i < values.length; i++) {
        const year = yearOfLabel(labels[i] ?? '')
        if (year == null) continue
        const days = overlapDays(era.from, era.to, year)
        if (days >= HALF_YEAR_DAYS) picked.push(i)
        if (days > bestDays) {
          bestDays = days
          best = i
        }
      }
      if (picked.length === 0 && best >= 0) picked.push(best)
    }
    if (picked.length === 0) continue
    const sum = picked.reduce((acc, i) => acc + values[i]!, 0)
    const { from: _from, to: _to, ...rest } = era
    out.push({
      ...rest,
      average: sum / picked.length,
      count: picked.length,
      firstIndex: picked[0]!,
      lastIndex: picked[picked.length - 1]!,
    })
  }
  return out
}

export type TermChange = {
  /** Point the change is measured from: the last one before the term, else its first. */
  from: StatPoint
  to: StatPoint
  pct: number | null
}

/** Change from just before the era began to its last point (the latest one for a serving minister). */
export function termChange(era: EraAverage, values: number[], labels: string[]): TermChange | null {
  const fromIndex = era.firstIndex > 0 ? era.firstIndex - 1 : era.firstIndex
  const toIndex = era.lastIndex
  if (toIndex <= fromIndex) return null
  const from = { index: fromIndex, value: values[fromIndex]!, label: labels[fromIndex] ?? '' }
  const to = { index: toIndex, value: values[toIndex]!, label: labels[toIndex] ?? '' }
  return { from, to, pct: pct(from.value, to.value) }
}

/** good / bad / neutral reading of a change, given whether higher is better. */
export function changeTone(change: number | null, higherIsBetter: boolean): 'good' | 'bad' | 'flat' {
  if (change == null || Math.abs(change) < 1e-9) return 'flat'
  return change > 0 === higherIsBetter ? 'good' : 'bad'
}
