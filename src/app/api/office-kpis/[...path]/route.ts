import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import { OFFICE_KPI_REGISTRY } from '@/content/officeKpiRegistry'
import { israelDay } from '@/lib/siteUpdateDedupe'
import {
  isCurrentThroughExpected,
  officesMatch,
  type Frequency,
} from '@/lib/officeKpiPeriods'
import {
  canReplaceSource,
  candidateDocumentId,
  candidateLink,
  isNewestPoint,
  publicLink,
  type SourceLinkResult,
} from '@/lib/officeKpiSourceLink'
import {
  groupCandidates,
  reviewOf,
  type ChangeKey,
  type ReviewCandidate,
} from '@/lib/runChangeReview'
import {
  assertPipelineEnabled,
  getServiceEnv,
  jsonError,
  jsonOk,
  requirePipelineSecret,
} from '@/server/apiCommon'

const OFFICE_DISPLAY_ORDER = ['ביטחון לאומי', 'תחבורה', 'אוצר', 'חינוך'] as const

export const maxDuration = 60

const PIPELINE_ID = 'office-kpis'
const CANDIDATE_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'published',
  'superseded',
] as const

type CandidateStatus = (typeof CANDIDATE_STATUSES)[number]

function getAdminClient() {
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = getServiceEnv()
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return null
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
}

type RouteContext = { params: Promise<{ path: string[] }> }

