import { resolveFactionColor } from './personDisplay'

import {
  classifyGovernmentRole,
  normalizeGovernmentDutyDesc,
} from './governmentStructure'
import { supabase, supabaseConfigError } from './supabase'
import { normalizeFrequency } from './dbTypes'
import type {
  GovernmentAppointmentRow,
  GovernmentMembershipFactionRow,
  IndexChartType,
  IndexFrequency,
  IndexDataRow,
  IndexRow,
  KnessetFaction,
  KnessetPerson,
  OfficeDashboardOfficeRow,
} from './dbTypes'
import { OFFICE_INDEX_ICON_BY_NAME } from './officeIndexIconMap'
import { officeBudgetMatchKeys } from './governmentOfficeBudget'
import {
  buildMinisterTimeline,
  ministryNameWords,
  sameMinistryLineage,
  type MinisterSpan,
} from './officeMinisterTimeline'
import { buildFactionMap, normalizeAppointments } from './queries/governmentMinisters'

/** PostgREST default page size; office dashboard series exceed one page. */
const INDEX_DATA_PAGE_SIZE = 1000
/** Ids per `.in()` filter, so the request URL stays short. */
const ID_CHUNK = 200
const PRIME_MINISTER_OFFICE = 'משרד ראש הממשלה'

type OfficeNameRow = { id: number; name: string | null; knesset_category_name: string | null }

/** Every row of a query, past the PostgREST cap; `page` must order its rows. */
async function fetchAllPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += INDEX_DATA_PAGE_SIZE) {
    const { data, error } = await page(from, from + INDEX_DATA_PAGE_SIZE - 1)
    if (error) return { rows: [], error: error.message }
    const chunk = (data ?? []) as T[]
    rows.push(...chunk)
    if (chunk.length < INDEX_DATA_PAGE_SIZE) return { rows, error: null }
  }
}

/** Security ministries are matched only by their alias list, never by shared words. */
function isSecurityMinistry(name: string): boolean {
  return officeBudgetMatchKeys(name).includes('משטרה')
}

/**
 * Office rows (in any government) that are the same ministry as `officeName`: the
 * renamed-office rules that match it to its budget, plus older and newer names whose
 * words start one another (משרד התחבורה, משרד החינוך והתרבות). Always includes `officeId`.
 */
export function ministerTimelineOfficeIds(
  officeRows: readonly OfficeNameRow[],
  officeId: number,
  officeName: string,
): number[] {
  const keys = officeBudgetMatchKeys(officeName)
  const security = isSecurityMinistry(officeName)
  const ids = new Set([officeId])
  for (const row of officeRows) {
    const name = row.name?.trim() ?? ''
    const category = row.knesset_category_name?.trim() ?? ''
    const shown = category || name
    const byKeys =
      (keys.includes(name) || keys.includes(category)) &&
      officeBudgetMatchKeys(shown).some((key) => keys.includes(key))
    const byLineage =
      !security &&
      [name, category].some(
        (candidate) =>
          candidate && !isSecurityMinistry(candidate) && sameMinistryLineage(candidate, officeName),
      )
    if (byKeys || byLineage) ids.add(row.id)
  }
  return [...ids]
}

/** First word of a ministry name, to narrow the office rows to load for `ministerTimelineOfficeIds`. */
export function ministryNameSearchWord(officeName: string): string | null {
  return ministryNameWords(officeName)[0] ?? null
}

/**
 * Fetch all index_data rows for the given index ids, paging past the ~1000-row
 * PostgREST cap. Without this, the newest points (e.g. בן גביר years) are dropped
 * because the query is ordered by recorded_at ascending.
 */
