/**
 * Who headed one ministry over the years, for the strip under the budget chart.
 * One person at a time: extra ministers in the same ministry are left out, and a
 * stand-in counts only while there is no minister.
 */
import { classifyGovernmentRole, normalizeGovernmentDutyDesc } from './governmentStructure.ts'

export type MinisterStint = {
  personId: number
  dutyDesc: string | null
  officeName: string
  positionTypeId: number | null
  isActing: boolean
  startDate: string | null
  /** null = still in the role. */
  endDate: string | null
}

export type MinisterSpan = {
  personId: number
  startDate: string
  endDate: string | null
}

const PRIME_MINISTER_OFFICE = 'משרד ראש הממשלה'
/** Ministers beside the head of the ministry, plus the water title held alongside energy. */
const EXTRA_MINISTER = /^(שר|שרה) (נוסף|נוספת|במשרד|בלי תיק)|משאבי המים/u
/** Rows a few days apart are one tenure when nobody served in between. */
const MAX_GAP_DAYS = 31
const DAY = 86_400_000
const OPEN_END = '9999-12-31'

/** 0 = head of the ministry, 1 = stand-in, null = not the head. */
export function ministryHeadRank(stint: MinisterStint): 0 | 1 | null {
  const duty = normalizeGovernmentDutyDesc(stint.dutyDesc)
  const kind = classifyGovernmentRole(stint.dutyDesc, stint.officeName, stint.positionTypeId)
  if (stint.officeName === PRIME_MINISTER_OFFICE) return kind === 'primeMinister' ? 0 : null
  if (kind === 'deputyMinister' || /^סג/u.test(duty) || EXTRA_MINISTER.test(duty)) return null
  // A placeholder title such as "." must not outrank a named minister.
  const named = !duty || /\p{L}/u.test(duty)
  return stint.isActing || duty.startsWith('ממלא') || !named ? 1 : 0
}

export function buildMinisterTimeline(stints: readonly MinisterStint[]): MinisterSpan[] {
  const heads = stints.flatMap((stint) => {
    const rank = ministryHeadRank(stint)
    const start = stint.startDate?.slice(0, 10)
    const end = stint.endDate?.slice(0, 10) ?? OPEN_END
    return rank == null || !start || end <= start ? [] : [{ personId: stint.personId, rank, start, end }]
  })
  const edges = [...new Set(heads.flatMap((head) => [head.start, head.end]))].sort()

  const spans: { personId: number; start: string; end: string }[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    const start = edges[i]!
    const end = edges[i + 1]!
    const [head] = heads
      .filter((item) => item.start <= start && item.end >= end)
      .sort((a, b) => a.rank - b.rank || b.start.localeCompare(a.start))
    if (!head) continue
    const last = spans[spans.length - 1]
    const gapDays = last ? (Date.parse(start) - Date.parse(last.end)) / DAY : Infinity
    if (last && last.personId === head.personId && gapDays <= MAX_GAP_DAYS) last.end = end
    else spans.push({ personId: head.personId, start, end })
  }
  return spans.map((span) => ({
    personId: span.personId,
    startDate: span.start,
    endDate: span.end === OPEN_END ? null : span.end,
  }))
}

/** Share of the plot width (0 to 1) for a date, over equal columns of one year each. */
export function yearShare(years: readonly number[], isoDate: string): number {
  const year = Number(isoDate.slice(0, 4))
  const column = years.findIndex((item) => item >= year)
  if (column < 0) return 1
  // A year with no column of its own collapses to the edge of the next one.
  if (years[column] !== year) return column / years.length
  const start = Date.UTC(year, 0, 1)
  const passed = (Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`) - start) / (Date.UTC(year + 1, 0, 1) - start)
  return (column + passed) / years.length
}

/** Spans that touch a calendar year. */
export function spansInYear<T extends MinisterSpan>(spans: readonly T[], year: number): T[] {
  return spans.filter(
    (span) => span.startDate < `${year + 1}-01-01` && (span.endDate ?? OPEN_END) > `${year}-01-01`,
  )
}

/**
 * Tenures before the shown minister's own, newest first. A government with no known
 * head of the ministry starts from the day it was formed.
 */
export function previousMinisters<T extends MinisterSpan>(
  spans: readonly T[],
  shown: { personId: number | null; termStart: string; termEnd: string | null },
  limit = 10,
): T[] {
  const own = spans.findLast(
    (span) =>
      span.personId === shown.personId &&
      span.startDate <= (shown.termEnd ?? OPEN_END) &&
      (span.endDate ?? OPEN_END) > shown.termStart,
  )
  const before = own?.startDate ?? shown.termStart
  return spans
    .filter((span) => span.startDate < before)
    .slice(-limit)
    .reverse()
}