type CandidateRow = {
  id: number
  index_id: number
  recorded_at: string
  label: string
  value: number
  raw_value: string | null
  method: string
  confidence: number
  source_url: string | null
  evidence: Record<string, unknown> | null
  validation: Record<string, unknown> | null
  kind: string
  previous_value: number | null
  status: CandidateStatus
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

async function loadIndexMap(
  client: SupabaseClient,
  indexIds: number[],
): Promise<Map<number, { name: string; officeName: string }>> {
  const unique = [...new Set(indexIds)]
  const map = new Map<number, { name: string; officeName: string }>()
  if (unique.length === 0) return map

  const { data: indexes, error } = await client
    .from('indexes')
    .select('id, name, office_id')
    .in('id', unique)

  if (error) throw new Error(error.message)

  const officeIds = [
    ...new Set((indexes ?? []).map((row) => row.office_id as number)),
  ]
  const officeNames = new Map<number, string>()
  if (officeIds.length > 0) {
    const { data: offices, error: officeError } = await client
      .from('offices')
      .select('id, name, knesset_category_name')
      .in('id', officeIds)
    if (officeError) throw new Error(officeError.message)
    for (const office of offices ?? []) {
      officeNames.set(
        office.id as number,
        (office.knesset_category_name as string | null) ||
          (office.name as string | null) ||
          '',
      )
    }
  }

  for (const row of indexes ?? []) {
    map.set(row.id as number, {
      name: row.name as string,
      officeName: officeNames.get(row.office_id as number) ?? '',
    })
  }
  return map
}

async function countByStatus(client: SupabaseClient) {
  const counts: Record<string, number> = {}
  for (const status of CANDIDATE_STATUSES) {
    const { count, error } = await client
      .from('index_data_candidates')
      .select('id', { count: 'exact', head: true })
      .eq('status', status)
    if (error) throw new Error(error.message)
    counts[status] = count ?? 0
  }
  return counts
}

type RunChangeRow = ChangeKey & Record<string, unknown>

/** Add each run change's current review (approved, rejected, ...) from index_data_candidates. */
async function attachChangeReviews(client: SupabaseClient, runs: { summary?: unknown }[]) {
  const changes = runs.flatMap((r) => {
    const list = (r.summary as { changes?: unknown } | null)?.changes
    return Array.isArray(list) ? (list as RunChangeRow[]) : []
  })
  const indexIds = [...new Set(changes.map((c) => c.index_id).filter((id) => Number.isInteger(id)))]
  if (indexIds.length === 0) return

  const cands = await selectAll<ReviewCandidate>((from, to) =>
    client
      .from('index_data_candidates')
      .select('index_id, label, value, method, status, reviewed_by, reviewed_at')
      .in('index_id', indexIds)
      .order('id', { ascending: true })
      .range(from, to),
  )
  const byKey = groupCandidates(cands)
  for (const c of changes) {
    const info = reviewOf(c, byKey)
    if (info) Object.assign(c, info)
  }
}

async function handleStatus(client: SupabaseClient) {
  const [{ data: runs, error: runsError }, statusCounts, siteUpdatesResult] =
    await Promise.all([
      client
        .from('pipeline_runs')
        .select(
          'id, pipeline, action, status, started_at, finished_at, message, error, summary, source',
        )
        .eq('pipeline', PIPELINE_ID)
        .order('finished_at', { ascending: false })
        .limit(20),
      countByStatus(client),
      client
        .from('site_updates')
        .select(
          'id, event_type, headline, href, payload, dedupe_key, pipeline_run_id, occurred_at',
        )
        .eq('event_type', PIPELINE_ID)
        .order('occurred_at', { ascending: false })
        .limit(20),
    ])

  if (runsError) return jsonError(runsError.message, 500)

  // site_updates may be missing on a fresh DB — don't fail the whole status page
  const siteUpdates = siteUpdatesResult.error ? [] : (siteUpdatesResult.data ?? [])
  if (siteUpdatesResult.error) {
    console.warn('office-kpis status: site_updates', siteUpdatesResult.error.message)
  }

  const { count: overdueCount, error: overdueError } = await client
    .from('kpi_check_state')
    .select('index_id', { count: 'exact', head: true })
    .eq('status', 'overdue')

  if (overdueError) return jsonError(overdueError.message, 500)

  try {
    await attachChangeReviews(client, runs ?? [])
  } catch (err) {
    // The table still shows the status at run time
    console.warn('office-kpis status: change reviews', err)
  }

  const lastRun = runs?.[0] ?? null
  const lastRunId = lastRun?.id as number | undefined
  const lastRunDate =
    lastRun?.summary &&
    typeof lastRun.summary === 'object' &&
    lastRun.summary !== null &&
    'date' in lastRun.summary
      ? String((lastRun.summary as { date?: unknown }).date ?? '')
      : ''

  const lastSiteUpdate =
    siteUpdates.find(
      (u) =>
        (lastRunId != null && u.pipeline_run_id === lastRunId) ||
        (lastRunDate && u.dedupe_key === `${PIPELINE_ID}:${lastRunDate}`),
    ) ??
    siteUpdates[0] ??
    null

  return jsonOk({
    ok: true,
    pipeline: PIPELINE_ID,
    lastRun,
    recentRuns: runs ?? [],
    statusCounts,
    overdueChecks: overdueCount ?? 0,
    lastSiteUpdate,
    recentSiteUpdates: siteUpdates,
  })
}

async function handleSaveSiteUpdate(
  request: NextRequest,
  client: SupabaseClient,
) {
  const body = (await request.json()) as {
    id?: number
    headline?: string
  }
  const updateId = Number(body.id)
  const headline = typeof body.headline === 'string' ? body.headline.trim() : ''

  if (!Number.isInteger(updateId) || updateId < 1) {
    return jsonError('מזהה עדכון לא תקין', 400)
  }
  if (!headline) {
    return jsonError('חסרה כותרת', 400)
  }

  const { data, error } = await client
    .from('site_updates')
    .update({ headline })
    .eq('id', updateId)
    .eq('event_type', PIPELINE_ID)
    .select(
      'id, event_type, headline, href, payload, dedupe_key, pipeline_run_id, occurred_at',
    )
    .maybeSingle()

  if (error) return jsonError(error.message, 500)
  if (!data) return jsonError('עדכון לא נמצא', 404)

  return jsonOk({ ok: true, siteUpdate: data })
}

/** Public link of each candidate's stored document (kpi_documents.public_url), by document id. */
async function loadDocumentLinks(client: SupabaseClient, rows: CandidateRow[]) {
  const ids = [...new Set(rows.map(candidateDocumentId).filter((id): id is number => id !== null))]
  const links = new Map<number, string>()
  for (let i = 0; i < ids.length; i += 200) {
    // select('*'): public_url is missing until add_kpi_document_public_url.sql is run.
    const { data, error } = await client.from('kpi_documents').select('*').in('id', ids.slice(i, i + 200))
    if (error) throw new Error(error.message)
    for (const d of data ?? []) {
      const link = publicLink(d.public_url)
      if (link) links.set(d.id as number, link)
    }
  }
  return links
}

function linkOf(row: CandidateRow, links: Map<number, string>): string | null {
  return candidateLink(row, links.get(candidateDocumentId(row) ?? -1))
}

function mapCandidate(
  row: CandidateRow,
  meta: { name: string; officeName: string } | undefined,
  links: Map<number, string>,
) {
  const flags = Array.isArray(row.validation?.flags)
    ? (row.validation!.flags as string[])
    : []
  return {
    id: row.id,
    indexId: row.index_id,
    indexName: meta?.name ?? `מדד ${row.index_id}`,
    officeName: meta?.officeName ?? '',
    recordedAt: row.recorded_at,
    label: row.label,
    value: Number(row.value),
    previousValue:
      row.previous_value === null || row.previous_value === undefined
        ? null
        : Number(row.previous_value),
    rawValue: row.raw_value,
    method: row.method,
    confidence: row.confidence,
    sourceUrl: row.source_url,
    canReplaceSource: canReplaceSource(row),
    publicSourceUrl: linkOf(row, links),
    evidence: row.evidence,
    flags,
    kind: row.kind,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    needsApproval: row.status === 'pending' || row.status === 'approved',
  }
}

async function handleCandidates(request: NextRequest, client: SupabaseClient) {
  const url = new URL(request.url)
  const statusParam = url.searchParams.get('status')
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get('limit') || 100)),
  )

  let query = client
    .from('index_data_candidates')
    .select(
      'id, index_id, recorded_at, label, value, raw_value, method, confidence, source_url, evidence, validation, kind, previous_value, status, reviewed_by, reviewed_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(limit)

  if (statusParam && statusParam !== 'all') {
    if (!(CANDIDATE_STATUSES as readonly string[]).includes(statusParam)) {
      return jsonError('סטטוס לא תקין', 400)
    }
    query = query.eq('status', statusParam)
  }

  const { data, error } = await query
  if (error) return jsonError(error.message, 500)

  const rows = (data ?? []) as CandidateRow[]
  const indexMap = await loadIndexMap(
    client,
    rows.map((r) => r.index_id),
  )

  const links = await loadDocumentLinks(client, rows)
  const candidates = rows.map((row) => mapCandidate(row, indexMap.get(row.index_id), links))

  return jsonOk({ ok: true, candidates })
}

