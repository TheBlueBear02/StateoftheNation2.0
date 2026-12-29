/**
 * "Minister eras comparison" drafts (post category: index posts): the index's average during the
 * term of each of the latest ministers, and the change over the current term. Same rules as the
 * latest update drafts: plain sentences, numbers only from the data, `מקור:` and the site link.
 */

import { buildEraEndsCardModel, buildErasCardModel, eraEnds, eraSummaries, type EraSummary } from '../components/share/shareErasModel.ts'
import { sourceName, type ShareCardModel } from '../components/share/shareCardModel.ts'
import type { HomeSeries } from '../components/home/homeIndexes'
import { OFFICE_INDEX_ERA_ENDS, OFFICE_INDEX_ERAS } from '../content/socialPostTypes.ts'
import type { OfficeDashboardMinisterEra } from './fetchOfficeDashboard'
import { checkRedFlags, platformLength, PLATFORM_LIMITS, type RedFlagResult } from './socialRedFlags.ts'
import {
  compareTo,
  indexSubject,
  period,
  POST_LINK,
  SITE_ORIGIN,
  standsOn,
  valueText,
  type IndexComparison,
} from './socialDrafts.ts'

export type OfficeIndexErasFacts = {
  indexId: number
  officeId: number
  office: string
  name: string
  title: string
  subject: string
  eras: Array<Pick<EraSummary, 'name' | 'years' | 'startYear' | 'endYear' | 'serving' | 'average' | 'averageText' | 'count'>>
  /** The latest minister's term: from the point before it began to its last point. */
  term: (IndexComparison & { toPeriod: string; toValue: number; toValueText: string; before: 'שנה' | 'חודש' }) | null
  source: string | null
  sourceUrl: string | null
  link: string
  indexUrl: string
}

export function officeIndexErasFacts(series: HomeSeries, summaries: EraSummary[]): OfficeIndexErasFacts {
  const title = series.title.trim() || series.name
  const current = summaries[summaries.length - 1]
  let term: OfficeIndexErasFacts['term'] = null
  if (current) {
    const from = current.firstIndex > 0 ? current.firstIndex - 1 : -1
    const cmp = from >= 0 ? compareTo(series, current.lastIndex, from) : null
    if (cmp) {
      term = {
        ...cmp,
        toPeriod: period(series, current.lastIndex),
        toValue: series.values[current.lastIndex]!,
        toValueText: valueText(series, series.values[current.lastIndex]!),
        before: series.monthly ? 'חודש' : 'שנה',
      }
    }
  }
  return {
    indexId: series.indexId,
    officeId: series.officeId,
    office: series.office,
    name: series.name,
    title,
    subject: indexSubject(title),
    eras: summaries.map(({ name, years, startYear, endYear, serving, average, averageText, count }) => ({
      name,
      years,
      startYear,
      endYear,
      serving,
      average,
      averageText,
      count,
    })),
    term,
    source: sourceName(series.source),
    sourceUrl: series.source,
    link: POST_LINK,
    indexUrl: `${SITE_ORIGIN}${series.href}`,
  }
}

/**
 * "מספר מקרי הרצח בחברה הערבית עמד בממוצע על 242 בתקופת איתמר בן גביר, לעומת 122 בתקופת עמר בר לב,
 * 114 בתקופת אמיר אוחנה ו71.2 בתקופת גלעד ארדן."
 * Then the change over the current term, the source and the link. Fewer ministers when too long.
 */
export function officeIndexErasBody(facts: OfficeIndexErasFacts): string {
  const footer = [facts.source ? `מקור: ${facts.source}` : null, `לעוד מידע ומדדים נוספים: ${facts.link}`]
    .filter(Boolean)
    .join('\n')
  const eras = [...facts.eras].reverse()
  const current = eras[0]
  if (!current) return footer
  // One sentence; the years are on the card under each minister.
  const opening = (count: number) => {
    const first = `${facts.subject} ${standsOn(facts.subject)} בממוצע על ${current.averageText} בתקופת ${current.name}`
    const others = eras.slice(1, count).map((e) => `${e.averageText} בתקופת ${e.name}`)
    if (others.length === 0) return `${first}.`
    const list = others.length === 1 ? others[0]! : `${others.slice(0, -1).join(', ')} ו${others[others.length - 1]}`
    return `${first}, לעומת ${list}.`
  }
  const t = facts.term
  const termLine = t ? `ב${t.toPeriod} ${standsOn('הנתון')} הנתון על ${t.toValueText}, ${t.text}, ה${t.before} שלפני כניסתו לתפקיד.` : null
  // The comparison is the point: keep at least two earlier ministers before the term sentence.
  const tries: string[] = []
  for (const count of [4, 3]) tries.push([opening(count), termLine, footer].filter(Boolean).join('\n\n'))
  for (const count of [4, 3]) tries.push([opening(count), footer].join('\n\n'))
  for (const count of [2, 1]) tries.push([opening(count), termLine, footer].filter(Boolean).join('\n\n'))
  for (const count of [2, 1]) tries.push([opening(count), footer].join('\n\n'))
  return tries.find((x) => platformLength(x, 'x') <= PLATFORM_LIMITS.x) ?? tries[tries.length - 1]!
}

export type ErasDraftInsert = {
  post_type: string
  platform: 'x'
  status: 'draft'
  title: string
  body: string
  facts: OfficeIndexErasFacts
  visual: { template: 'eras'; index: number; format: 'x'; card: ShareCardModel }
  red_flags: RedFlagResult
  source_update_id: null
  scheduled_at: string
  created_by: 'manual'
  dedupe_key: string
}