async function fetchAllIndexData(
  indexIds: number[],
): Promise<{ rows: IndexDataRow[]; error: string | null }> {
  if (!supabase || indexIds.length === 0) {
    return { rows: [], error: null }
  }

  const rows: IndexDataRow[] = []
  let from = 0
  for (;;) {
    const to = from + INDEX_DATA_PAGE_SIZE - 1
    const { data, error } = await supabase
      .from('index_data')
      // `*` so source_url is read once it exists, and nothing breaks before.
      .select('*')
      .in('index_id', indexIds)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)

    if (error) {
      return { rows: [], error: error.message }
    }

    const chunk = (data ?? []) as IndexDataRow[]
    rows.push(...chunk)
    if (chunk.length < INDEX_DATA_PAGE_SIZE) break
    from += INDEX_DATA_PAGE_SIZE
  }

  return { rows, error: null }
}

/** Curated quadrant order — National Security first on open / picker. */
export const OFFICE_DASHBOARD_DISPLAY_ORDER: string[] = [
  'ביטחון לאומי',
  'תחבורה',
  'אוצר',
  'חינוך',
]

/**
 * Extra name fragments that map onto a dashboard portfolio. National Security
 * is the renamed Ministry of Public Security (ביטחון הפנים) and also succeeded
 * the older Police Ministry (משטרה) — historical appointments live under those
 * names and should appear as one continuous minister timeline.
 */
const PORTFOLIO_NAME_ALIASES: Record<string, string[]> = {
  'ביטחון לאומי': [
    'ביטחון לאומי',
    'ביטחון הפנים',
    'ביטחון פנים',
    'בטחון הפנים',
    'בטחון פנים',
    'משטרה',
  ],
}

export type OfficeDashboardMinister = {
  personId: number
  fullName: string
  imageUrl: string | null
  dutyDesc: string | null
  /** Current Knesset party / faction short label when known. */
  partyName: string | null
}

export type OfficeDashboardMinisterEra = {
  personId: number
  fullName: string
  imageUrl: string | null
  factionName: string | null
  factionColor: string | null
  startDate: string
  /** null while the person still serves. */
  endDate: string | null
}

export type OfficeDashboardPoint = {
  label: string
  value: number
  recordedAt: string
  /** Public link of this value; null or missing when only the index has one. */
  sourceUrl?: string | null
}

export type OfficeDashboardIndex = {
  id: number
  name: string
  info: string | null
  icon: string
  isKpi: boolean
  alert: boolean
  /** Rise vs compared era is an improvement when true (colors the delta badge). */
  higherIsBetter: boolean
  chartType: IndexChartType
  source: string | null
  /** From indexes.frequency; undefined before that column exists (then the labels decide). */
  frequency?: IndexFrequency
  points: OfficeDashboardPoint[]
  latestValue: number | null
  previousValue: number | null
  percentChange: number | null
  latestLabel: string | null
}

export type OfficeDashboardOffice = {
  id: number
  name: string
  info: string | null
  logoUrl: string | null
  minister: OfficeDashboardMinister | null
  ministerHistory: OfficeDashboardMinisterEra[]
  indexes: OfficeDashboardIndex[]
  kpis: OfficeDashboardIndex[]
  policies: OfficeDashboardIndex[]
}

export type OfficeDashboardResult = {
  offices: OfficeDashboardOffice[]
  /** Shared Prime Minister eras strip (same timeline for every office). */
  primeMinisterHistory: OfficeDashboardMinisterEra[]
  error: string | null
}

function emptyOfficeDashboardResult(
  error: string | null,
): OfficeDashboardResult {
  return { offices: [], primeMinisterHistory: [], error }
}

function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null
  }
  return value ?? null
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function normalizeChartType(raw: string | null | undefined): IndexChartType {
  if (raw === 'bar' || raw === 'pie' || raw === 'line') return raw
  return 'line'
}

/** Public URL for an index icon; falls back to white bag placeholder. */
export function resolveIndexIconUrl(
  icon: string | null | undefined,
  opts?: { isKpi?: boolean; alert?: boolean; name?: string },
): string {
  const fallback = '/images/offices/white_bag.png'

  const fromName = opts?.name
    ? OFFICE_INDEX_ICON_BY_NAME[opts.name]
    : undefined
  const raw = icon?.trim() || fromName
  if (!raw) return fallback

  let path = raw.replace(/\\/g, '/')
  if (path.startsWith('static/images/')) {
    path = `/${path.slice('static/'.length)}`
  } else if (path.startsWith('/static/images/')) {
    path = path.replace('/static/', '/')
  } else if (path.startsWith('images/')) {
    path = `/${path}`
  } else if (!path.startsWith('/')) {
    path = `/${path}`
  }
  return path
}