async function handleFreshness(client: SupabaseClient) {
  const { data, error } = await client
    .from('kpi_check_state')
    .select(
      'index_id, target_period, window_start, window_end, last_checked_at, attempts, status, last_error',
    )
    .order('status', { ascending: true })
    .order('target_period', { ascending: false })
    .limit(200)

  if (error) return jsonError(error.message, 500)

  const rows = data ?? []
  const indexMap = await loadIndexMap(
    client,
    rows.map((r) => r.index_id as number),
  )

  const items = rows.map((row) => {
    const meta = indexMap.get(row.index_id as number)
    return {
      indexId: row.index_id,
      indexName: meta?.name ?? `מדד ${row.index_id}`,
      officeName: meta?.officeName ?? '',
      targetPeriod: row.target_period,
      windowStart: row.window_start,
      windowEnd: row.window_end,
      lastCheckedAt: row.last_checked_at,
      attempts: row.attempts,
      status: row.status,
      lastError: row.last_error,
    }
  })

  return jsonOk({ ok: true, items })
}

async function handleBoard(client: SupabaseClient) {
  const { data: offices, error: officeError } = await client
    .from('offices')
    .select('id, name, knesset_category_name, is_shown')
    .eq('is_shown', true)
  if (officeError) return jsonError(officeError.message, 500)

  const officeRows = offices ?? []
  const officeIds = officeRows.map((o) => o.id as number)
  if (officeIds.length === 0) {
    return jsonOk({ ok: true, asOf: new Date().toISOString(), offices: [] })
  }

  const { data: indexes, error: indexError } = await client
    .from('indexes')
    .select('id, office_id, name, is_kpi, is_shown')
    .in('office_id', officeIds)
    .eq('is_shown', true)
  if (indexError) return jsonError(indexError.message, 500)

  const indexRows = indexes ?? []
  const indexIds = indexRows.map((i) => i.id as number)

  const latestByIndex = new Map<
    number,
    { recordedAt: string; label: string; value: number }
  >()
  if (indexIds.length > 0) {
    // Newest point per index — fetch descending and keep first hit.
    const { data: points, error: pointsError } = await client
      .from('index_data')
      .select('index_id, recorded_at, label, value')
      .in('index_id', indexIds)
      .order('recorded_at', { ascending: false })
      .limit(5000)
    if (pointsError) return jsonError(pointsError.message, 500)
    for (const row of points ?? []) {
      const id = row.index_id as number
      if (latestByIndex.has(id)) continue
      latestByIndex.set(id, {
        recordedAt: String(row.recorded_at),
        label: String(row.label),
        value: Number(row.value),
      })
    }
  }

  const officeNameById = new Map<number, string>()
  for (const o of officeRows) {
    officeNameById.set(o.id as number, String(o.name))
  }

  const today = new Date()
  type BoardIndex = {
    indexId: number
    registryKey: number | null
    name: string
    kind: 'kpi' | 'policy'
    frequency: Frequency | null
    adapterFamily: string | null
    tier: string | null
    automated: boolean
    upToDate: boolean
    latestLabel: string | null
    latestRecordedAt: string | null
    targetPeriod: string | null
    windowEnd: string | null
  }

  const byOffice = new Map<
    number,
    { officeId: number; officeName: string; indexes: BoardIndex[] }
  >()

  for (const idx of indexRows) {
    const officeId = idx.office_id as number
    const officeName = officeNameById.get(officeId) ?? ''
    const registry = OFFICE_KPI_REGISTRY.find(
      (e) => e.name === idx.name && officesMatch(e.office, officeName),
    )
    const latest = latestByIndex.get(idx.id as number) ?? null
    const frequency = (registry?.frequency ?? null) as Frequency | null
    let upToDate = false
    let targetPeriod: string | null = null
    let windowEnd: string | null = null
    if (registry && latest && frequency) {
      const status = isCurrentThroughExpected(
        latest.recordedAt.slice(0, 10),
        frequency,
        registry.release,
        today,
      )
      upToDate = status.upToDate
      targetPeriod = status.targetPeriod
      windowEnd = status.windowEnd
    } else if (!latest) {
      upToDate = false
    } else if (!registry) {
      // No registry release window — treat as stale unknown → red.
      upToDate = false
    }

    const item: BoardIndex = {
      indexId: idx.id as number,
      registryKey: registry?.key ?? null,
      name: String(idx.name),
      kind: idx.is_kpi ? 'kpi' : 'policy',
      frequency,
      adapterFamily: registry?.adapterFamily ?? null,
      tier: registry?.tier ?? null,
      automated: Boolean(registry?.automated),
      upToDate,
      latestLabel: latest?.label ?? null,
      latestRecordedAt: latest?.recordedAt ?? null,
      targetPeriod,
      windowEnd,
    }

    const bucket = byOffice.get(officeId) ?? {
      officeId,
      officeName,
      indexes: [],
    }
    bucket.indexes.push(item)
    byOffice.set(officeId, bucket)
  }

  const rank = (name: string) => {
    const idx = OFFICE_DISPLAY_ORDER.findIndex((fragment) =>
      name.includes(fragment),
    )
    return idx === -1 ? 999 : idx
  }

  const officesOut = [...byOffice.values()]
    .map((o) => ({
      ...o,
      indexes: o.indexes.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'kpi' ? -1 : 1
        return a.name.localeCompare(b.name, 'he')
      }),
    }))
    .sort((a, b) => {
      const ra = rank(a.officeName)
      const rb = rank(b.officeName)
      if (ra !== rb) return ra - rb
      return a.officeName.localeCompare(b.officeName, 'he')
    })

  const totals = {
    indexes: officesOut.reduce((n, o) => n + o.indexes.length, 0),
    upToDate: officesOut.reduce(
      (n, o) => n + o.indexes.filter((i) => i.upToDate).length,
      0,
    ),
    automated: officesOut.reduce(
      (n, o) => n + o.indexes.filter((i) => i.automated).length,
      0,
    ),
  }

  return jsonOk({
    ok: true,
    asOf: today.toISOString(),
    totals,
    offices: officesOut,
  })
}