/** A minister eras draft, made by hand from the admin; on today in the calendar. */
export function officeIndexErasDraft(
  series: HomeSeries,
  { eras, now }: { eras: OfficeDashboardMinisterEra[]; now: number },
): ErasDraftInsert | null {
  const summaries = eraSummaries(series, eras, { now })
  if (summaries.length < 2) return null
  const facts = officeIndexErasFacts(series, summaries)
  const body = officeIndexErasBody(facts)
  return {
    post_type: OFFICE_INDEX_ERAS.key,
    platform: 'x',
    status: 'draft',
    title: `${facts.name}, לפי שרים`,
    body,
    facts,
    visual: { template: 'eras', index: facts.indexId, format: 'x', card: buildErasCardModel(series, eras, summaries, { now }) },
    red_flags: checkRedFlags(body, { platform: 'x', facts }),
    source_update_id: null,
    scheduled_at: new Date(now).toISOString(),
    created_by: 'manual',
    dedupe_key: `${OFFICE_INDEX_ERAS.key}:${facts.indexId}:x:manual:${now}`,
  }
}

// ---------------------------------------------------------------------------------------------
// End-of-term comparison: the value each minister left (debt and other stock figures), not the
// average over the term. Same terms as above: a year counts for whoever served most of it.

export type OfficeIndexEraEndsFacts = {
  indexId: number
  officeId: number
  office: string
  name: string
  title: string
  subject: string
  /** Oldest first. For the serving minister, the latest value (`serving`). */
  ends: Array<{
    name: string
    serving: boolean
    period: string
    value: number
    valueText: string
  }>
  source: string | null
  sourceUrl: string | null
  link: string
  indexUrl: string
}

export function officeIndexEraEndsFacts(series: HomeSeries, summaries: EraSummary[]): OfficeIndexEraEndsFacts {
  const title = series.title.trim() || series.name
  const last = series.values.length - 1
  return {
    indexId: series.indexId,
    officeId: series.officeId,
    office: series.office,
    name: series.name,
    title,
    subject: indexSubject(title),
    ends: eraEnds(summaries).map((e) => ({
      name: e.name,
      // Only "serving" while the latest point is in the term; otherwise it is the end of a term.
      serving: e.serving && e.lastIndex === last,
      period: period(series, e.lastIndex),
      value: series.values[e.lastIndex]!,
      valueText: valueText(series, series.values[e.lastIndex]!),
    })),
    source: sourceName(series.source),
    sourceUrl: series.source,
    link: POST_LINK,
    indexUrl: `${SITE_ORIGIN}${series.href}`,
  }
}

/**
 * "החוב הממשלתי ב2025 עמד על 1.3 טריליון ₪ בתקופת בצלאל סמוטריץ', לעומת 1.1 טריליון ₪ בסוף
 * תקופת אביגדור ליברמן (2022) ו1 טריליון ₪ בסוף תקופת ישראל כ"ץ (2020)."
 * Then the source and the link. Fewer ministers when too long.
 */
export function officeIndexEraEndsBody(facts: OfficeIndexEraEndsFacts): string {
  const footer = [facts.source ? `מקור: ${facts.source}` : null, `לעוד מידע ומדדים נוספים: ${facts.link}`]
    .filter(Boolean)
    .join('\n')
  const ends = [...facts.ends].reverse()
  const current = ends[0]
  if (!current) return footer
  const verb = standsOn(facts.subject)
  const first = current.serving
    ? `${facts.subject} ב${current.period} ${verb} על ${current.valueText} בתקופת ${current.name}`
    : `${facts.subject} ${verb} על ${current.valueText} בסוף תקופת ${current.name} (${current.period})`
  const opening = (count: number) => {
    const others = ends.slice(1, count).map((e) => `${e.valueText} בסוף תקופת ${e.name} (${e.period})`)
    if (others.length === 0) return `${first}.`
    const list = others.length === 1 ? others[0]! : `${others.slice(0, -1).join(', ')} ו${others[others.length - 1]}`
    return `${first}, לעומת ${list}.`
  }
  const tries = [4, 3, 2].map((count) => [opening(count), footer].join('\n\n'))
  return tries.find((x) => platformLength(x, 'x') <= PLATFORM_LIMITS.x) ?? tries[tries.length - 1]!
}

export type EraEndsDraftInsert = Omit<ErasDraftInsert, 'facts' | 'visual'> & {
  facts: OfficeIndexEraEndsFacts
  visual: { template: 'era_ends'; index: number; format: 'x'; card: ShareCardModel }
}

/** An end-of-term draft, made by hand from the admin; on today in the calendar. */
export function officeIndexEraEndsDraft(
  series: HomeSeries,
  { eras, now }: { eras: OfficeDashboardMinisterEra[]; now: number },
): EraEndsDraftInsert | null {
  const summaries = eraSummaries(series, eras, { now })
  const facts = officeIndexEraEndsFacts(series, summaries)
  if (facts.ends.length < 2) return null
  const body = officeIndexEraEndsBody(facts)
  return {
    post_type: OFFICE_INDEX_ERA_ENDS.key,
    platform: 'x',
    status: 'draft',
    title: `${facts.name}, בסוף כל תקופה`,
    body,
    facts,
    visual: {
      template: 'era_ends',
      index: facts.indexId,
      format: 'x',
      card: buildEraEndsCardModel(series, eras, summaries, { now }),
    },
    red_flags: checkRedFlags(body, { platform: 'x', facts }),
    source_update_id: null,
    scheduled_at: new Date(now).toISOString(),
    created_by: 'manual',
    dedupe_key: `${OFFICE_INDEX_ERA_ENDS.key}:${facts.indexId}:x:manual:${now}`,
  }
}