function officeDisplayName(row: OfficeDashboardOfficeRow): string {
  const name = row.name?.trim() || ''
  const category = row.knesset_category_name?.trim() || ''
  // Prefer the full office title (e.g. משרד האוצר) over short Knesset
  // category labels (e.g. האוצר).
  if (name) return name
  if (category) return category
  return 'משרד ללא שם'
}

function displayOrderRank(name: string): number {
  const idx = OFFICE_DASHBOARD_DISPLAY_ORDER.findIndex((needle) =>
    portfolioMatchTerms(needle).some((term) => name.includes(term)),
  )
  return idx === -1 ? 99 : idx
}

function buildIndex(
  row: IndexRow,
  dataByIndex: Map<number, IndexDataRow[]>,
): OfficeDashboardIndex {
  const rawPoints = (dataByIndex.get(row.id) ?? [])
    .slice()
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))

  const points: OfficeDashboardPoint[] = rawPoints.map((point) => ({
    label: point.label,
    value: toNumber(point.value),
    recordedAt: point.recorded_at,
    sourceUrl: point.source_url ?? null,
  }))

  const latest = points.length > 0 ? points[points.length - 1] : null
  const previous = points.length > 1 ? points[points.length - 2] : null
  let percentChange: number | null = null
  if (latest && previous && previous.value !== 0) {
    percentChange = ((latest.value - previous.value) / Math.abs(previous.value)) * 100
  }

  return {
    id: row.id,
    name: row.name,
    info: row.info,
    icon: resolveIndexIconUrl(row.icon, {
      isKpi: Boolean(row.is_kpi),
      alert: Boolean(row.alert),
      name: row.name,
    }),
    isKpi: Boolean(row.is_kpi),
    alert: Boolean(row.alert),
    // Missing/legacy rows default to higher-is-better.
    higherIsBetter:
      row.higher_is_better === null || row.higher_is_better === undefined
        ? true
        : Boolean(row.higher_is_better),
    chartType: normalizeChartType(row.chart_type),
    source: row.source,
    frequency: normalizeFrequency(row.frequency),
    points,
    latestValue: latest?.value ?? null,
    previousValue: previous?.value ?? null,
    percentChange,
    latestLabel: latest?.label ?? null,
  }
}

function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function normalizeDate(value: string | null | undefined): string | null {
  return value?.slice(0, 10) ?? null
}

function isActiveAt(row: GovernmentAppointmentRow, refDate: string): boolean {
  const start = normalizeDate(row.start_date)
  const end = normalizeDate(row.end_date)
  if (start && start > refDate) return false
  return !end || end >= refDate
}

function appointmentOfficeName(row: GovernmentAppointmentRow): string {
  const office = unwrapRelation(row.office)
  return (
    office?.knesset_category_name?.trim() ||
    office?.name?.trim() ||
    ''
  )
}

/** True when this appointment is the sitting Prime Minister (not deputy/alt/minister-in-PMO). */
function isPrimeMinisterAppointment(row: GovernmentAppointmentRow): boolean {
  return (
    classifyGovernmentRole(row.duty_desc, appointmentOfficeName(row)) ===
    'primeMinister'
  )
}

/** Knesset OData keeps many historical office rows with the same name; match by portfolio needle. */
function appointmentMatchesOffice(
  row: GovernmentAppointmentRow,
  officeId: number,
  officeName: string,
): boolean {
  if (row.office_id === officeId) return true

  const apptName = appointmentOfficeName(row)
  if (!apptName) return false

  for (const needle of OFFICE_DASHBOARD_DISPLAY_ORDER) {
    const terms = portfolioMatchTerms(needle)
    if (!terms.some((term) => officeName.includes(term))) continue
    if (terms.some((term) => apptName.includes(term))) {
      return true
    }
  }
  return false
}