const CANDIDATE_COLUMNS =
  'id, index_id, recorded_at, label, value, raw_value, method, confidence, source_url, evidence, validation, kind, previous_value, status, reviewed_by, reviewed_at, created_at'

/** PostgREST caps a response at 1000 rows; page through bigger reads. */
async function selectAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = []
  const page = 1000
  for (let from = 0; from < 50_000; from += page) {
    const { data, error } = await build(from, from + page - 1)
    if (error) throw new Error(error.message)
    const rows = data ?? []
    out.push(...rows)
    if (rows.length < page) break
  }
  return out
}

/**
 * Everything the admin coverage matrix needs in one call: every index of the
 * shown offices (also the ones hidden from the site, so they can be turned back on) with its registry entry, published points, open candidates and the latest
 * kpi_check_state row.
 */
async function handleCoverage(client: SupabaseClient) {
  const { data: offices, error: officeError } = await client
    .from('offices')
    .select('id, name, knesset_category_name, is_shown')
    .eq('is_shown', true)
  if (officeError) return jsonError(officeError.message, 500)

  const officeRows = offices ?? []
  const officeIds = officeRows.map((o) => o.id as number)
  if (officeIds.length === 0) {
    return jsonOk({ ok: true, asOf: new Date().toISOString(), offices: [] })
  }

  const { data: indexes, error: indexError } = await client
    .from('indexes')
    .select('id, office_id, name, is_kpi, source, is_shown')
    .in('office_id', officeIds)
  if (indexError) return jsonError(indexError.message, 500)

  const indexRows = indexes ?? []
  const indexIds = indexRows.map((i) => i.id as number)

  const [points, candidates, checks] = await Promise.all([
    selectAll<{ index_id: number; recorded_at: string; label: string; value: number }>(
      (from, to) =>
        client
          .from('index_data')
          .select('index_id, recorded_at, label, value')
          .in('index_id', indexIds)
          .order('index_id', { ascending: true })
          .order('recorded_at', { ascending: true })
          .range(from, to),
    ),
    selectAll<CandidateRow>((from, to) =>
      client
        .from('index_data_candidates')
        .select(CANDIDATE_COLUMNS)
        .in('index_id', indexIds)
        .in('status', ['pending', 'approved'])
        .order('created_at', { ascending: false })
        .range(from, to),
    ),
    selectAll<{
      index_id: number
      target_period: string
      window_start: string | null
      window_end: string | null
      last_checked_at: string | null
      attempts: number
      status: string
      last_error: string | null
    }>((from, to) =>
      client
        .from('kpi_check_state')
        .select(
          'index_id, target_period, window_start, window_end, last_checked_at, attempts, status, last_error',
        )
        .in('index_id', indexIds)
        .order('target_period', { ascending: false })
        .range(from, to),
    ),
  ])

  const pointsByIndex = new Map<number, { d: string; v: number; l: string }[]>()
  for (const p of points) {
    const list = pointsByIndex.get(p.index_id) ?? []
    list.push({ d: String(p.recorded_at).slice(0, 10), v: Number(p.value), l: String(p.label) })
    pointsByIndex.set(p.index_id, list)
  }

  const officeNameById = new Map<number, string>()
  for (const o of officeRows) officeNameById.set(o.id as number, String(o.name))

  const links = await loadDocumentLinks(client, candidates)
  const candidatesByIndex = new Map<number, CandidateRow[]>()
  for (const c of candidates) {
    const list = candidatesByIndex.get(c.index_id) ?? []
    list.push(c)
    candidatesByIndex.set(c.index_id, list)
  }

  // Newest target period first, so the first row per index is the one being hunted.
  const checkByIndex = new Map<number, (typeof checks)[number]>()
  for (const c of checks) if (!checkByIndex.has(c.index_id)) checkByIndex.set(c.index_id, c)

  const byOffice = new Map<number, { officeId: number; officeName: string; indexes: unknown[] }>()
  for (const idx of indexRows) {
    const officeId = idx.office_id as number
    const officeName = officeNameById.get(officeId) ?? ''
    const registry =
      OFFICE_KPI_REGISTRY.find((e) => e.name === idx.name && officesMatch(e.office, officeName)) ??
      null
    const check = checkByIndex.get(idx.id as number) ?? null
    const meta = { name: String(idx.name), officeName }
    const bucket = byOffice.get(officeId) ?? { officeId, officeName, indexes: [] }
    bucket.indexes.push({
      indexId: idx.id,
      name: String(idx.name),
      kind: idx.is_kpi ? 'kpi' : 'policy',
      source: (idx.source as string | null) ?? null,
      // Same rule as the public dashboard: only an explicit true is shown.
      shown: idx.is_shown === true,
      registry: registry
        ? {
            key: registry.key,
            frequency: registry.frequency,
            adapterFamily: registry.adapterFamily,
            tier: registry.tier,
            automated: registry.automated,
            release: registry.release,
          }
        : null,
      points: pointsByIndex.get(idx.id as number) ?? [],
      check: check
        ? {
            targetPeriod: check.target_period,
            windowStart: check.window_start,
            windowEnd: check.window_end,
            lastCheckedAt: check.last_checked_at,
            attempts: check.attempts,
            status: check.status,
            lastError: check.last_error,
          }
        : null,
      candidates: (candidatesByIndex.get(idx.id as number) ?? []).map((c) => mapCandidate(c, meta, links)),
    })
    byOffice.set(officeId, bucket)
  }

  const rank = (name: string) => {
    const i = OFFICE_DISPLAY_ORDER.findIndex((fragment) => name.includes(fragment))
    return i === -1 ? 999 : i
  }
  const officesOut = [...byOffice.values()].sort((a, b) => {
    const d = rank(a.officeName) - rank(b.officeName)
    return d !== 0 ? d : a.officeName.localeCompare(b.officeName, 'he')
  })

  return jsonOk({ ok: true, asOf: new Date().toISOString(), offices: officesOut })
}


