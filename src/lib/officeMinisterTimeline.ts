/**
 * Who headed one ministry over the years, for the strip under the budget chart.
 * One person at a time: extra ministers in the same ministry are left out, and a
 * stand-in counts only while there is no minister and for at least two months.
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
/** Runs of one person less than 3 months apart are one tenure (a short break or a hidden stand-in). */
const MAX_GAP_DAYS = 92
/** A stand-in's run shorter than this is left out (the time stays a gap). */
const MIN_STAND_IN_DAYS = 60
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

  /** standIn = every day of the run was covered only as a stand-in. */
  const spans: { personId: number; start: string; end: string; standIn: boolean }[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    const start = edges[i]!
    const end = edges[i + 1]!
    const [head] = heads
      .filter((item) => item.start <= start && item.end >= end)
      .sort((a, b) => a.rank - b.rank || b.start.localeCompare(a.start))
    if (!head) continue
    const last = spans[spans.length - 1]
    const gapDays = last ? (Date.parse(start) - Date.parse(last.end)) / DAY : Infinity
    if (last && last.personId === head.personId && gapDays <= MAX_GAP_DAYS) {
      last.end = end
      last.standIn &&= head.rank === 1
    } else spans.push({ personId: head.personId, start, end, standIn: head.rank === 1 })
  }
  const shortStandIn = (span: (typeof spans)[number]) =>
    span.standIn &&
    span.end !== OPEN_END &&
    (Date.parse(span.end) - Date.parse(span.start)) / DAY < MIN_STAND_IN_DAYS
  // Merge again once short stand-ins are gone: the minister either side of one is one run.
  const kept: typeof spans = []
  for (const span of spans.filter((item) => !shortStandIn(item))) {
    const last = kept[kept.length - 1]
    const gapDays = last ? (Date.parse(span.start) - Date.parse(last.end)) / DAY : Infinity
    if (last && last.personId === span.personId && gapDays <= MAX_GAP_DAYS) last.end = span.end
    else kept.push({ ...span })
  }
  return kept.map((span) => ({
    personId: span.personId,
    startDate: span.start,
    endDate: span.end === OPEN_END ? null : span.end,
  }))
}

/** Words of a ministry name without "משרד ה…" / "המשרד ל…" and punctuation. */
export function ministryNameWords(name: string): string[] {
  const core = name
    .replace(/[,.()"־-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^ה?משרד\s+/u, '')
    .replace(/^ל?ה?/u, '')
  return core ? core.split(' ') : []
}

/**
 * An older or newer name of the same ministry: one name's words start the other's
 * (משרד התחבורה ↔ משרד התחבורה והבטיחות בדרכים, משרד החינוך ↔ משרד החינוך והתרבות).
 * Callers keep the security ministries out: משרד הביטחון would swallow ביטחון הפנים.
 */
export function sameMinistryLineage(a: string, b: string): boolean {
  // The PM's and the alternate PM's offices are separate.
  if (a.includes('ראש הממשלה') || b.includes('ראש הממשלה')) return a.trim() === b.trim()
  const left = ministryNameWords(a)
  const right = ministryNameWords(b)
  if (left.length === 0 || right.length === 0) return false
  const [short, long] = left.length <= right.length ? [left, right] : [right, left]
  if (!short.every((word, i) => long[i] === word)) return false
  return short.length === long.length || !DIFFERENT_MINISTRIES.some((words) => startsWith(long, words) && !startsWith(short, words))
}

/** Longer names that share their first word with an unrelated ministry. */
const DIFFERENT_MINISTRIES: readonly (readonly string[])[] = [
  ['פיתוח', 'הנגב'], // משרד הפיתוח (1950s–70s) is not the Negev and Galilee ministry
  ['פיתוח', 'הפריפריה'],
  ['כלכלה', 'והתכנון'], // economic planning, not the economy ministry
  ['כלכלה', 'ותיאום'],
]

function startsWith(words: readonly string[], prefix: readonly string[]): boolean {
  return prefix.every((word, i) => words[i] === word)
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