function ministerRank(row: GovernmentAppointmentRow): number {
  const duty = normalizeGovernmentDutyDesc(row.duty_desc)
  if (duty.startsWith('סגן') || duty.startsWith('סגנית')) return 40
  if (duty.includes('ממלא מקום') || duty.includes('מ"מ') || row.is_acting) return 30
  if (duty.startsWith('שר נוסף') || duty.startsWith('שרה נוספת')) return 20
  // The Knesset sometimes sends a placeholder such as "." as the role: it must
  // not outrank, or enter the timeline beside, someone titled שר.
  if (duty && !/\p{L}/u.test(duty)) return 35
  return 0
}

function pickMinisterForOffice(
  rows: GovernmentAppointmentRow[],
  officeId: number,
  officeName: string,
  refDate: string,
  memberships: MembershipForEra[],
): OfficeDashboardMinister | null {
  const candidates = rows
    .filter(
      (row) =>
        isActiveAt(row, refDate) &&
        appointmentMatchesOffice(row, officeId, officeName),
    )
    .sort((a, b) => {
      const rankDiff = ministerRank(a) - ministerRank(b)
      if (rankDiff !== 0) return rankDiff
      return (b.start_date ?? '').localeCompare(a.start_date ?? '')
    })

  const row = candidates[0]
  if (!row) return null

  const person = unwrapRelation<KnessetPerson>(row.person)
  const { factionName } = resolveFactionAtDate(
    memberships,
    row.person_id,
    refDate,
  )
  return {
    personId: row.person_id,
    fullName: person?.full_name ?? 'שר/ה',
    imageUrl: person?.image_url ?? null,
    dutyDesc: normalizeGovernmentDutyDesc(row.duty_desc) || row.duty_desc,
    partyName: factionName,
  }
}

function portfolioNeedle(officeName: string): string | null {
  return (
    OFFICE_DASHBOARD_DISPLAY_ORDER.find((needle) =>
      portfolioMatchTerms(needle).some((term) => officeName.includes(term)),
    ) ?? null
  )
}

function portfolioMatchTerms(needle: string): string[] {
  return PORTFOLIO_NAME_ALIASES[needle] ?? [needle]
}

function officeMatchesNeedle(
  row: { name: string | null; knesset_category_name: string | null },
  needle: string,
): boolean {
  const name = row.name?.trim() || ''
  const category = row.knesset_category_name?.trim() || ''
  return portfolioMatchTerms(needle).some(
    (term) => name.includes(term) || category.includes(term),
  )
}

/**
 * Each new government adds its own rows for the same ministries (shown by
 * default), while the curated indexes stay on the older row. Keep one row per
 * portfolio: the one that holds the most indexes, else the oldest. It takes the
 * name of the newest row, so a ministry the new government renamed shows its
 * current name (the pipeline still matches on the name stored in the DB).
 */
function dropDuplicatePortfolios(
  offices: OfficeDashboardOfficeRow[],
  indexCount: (officeId: number) => number,
): OfficeDashboardOfficeRow[] {
  const groups = new Map<string, OfficeDashboardOfficeRow[]>()
  for (const row of offices) {
    const key =
      OFFICE_DASHBOARD_DISPLAY_ORDER.find((needle) =>
        officeMatchesNeedle(row, needle),
      ) ?? officeDisplayName(row)
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups.values()].map((rows) => {
    const [kept] = [...rows].sort(
      (a, b) => indexCount(b.id) - indexCount(a.id) || a.id - b.id,
    )
    const newest = rows.reduce((a, b) => (b.id > a.id ? b : a))
    return { ...kept!, name: officeDisplayName(newest) }
  })
}

type MembershipForEra = {
  personId: number
  startDate: string | null
  endDate: string | null
  factionName: string | null
  factionColor: string | null
}

/**
 * Prefer DB short_name; otherwise compress Knesset list names like
 * `הליכוד - …` / `הליכוד בהנהגת …` down to the base party label.
 */