class CandidateConflictError extends Error {}

const CANDIDATE_CHANGED_MESSAGE = 'המועמד שונה בינתיים — רעננו ונסו שוב'

/**
 * Publish = claim the candidate, then write the live value.
 *
 * The claim is a conditional update on the status we read, so a double
 * approve (or approve racing a reject) only succeeds once. If writing
 * `index_data` fails, the claim is rolled back so the candidate is not left
 * marked published while the dashboard still shows the old value.
 */
async function publishCandidate(
  client: SupabaseClient,
  candidate: CandidateRow,
  value: number,
) {
  const now = new Date().toISOString()
  const { data: claimed, error: claimError } = await client
    .from('index_data_candidates')
    .update({
      status: 'published',
      value,
      reviewed_by: 'dashboard-edit',
      reviewed_at: now,
    })
    .eq('id', candidate.id)
    .eq('status', candidate.status)
    .select('id')
  if (claimError) throw new Error(claimError.message)
  if (!claimed || claimed.length === 0) {
    throw new CandidateConflictError(CANDIDATE_CHANGED_MESSAGE)
  }

  const { error: upsertError } = await client.from('index_data').upsert(
    {
      index_id: candidate.index_id,
      recorded_at: candidate.recorded_at,
      label: candidate.label,
      value,
    },
    { onConflict: 'index_id,recorded_at' },
  )
  if (upsertError) {
    const { error: rollbackError } = await client
      .from('index_data_candidates')
      .update({
        status: candidate.status,
        value: candidate.value,
        reviewed_by: candidate.reviewed_by,
        reviewed_at: candidate.reviewed_at,
      })
      .eq('id', candidate.id)
      .eq('status', 'published')
    if (rollbackError) {
      throw new Error(
        `${upsertError.message} (שחזור סטטוס המועמד נכשל: ${rollbackError.message})`,
      )
    }
    throw new Error(upsertError.message)
  }

  const { error: supersedeError } = await client
    .from('index_data_candidates')
    .update({ status: 'superseded' })
    .eq('index_id', candidate.index_id)
    .eq('recorded_at', candidate.recorded_at)
    .eq('status', 'pending')
    .neq('id', candidate.id)
  if (supersedeError) {
    throw new Error(
      `הערך פורסם, אך סימון מועמדים ממתינים אחרים כמוחלפים נכשל: ${supersedeError.message}`,
    )
  }
}

/** Point the index's public source link at the source of a value that just went live. */
async function updateIndexSource(
  client: SupabaseClient,
  candidate: CandidateRow,
  link: string | null,
): Promise<SourceLinkResult> {
  if (!link) return 'none'
  const { data: newest, error: newestError } = await client
    .from('index_data')
    .select('recorded_at')
    .eq('index_id', candidate.index_id)
    .order('recorded_at', { ascending: false })
    .limit(1)
  if (newestError) throw new Error(newestError.message)
  if (!isNewestPoint(candidate.recorded_at, (newest?.[0]?.recorded_at as string) ?? null)) return 'older'

  const { data: index, error: indexError } = await client
    .from('indexes')
    .select('source')
    .eq('id', candidate.index_id)
    .maybeSingle()
  if (indexError) throw new Error(indexError.message)
  if (index?.source === link) return 'unchanged'

  const { error } = await client.from('indexes').update({ source: link }).eq('id', candidate.index_id)
  if (error) throw new Error(error.message)
  return 'updated'
}

async function handleReview(request: NextRequest, client: SupabaseClient) {
  const body = (await request.json()) as {
    candidateId?: number
    action?: 'approve' | 'reject'
    value?: number
    /** Public link from the review card; leave out to use the candidate's own source. */
    sourceUrl?: string
    /** False for all but one value of an approve-all, so the homepage strip gets one row. */
    announce?: boolean
  }

  const candidateId = Number(body.candidateId)
  if (!Number.isInteger(candidateId) || candidateId < 1) {
    return jsonError('מזהה מועמד לא תקין', 400)
  }
  if (body.action !== 'approve' && body.action !== 'reject') {
    return jsonError('פעולה לא תקינה', 400)
  }

  const { data, error } = await client
    .from('index_data_candidates')
    .select(
      'id, index_id, recorded_at, label, value, raw_value, method, confidence, source_url, evidence, validation, kind, previous_value, status, reviewed_by, reviewed_at, created_at',
    )
    .eq('id', candidateId)
    .maybeSingle()

  if (error) return jsonError(error.message, 500)
  if (!data) return jsonError('מועמד לא נמצא', 404)

  const candidate = data as CandidateRow
  if (candidate.status === 'published' || candidate.status === 'superseded') {
    return jsonError('לא ניתן לשנות מועמד שכבר פורסם או הוחלף', 409)
  }

  if (body.action === 'reject') {
    const { data: rejected, error: rejectError } = await client
      .from('index_data_candidates')
      .update({
        status: 'rejected',
        reviewed_by: 'dashboard-edit',
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', candidateId)
      .eq('status', candidate.status)
      .select('id')
    if (rejectError) return jsonError(rejectError.message, 500)
    if (!rejected || rejected.length === 0) {
      return jsonError(CANDIDATE_CHANGED_MESSAGE, 409)
    }
    return jsonOk({ ok: true, status: 'rejected' })
  }

  const nextValue =
    body.value === undefined || body.value === null
      ? Number(candidate.value)
      : Number(body.value)
  if (!Number.isFinite(nextValue)) {
    return jsonError('ערך לא תקין', 400)
  }

  const typedLink = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : null
  if (typedLink && !publicLink(typedLink)) {
    return jsonError('קישור המקור צריך להתחיל ב־https://', 400)
  }

  try {
    await publishCandidate(client, candidate, nextValue)
  } catch (err) {
    if (err instanceof CandidateConflictError) {
      return jsonError(err.message, 409)
    }
    return jsonError(err instanceof Error ? err.message : 'פרסום נכשל', 500)
  }

  // The value is already live, so a failure here is reported and doesn't undo the approval.
  let source: SourceLinkResult = 'failed'
  try {
    const link = !canReplaceSource(candidate)
      ? null
      : typedLink !== null
        ? publicLink(typedLink)
        : linkOf(candidate, await loadDocumentLinks(client, [candidate]))
    source = await updateIndexSource(client, candidate, link)
  } catch (err) {
    console.warn('office-kpis review: source link update failed', err)
  }

  // The database fills the value's own link from the candidate; a link typed on the card wins.
  const pointLink = typedLink ? publicLink(typedLink) : null
  if (pointLink) {
    const { error: pointError } = await client
      .from('index_data')
      .update({ source_url: pointLink })
      .eq('index_id', candidate.index_id)
      .eq('recorded_at', candidate.recorded_at)
    if (pointError) console.warn('office-kpis review: point link update failed', pointError.message)
  }

  if (body.announce === false) {
    return jsonOk({ ok: true, status: 'published', value: nextValue, source })
  }

  // Homepage news strip — LLM values only land here after approve.
  try {
    const meta = (await loadIndexMap(client, [candidate.index_id])).get(
      candidate.index_id,
    )
    const indexName = meta?.name ?? `מדד ${candidate.index_id}`
    const now = new Date()
    // One row per index per day: approving more values only moves its time forward.
    const dedupeKey = `${PIPELINE_ID}:publish:${candidate.index_id}:${israelDay(now)}`
    const headline = `נתונים חדשים נוספו למדד ${indexName}`
    await client.from('site_updates').upsert(
      {
        event_type: PIPELINE_ID,
        headline,
        href: '/government/dashboard',
        payload: {
          pipeline: PIPELINE_ID,
          page: 'דשבורד הממשלה',
          href: '/government/dashboard',
          updated_indexes: [indexName],
          published: 1,
        },
        dedupe_key: dedupeKey,
        occurred_at: now.toISOString(),
      },
      { onConflict: 'dedupe_key' },
    )
  } catch (err) {
    console.warn('office-kpis review: site_updates emit failed', err)
  }

  return jsonOk({ ok: true, status: 'published', value: nextValue, source })
}

/** Show or hide one index on the public site. The nightly pipeline keeps updating it either way. */
async function handleVisibility(request: NextRequest, client: SupabaseClient) {
  const body = (await request.json()) as { indexId?: unknown; shown?: unknown }
  const indexId = body.indexId
  if (typeof indexId !== 'number' || !Number.isInteger(indexId) || indexId < 1) {
    return jsonError('מזהה מדד לא תקין', 400)
  }
  if (typeof body.shown !== 'boolean') return jsonError('מצב הצגה לא תקין', 400)

  const { data, error } = await client
    .from('indexes')
    .update({ is_shown: body.shown })
    .eq('id', indexId)
    .select('id, is_shown')
    .maybeSingle()
  if (error) return jsonError(error.message, 500)
  if (!data) return jsonError('מדד לא נמצא', 404)
  return jsonOk({ ok: true, indexId, shown: data.is_shown === true })
}

// ── Source documents (kpi_documents + Storage bucket kpi-sources) ────────────

const DOC_BUCKET = 'kpi-sources'
const DOC_KEY_RE = /^[a-z0-9_]{2,64}$/
const EDITION_RE = /^20\d{2}(-(0[1-9]|1[0-2]))?$/
const SHA_RE = /^[a-f0-9]{64}$/
const UPLOAD_EXTS = ['.pdf', '.xlsx', '.xls', '.csv'] as const
const UPLOAD_PREFIX = 'upload://'

type DocumentRow = {
  id: number
  doc_key: string
  url: string
  sha256: string
  storage_path: string | null
  edition: string | null
  fetched_at: string
  parse_status: string
  /** Missing until add_kpi_document_public_url.sql is run. */
  public_url?: string | null
}

function uploadExt(filename: string): string | null {
  const lower = filename.toLowerCase()
  return UPLOAD_EXTS.find((e) => lower.endsWith(e)) ?? null
}

/** Same layout the Python store uses: {doc_key}/{edition}/{sha256}{ext}. */
function documentObjectName(docKey: string, edition: string, sha: string, ext: string) {
  return `${docKey}/${edition.replace(/[^a-zA-Z0-9._-]+/g, '_')}/${sha}${ext}`
}

async function handleDocuments(request: NextRequest, client: SupabaseClient) {
  const docKey = request.nextUrl.searchParams.get('doc') ?? ''
  if (!DOC_KEY_RE.test(docKey)) return jsonError('doc לא תקין', 400)

  const { data, error } = await client
    .from('kpi_documents')
    .select('*')
    .eq('doc_key', docKey)
    .order('fetched_at', { ascending: false })
    .limit(40)
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as DocumentRow[]

  const paths = rows.map((r) => r.storage_path).filter((p): p is string => Boolean(p))
  const signed = new Map<string, string>()
  if (paths.length > 0) {
    const { data: urls } = await client.storage.from(DOC_BUCKET).createSignedUrls(paths, 3600)
    for (const u of urls ?? []) {
      if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl)
    }
  }

  return jsonOk({
    ok: true,
    docKey,
    documents: rows.map((r) => {
      const uploaded = r.url.startsWith(UPLOAD_PREFIX)
      return {
        id: r.id,
        url: uploaded ? null : r.url,
        filename: uploaded ? r.url.slice(UPLOAD_PREFIX.length) : null,
        uploaded,
        publicUrl: publicLink(r.public_url),
        sha256: r.sha256,
        edition: r.edition,
        fetchedAt: r.fetched_at,
        parseStatus: r.parse_status,
        fileUrl: r.storage_path ? (signed.get(r.storage_path) ?? null) : null,
      }
    }),
  })
}

type UploadBody = { doc?: unknown; edition?: unknown; filename?: unknown; sha256?: unknown; publicUrl?: unknown }

function readUpload(body: UploadBody) {
  const doc = typeof body.doc === 'string' ? body.doc : ''
  const edition = typeof body.edition === 'string' ? body.edition.trim() : ''
  const filename = typeof body.filename === 'string' ? body.filename.trim().slice(0, 200) : ''
  const sha = typeof body.sha256 === 'string' ? body.sha256.toLowerCase() : ''
  if (!DOC_KEY_RE.test(doc)) return { error: 'doc לא תקין' }
  if (!EDITION_RE.test(edition)) return { error: 'מהדורה צריכה להיות שנה (2025) או חודש (2025-06)' }
  const ext = uploadExt(filename)
  if (!ext) return { error: 'אפשר להעלות PDF, Excel או CSV' }
  if (!SHA_RE.test(sha)) return { error: 'sha256 לא תקין' }
  const typed = typeof body.publicUrl === 'string' ? body.publicUrl.trim() : ''
  const publicUrl = publicLink(typed)
  if (typed && !publicUrl) return { error: 'הקישור למקור צריך להתחיל ב־https://' }
  return { doc, edition, filename, sha, ext, publicUrl, path: documentObjectName(doc, edition, sha, ext) }
}

/** Step 1 of an upload: a signed URL the browser sends the file to directly (no size cap from this route). */
async function handleDocumentUploadUrl(request: NextRequest, client: SupabaseClient) {
  const u = readUpload((await request.json()) as UploadBody)
  if ('error' in u) return jsonError(u.error!, 400)

  const { data, error } = await client.storage
    .from(DOC_BUCKET)
    .createSignedUploadUrl(u.path, { upsert: true })
  if (error || !data) {
    const msg = error?.message ?? ''
    return jsonError(
      // Storage says "Bucket not found" or "The related resource does not exist"
      /bucket not found|related resource does not exist/i.test(msg)
        ? `חסר bucket בשם ${DOC_BUCKET} ב־Supabase Storage (ראו schema_office_kpi_pipeline.sql)`
        : `יצירת קישור העלאה נכשלה: ${msg}`,
      500,
    )
  }
  return jsonOk({ ok: true, path: data.path, token: data.token })
}

function documentSaveError(message: string): string {
  return message.includes('public_url')
    ? 'חסרה העמודה public_url בטבלה kpi_documents. יש להריץ את add_kpi_document_public_url.sql'
    : message
}

/** Step 2: after the file is in Storage, record it in kpi_documents. */
async function handleDocumentRegister(request: NextRequest, client: SupabaseClient) {
  const u = readUpload((await request.json()) as UploadBody)
  if ('error' in u) return jsonError(u.error!, 400)

  const folder = u.path.slice(0, u.path.lastIndexOf('/'))
  const { data: listed, error: listError } = await client.storage
    .from(DOC_BUCKET)
    .list(folder, { search: `${u.sha}${u.ext}` })
  if (listError) throw new Error(listError.message)
  if (!(listed ?? []).some((o) => o.name === `${u.sha}${u.ext}`)) {
    return jsonError('הקובץ לא נמצא באחסון. נסה להעלות שוב', 409)
  }

  const row = {
    doc_key: u.doc,
    url: `${UPLOAD_PREFIX}${u.filename}`,
    sha256: u.sha,
    storage_path: u.path,
    edition: u.edition,
    fetched_at: new Date().toISOString(),
    parse_status: 'new',
    // Left out when empty, so uploading the same file again keeps its link.
    ...(u.publicUrl ? { public_url: u.publicUrl } : {}),
  }
  const { data: existing, error: findError } = await client
    .from('kpi_documents')
    .select('id')
    .eq('sha256', u.sha)
    .limit(1)
  if (findError) throw new Error(findError.message)

  if (existing && existing.length > 0) {
    const { error } = await client.from('kpi_documents').update(row).eq('id', existing[0]!.id)
    if (error) throw new Error(documentSaveError(error.message))
    return jsonOk({ ok: true, id: existing[0]!.id, replaced: true })
  }
  const { data: saved, error } = await client.from('kpi_documents').insert(row).select('id').single()
  if (error) throw new Error(documentSaveError(error.message))
  return jsonOk({ ok: true, id: saved.id, replaced: false })
}

// ── Storage usage (all buckets) ──────────────────────────────────────────────

/** Supabase Free plan storage quota; override with SUPABASE_STORAGE_LIMIT_MB on a paid plan. */
const DEFAULT_STORAGE_LIMIT_MB = 1024
const MAX_LIST_CALLS = 300

async function handleStorage(client: SupabaseClient) {
  const { data: buckets, error } = await client.storage.listBuckets()
  if (error) throw new Error(error.message)

  let calls = 0
  let truncated = false
  const out: { name: string; public: boolean; bytes: number; files: number; largest: { path: string; bytes: number } | null }[] = []

  for (const bucket of buckets ?? []) {
    const api = client.storage.from(bucket.name)
    let bytes = 0
    let files = 0
    let largest: { path: string; bytes: number } | null = null
    const queue = ['']
    while (queue.length > 0) {
      const prefix = queue.shift()!
      for (let offset = 0; ; offset += 1000) {
        if (++calls > MAX_LIST_CALLS) {
          truncated = true
          break
        }
        const { data: entries, error: listError } = await api.list(prefix, { limit: 1000, offset })
        if (listError) throw new Error(`${bucket.name}: ${listError.message}`)
        for (const e of entries ?? []) {
          const path = prefix ? `${prefix}/${e.name}` : e.name
          if (e.id == null) {
            queue.push(path)
            continue
          }
          const size = Number((e.metadata as { size?: number } | null)?.size ?? 0)
          bytes += size
          files += 1
          if (!largest || size > largest.bytes) largest = { path, bytes: size }
        }
        if (!entries || entries.length < 1000) break
      }
      if (truncated) break
    }
    out.push({ name: bucket.name, public: bucket.public, bytes, files, largest })
  }

  const limitMb = Number(process.env.SUPABASE_STORAGE_LIMIT_MB) || DEFAULT_STORAGE_LIMIT_MB
  return jsonOk({
    ok: true,
    limitBytes: limitMb * 1024 * 1024,
    limitFromEnv: Boolean(Number(process.env.SUPABASE_STORAGE_LIMIT_MB)),
    totalBytes: out.reduce((n, b) => n + b.bytes, 0),
    buckets: out.sort((a, b) => b.bytes - a.bytes),
    truncated,
    checkedAt: new Date().toISOString(),
  })
}

export async function GET(request: NextRequest, context: RouteContext) {
  const gated = assertPipelineEnabled()
  if (gated) return gated

  const auth = await requirePipelineSecret(request)
  if (auth.error) return auth.error

  const client = getAdminClient()
  if (!client) {
    return jsonError('חסר SUPABASE_SERVICE_KEY או SUPABASE_URL', 503)
  }

  const { path: segments } = await context.params
  const route = segments.join('/')

  try {
    if (route === 'status') return await handleStatus(client)
    if (route === 'candidates') return await handleCandidates(request, client)
    if (route === 'freshness') return await handleFreshness(client)
    if (route === 'board') return await handleBoard(client)
    if (route === 'coverage') return await handleCoverage(client)
    if (route === 'documents') return await handleDocuments(request, client)
    if (route === 'storage') return await handleStorage(client)
    return jsonError('נתיב לא נמצא', 404)
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : 'שגיאה', 500)
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const gated = assertPipelineEnabled()
  if (gated) return gated

  const auth = await requirePipelineSecret(request)
  if (auth.error) return auth.error

  const client = getAdminClient()
  if (!client) {
    return jsonError('חסר SUPABASE_SERVICE_KEY או SUPABASE_URL', 503)
  }

  const { path: segments } = await context.params
  const route = segments.join('/')

  try {
    if (route === 'review') return await handleReview(request, client)
    if (route === 'visibility') return await handleVisibility(request, client)
    if (route === 'site-update') return await handleSaveSiteUpdate(request, client)
    if (route === 'documents/upload-url') return await handleDocumentUploadUrl(request, client)
    if (route === 'documents/register') return await handleDocumentRegister(request, client)
    return jsonError('נתיב לא נמצא', 404)
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : 'שגיאה', 500)
  }
}