export function shortFactionLabel(
  shortName: string | null | undefined,
  fullName: string | null | undefined,
): string | null {
  const short = shortName?.trim()
  if (short) return compressFactionLabel(short)

  const full = fullName?.trim()
  if (!full) return null
  return compressFactionLabel(full)
}

/** Known base party labels, longest first (for prefix matching). */
const KNOWN_PARTY_LABELS = [
  'המחנה הממלכתי',
  'הציונות הדתית',
  'האיחוד הלאומי',
  'הימין הממלכתי',
  'עוצמה יהודית',
  'ישראל ביתנו',
  'יהדות התורה',
  'כחול לבן',
  'יש עתיד',
  'הבית היהודי',
  'חדש-תעל',
  'העבודה',
  'הליכוד',
  'ימינה',
  'עבודה',
  'מרצ',
  'כולנו',
  'בלד',
  'נעם',
  'רעמ',
  'שס',
].sort((a, b) => b.length - a.length)

function compressFactionLabel(raw: string): string {
  const text = raw.replace(/["'״׳]/g, '').trim()
  if (!text) return raw.trim()

  // `הליכוד - תנועה לאומית…` / en/em dashes
  const dashHead = text.split(/\s+[–—-]\s+/)[0]?.trim()
  if (dashHead && dashHead !== text) {
    return matchKnownPartyLabel(dashHead) ?? dashHead
  }

  // `הליכוד בהנהגת בנימין נתניהו…` (no dash)
  const withoutLeader = text.replace(/\s+בהנהגת\b.*$/u, '').trim()
  if (withoutLeader && withoutLeader !== text) {
    return matchKnownPartyLabel(withoutLeader) ?? withoutLeader
  }

  return matchKnownPartyLabel(text) ?? text
}

function matchKnownPartyLabel(text: string): string | null {
  const normalized = text.replace(/["'״׳]/g, '').trim()
  for (const label of KNOWN_PARTY_LABELS) {
    if (
      normalized === label ||
      normalized.startsWith(`${label} `) ||
      normalized.startsWith(`${label}-`) ||
      normalized.startsWith(`${label}–`) ||
      normalized.startsWith(`${label}—`)
    ) {
      return label
    }
  }
  return null
}

/** Strip quotes so "הליכוד" / ״הליכוד״ map to the same key. */
function normalizePartyKey(name: string | null | undefined): string {
  const compressed = compressFactionLabel(name ?? '')
  return compressed.replace(/["'״׳]/g, '').trim()
}

/**
 * Stable party colors for the eras bar (ported from the old site's party_colors.js).
 * Same party name → same color across different ministers / Knesset faction rows.
 */
const OFFICE_DASHBOARD_PARTY_COLORS: Record<string, string> = {
  הליכוד: '#4169e1',
  'יש עתיד': '#ffb326',
  'המחנה הממלכתי': '#80caff',
  'כחול לבן': '#80caff',
  עבודה: '#6a0dad',
  העבודה: '#6a0dad',
  מרצ: '#1c7f08',
  'עוצמה יהודית': '#ff702e',
  'הציונות הדתית': '#8dc035',
  'האיחוד הלאומי': '#8dc035',
  ימינה: '#8dc035',
  'הבית היהודי': '#8dc035',
  'הימין הממלכתי': '#00008b',
  שס: '#363636',
  'יהדות התורה': '#1a4082',
  רעמ: '#008000',
  'חדש-תעל': '#db2121',
  'ישראל ביתנו': '#251aa1',
  נעם: '#add8e6',
  כולנו: '#488ba1',
  בלד: '#b33900',
}

export function partyColorForEra(
  factionName: string | null,
  dbColor: string | null | undefined,
): string {
  const key = normalizePartyKey(factionName)
  if (key && OFFICE_DASHBOARD_PARTY_COLORS[key]) {
    return OFFICE_DASHBOARD_PARTY_COLORS[key]!
  }
  const trimmed = dbColor?.trim()
  if (trimmed) return trimmed
  if (key) return resolveFactionColor(null, null, key)
  return '#9a9a9a'
}

function resolveFactionAtDate(
  memberships: MembershipForEra[],
  personId: number,
  atDate: string,
): { factionName: string | null; factionColor: string | null } {
  const forPerson = memberships
    .filter((m) => m.personId === personId)
    .filter((m) => Boolean(m.factionName?.trim()))
    .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))

  const containing = forPerson.find((m) => {
    const start = m.startDate
    const end = m.endDate
    if (start && start > atDate) return false
    return !end || end >= atDate
  })
  if (containing) {
    return {
      factionName: containing.factionName,
      factionColor: containing.factionColor,
    }
  }

  // Some Knesset rows leave faction_id null on the current term; use the
  // latest membership that still has a party label (e.g. רגב 2022–today).
  const latestBefore = forPerson.find(
    (m) => !m.startDate || m.startDate <= atDate,
  )
  if (latestBefore) {
    return {
      factionName: latestBefore.factionName,
      factionColor: latestBefore.factionColor,
    }
  }

  // Last resort: any known party for this person (even if membership dates
  // don't cover the appointment — better than a grey unlabeled era).
  const anyFaction = forPerson[0]
  return {
    factionName: anyFaction?.factionName ?? null,
    factionColor: anyFaction?.factionColor ?? null,
  }
}

/** One head of a ministry, with photo and the party they sat in on the day they took it. */
export type MinisterTimelineSpan = MinisterSpan & {
  fullName: string
  imageUrl: string | null
  factionName: string | null
  factionColor: string
}

/**
 * Heads of one ministry over the years, from its Knesset `minister_appointments` rows:
 * one person at a time, a stand-in only while there is no minister (`buildMinisterTimeline`).
 * Shared by the office page strip and the dashboard / homepage minister bands.
 * `officeName` overrides each row's office name (the PM strip passes the PMO name).
 */
export function buildMinisterTimelineSpans(
  rows: GovernmentAppointmentRow[],
  memberships: GovernmentMembershipFactionRow[],
  officeName?: string,
): MinisterTimelineSpan[] {
  const info = new Map(normalizeAppointments(rows, new Map()).map((item) => [item.id, item]))
  const people = new Map([...info.values()].map((item) => [item.personId, item]))

  const spans = buildMinisterTimeline(
    rows.map((row) => ({
      personId: row.person_id,
      dutyDesc: row.duty_desc,
      officeName: officeName ?? info.get(row.id)!.officeName,
      positionTypeId: row.position_type_id ?? null,
      isActing: Boolean(row.is_acting),
      startDate: row.start_date,
      endDate: row.end_date,
    })),
  )

  return spans.map((span) => {
    // Party on the day the person took the ministry.
    const known = memberships.filter(
      (row) => row.person_id === span.personId && (row.start_date ?? '') <= span.startDate,
    )
    const faction = buildFactionMap(known).get(span.personId)
    const person = people.get(span.personId)!
    // Short party names and one color per party, as in the homepage's minister band.
    const factionName = shortFactionLabel(null, faction?.factionName)
    return {
      ...span,
      fullName: person.fullName,
      imageUrl: person.imageUrl,
      factionName,
      factionColor: partyColorForEra(factionName, faction?.factionColor),
    }
  })
}

/**
 * @param options.officeId  load one office only (its indexes, data and ministers), e.g. for the
 *                          social admin's index picker; every shown office when left out.
 */
export async function fetchOfficeDashboard(
  options: { officeId?: number } = {},
): Promise<OfficeDashboardResult> {
  if (supabaseConfigError || !supabase) {
    return emptyOfficeDashboardResult(
      supabaseConfigError ?? 'Supabase client is not configured',
    )
  }

  let officeQuery = supabase
    .from('offices')
    .select('id, name, knesset_category_name, info, logo_url, is_shown')
    .eq('is_shown', true)
  if (options.officeId != null) officeQuery = officeQuery.eq('id', options.officeId)
  const { data: officeRows, error: officeError } = await officeQuery

  if (officeError) {
    return emptyOfficeDashboardResult(officeError.message)
  }

  const offices = (officeRows ?? []) as OfficeDashboardOfficeRow[]
  if (offices.length === 0) {
    return emptyOfficeDashboardResult(null)
  }

  const officeIds = offices.map((o) => o.id)

  const { data: indexRows, error: indexError } = await supabase
    .from('indexes')
    // `*` so the frequency column is read once it exists, and nothing breaks before.
    .select('*')
    .in('office_id', officeIds)
    .eq('is_shown', true)
    .order('is_kpi', { ascending: false })
    .order('id')

  if (indexError) {
    return emptyOfficeDashboardResult(indexError.message)
  }

  const indexes = (indexRows ?? []) as IndexRow[]
  const indexIds = indexes.map((i) => i.id)

  let dataRows: IndexDataRow[] = []
  if (indexIds.length > 0) {
    const { rows: points, error: dataError } = await fetchAllIndexData(indexIds)
    if (dataError) {
      return emptyOfficeDashboardResult(dataError)
    }
    dataRows = points
  }

  const dataByIndex = new Map<number, IndexDataRow[]>()
  for (const point of dataRows) {
    const list = dataByIndex.get(point.index_id) ?? []
    list.push(point)
    dataByIndex.set(point.index_id, list)
  }

  const indexesByOffice = new Map<number, OfficeDashboardIndex[]>()
  for (const row of indexes) {
    const built = buildIndex(row, dataByIndex)
    const list = indexesByOffice.get(row.office_id) ?? []
    list.push(built)
    indexesByOffice.set(row.office_id, list)
  }

  // Current ministers for shown offices (active government)
  const { data: govRows } = await supabase
    .from('governments')
    .select('id, end_date, is_active')
    .eq('is_active', true)
    .limit(1)

  const activeGov = govRows?.[0] as
    | { id: number; end_date: string | null; is_active: boolean }
    | undefined

  let appointmentRows: GovernmentAppointmentRow[] = []
  let refDate = toDateString(new Date())

  if (activeGov) {
    refDate = normalizeDate(activeGov.end_date) ?? refDate
    // Load all appointments for the government. Dashboard offices and current
    // minister appointments often use different historical office_id duplicates
    // that share the same Hebrew name — matching falls back by portfolio name.
    const { data: appts } = await supabase
      .from('minister_appointments')
      .select(
        'id, person_id, government_id, office_id, start_date, end_date, duty_desc, is_acting, person:people(full_name, image_url), office:offices(name, knesset_category_name)',
      )
      .eq('government_id', activeGov.id)

    appointmentRows = (appts ?? []) as unknown as GovernmentAppointmentRow[]
  }

  // Minister timelines: every office row of each shown portfolio across governments
  // (renames and duplicate rows included), then their appointments in one paged load.
  const { rows: allOfficeRows, error: allOfficeError } = await fetchAllPages<OfficeNameRow>(
    (from, to) =>
      supabase!.from('offices').select('id, name, knesset_category_name').order('id').range(from, to),
  )
  if (allOfficeError) return emptyOfficeDashboardResult(allOfficeError)

  const shownOffices = dropDuplicatePortfolios(
    offices,
    (id) => indexesByOffice.get(id)?.length ?? 0,
  )
  const timelineOfficeIds = new Map<number, Set<number>>()
  for (const row of shownOffices) {
    const needle = portfolioNeedle(officeDisplayName(row))
    const ids = new Set(ministerTimelineOfficeIds(allOfficeRows, row.id, officeDisplayName(row)))
    // The four curated portfolios also take every older name that contains them
    // (משרד התחבורה, משרד החינוך והתרבות, משרד המשטרה...).
    if (needle) {
      for (const office of allOfficeRows) {
        if (officeMatchesNeedle(office, needle)) ids.add(office.id)
      }
    }
    timelineOfficeIds.set(row.id, ids)
  }

  // Prime Minister office rows (PMO duplicates across Knesset history).
  const pmOfficeIds = new Set(
    allOfficeRows
      .filter((row) => {
        const name = row.name?.trim() || ''
        const category = row.knesset_category_name?.trim() || ''
        return name.includes('ראש הממשלה') || category.includes('ראש הממשלה')
      })
      .map((row) => row.id),
  )

  const historyOfficeIds = [
    ...new Set([...timelineOfficeIds.values()].flatMap((ids) => [...ids]).concat([...pmOfficeIds])),
  ]
  const historyAppts: GovernmentAppointmentRow[] = []
  for (let i = 0; i < historyOfficeIds.length; i += ID_CHUNK) {
    const chunk = historyOfficeIds.slice(i, i + ID_CHUNK)
    const { rows, error } = await fetchAllPages<GovernmentAppointmentRow>((from, to) =>
      supabase!
        .from('minister_appointments')
        // `*` so this still loads where position_type_id has not been added yet.
        .select('*, person:people(full_name, image_url), office:offices(name, knesset_category_name)')
        .in('office_id', chunk)
        .order('id')
        .range(from, to),
    )
    if (error) return emptyOfficeDashboardResult(error)
    historyAppts.push(...rows)
  }

  const pmAppts = historyAppts.filter(
    (row) =>
      row.office_id !== null &&
      pmOfficeIds.has(row.office_id) &&
      isPrimeMinisterAppointment(row),
  )

  const historyPersonIds = [
    ...new Set(
      [
        ...historyAppts.map((row) => row.person_id),
        ...appointmentRows.map((row) => row.person_id),
      ].filter(Boolean),
    ),
  ]

  const membershipRows: GovernmentMembershipFactionRow[] = []
  for (let i = 0; i < historyPersonIds.length; i += ID_CHUNK) {
    const chunk = historyPersonIds.slice(i, i + ID_CHUNK)
    const { rows, error } = await fetchAllPages<GovernmentMembershipFactionRow>((from, to) =>
      supabase!
        .from('knesset_memberships')
        .select(
          'person_id, faction_id, start_date, end_date, faction:knesset_factions(name, short_name, color)',
        )
        .in('person_id', chunk)
        .order('start_date', { ascending: false })
        .order('id')
        .range(from, to),
    )
    if (error) return emptyOfficeDashboardResult(error)
    membershipRows.push(...rows)
  }

  const memberships: MembershipForEra[] = membershipRows.map((row) => {
    const faction = unwrapRelation<KnessetFaction>(row.faction)
    const factionName = shortFactionLabel(faction?.short_name, faction?.name)
    return {
      personId: row.person_id,
      startDate: normalizeDate(row.start_date),
      endDate: normalizeDate(row.end_date),
      factionName,
      factionColor: resolveFactionColor(row.faction_id, faction?.color, factionName),
    }
  })

  const primeMinisterHistory = buildMinisterTimelineSpans(
    pmAppts,
    membershipRows,
    PRIME_MINISTER_OFFICE,
  )

  const result: OfficeDashboardOffice[] = shownOffices
    .map((row) => {
      const name = officeDisplayName(row)
      const officeIndexes = indexesByOffice.get(row.id) ?? []
      const ids = timelineOfficeIds.get(row.id) ?? new Set<number>()
      return {
        id: row.id,
        name,
        info: row.info,
        logoUrl: row.logo_url,
        minister: pickMinisterForOffice(
          appointmentRows,
          row.id,
          name,
          refDate,
          memberships,
        ),
        ministerHistory: buildMinisterTimelineSpans(
          historyAppts.filter((appt) => appt.office_id !== null && ids.has(appt.office_id)),
          membershipRows,
        ),
        indexes: officeIndexes,
        kpis: officeIndexes.filter((i) => i.isKpi),
        policies: officeIndexes.filter((i) => !i.isKpi),
      }
    })
    .sort(
      (a, b) => displayOrderRank(a.name) - displayOrderRank(b.name) || a.id - b.id,
    )

  return { offices: result, primeMinisterHistory, error: null }
}
