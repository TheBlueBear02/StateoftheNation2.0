import type { SourceLinkResult } from './officeKpiSourceLink'
import { getPipelineEditSecret } from './runtimeEnv'
import type { ChangeReview } from './runChangeReview'

const secretHeaders = (): HeadersInit => {
  const secret = getPipelineEditSecret()
  return secret ? { 'X-Pipeline-Edit-Secret': secret } : {}
}

export type OfficeKpiRunSummary = {
  date?: string
  due?: number
  overdue?: number
  found?: number[]
  new?: number
  revisions?: number
  published?: number
  pending?: number
  rejected?: number
  errors?: Record<string, string>
  changes?: OfficeKpiRunChange[]
}

export type OfficeKpiRunChange = {
  key: number
  index_id: number
  name: string
  office: string
  label: string
  value: number
  previous_value: number | null
  kind: string
  status: string
  method: string
  flags: string[]
  source_url: string | null
  /** Added by the status API from the candidate row now (missing on older API responses). */
  review?: ChangeReview
  reviewed_at?: string | null
  final_value?: number | null
}

export type OfficeKpiPipelineRun = {
  id: number
  pipeline: string
  action: string
  status: 'success' | 'error' | 'warning'
  started_at: string
  finished_at: string
  message: string | null
  error: string | null
  summary: OfficeKpiRunSummary | null
  source: string
}

export type OfficeKpiStatusCounts = {
  pending: number
  approved: number
  rejected: number
  published: number
  superseded: number
}

export type OfficeKpiCandidate = {
  id: number
  indexId: number
  indexName: string
  officeName: string
  recordedAt: string
  label: string
  value: number
  previousValue: number | null
  rawValue: string | null
  method: string
  confidence: number
  sourceUrl: string | null
  /** False for API values: approving them never changes the index's link. */
  canReplaceSource: boolean
  /** Link the index gets when this value is approved; null when there is none to show. */
  publicSourceUrl: string | null
  evidence: Record<string, unknown> | null
  flags: string[]
  kind: string
  status: string
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
  needsApproval: boolean
}

export type OfficeKpiFreshnessItem = {
  indexId: number
  indexName: string
  officeName: string
  targetPeriod: string
  windowStart: string | null
  windowEnd: string | null
  lastCheckedAt: string | null
  attempts: number
  status: string
  lastError: string | null
}

export type OfficeKpiSiteUpdate = {
  id: number
  event_type: string
  headline: string
  href: string
  payload: Record<string, unknown> | null
  dedupe_key: string | null
  pipeline_run_id: number | null
  occurred_at: string
}

export type OfficeKpiStatusResult =
  | {
      ok: true
      pipeline: string
      lastRun: OfficeKpiPipelineRun | null
      recentRuns: OfficeKpiPipelineRun[]
      statusCounts: OfficeKpiStatusCounts
      overdueChecks: number
      lastSiteUpdate: OfficeKpiSiteUpdate | null
      recentSiteUpdates: OfficeKpiSiteUpdate[]
    }
  | { ok: false; error: string }

async function parseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export async function fetchOfficeKpiStatus(): Promise<OfficeKpiStatusResult> {
  try {
    const response = await fetch('/api/office-kpis/status', {
      headers: { ...secretHeaders() },
      cache: 'no-store',
    })
    const body = await parseJson<OfficeKpiStatusResult>(response)
    if (!response.ok) {
      return body.ok === false
        ? body
        : { ok: false, error: 'טעינת סטטוס נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'טעינת סטטוס נכשלה',
    }
  }
}

export async function fetchOfficeKpiCandidates(
  status: string = 'all',
): Promise<
  { ok: true; candidates: OfficeKpiCandidate[] } | { ok: false; error: string }
> {
  try {
    const params = new URLSearchParams({ status, limit: '150' })
    const response = await fetch(`/api/office-kpis/candidates?${params}`, {
      headers: { ...secretHeaders() },
      cache: 'no-store',
    })
    const body = await parseJson<
      | { ok: true; candidates: OfficeKpiCandidate[] }
      | { ok: false; error: string }
    >(response)
    if (!response.ok) {
      return body.ok === false
        ? body
        : { ok: false, error: 'טעינת מועמדים נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'טעינת מועמדים נכשלה',
    }
  }
}

export async function fetchOfficeKpiFreshness(): Promise<
  | { ok: true; items: OfficeKpiFreshnessItem[] }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch('/api/office-kpis/freshness', {
      headers: { ...secretHeaders() },
      cache: 'no-store',
    })
    const body = await parseJson<
      | { ok: true; items: OfficeKpiFreshnessItem[] }
      | { ok: false; error: string }
    >(response)
    if (!response.ok) {
      return body.ok === false
        ? body
        : { ok: false, error: 'טעינת רעננות נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'טעינת רעננות נכשלה',
    }
  }
}

export async function reviewOfficeKpiCandidate(input: {
  candidateId: number
  action: 'approve' | 'reject'
  value?: number
  sourceUrl?: string
  /** False skips the homepage update row (used by approve-all). */
  announce?: boolean
}): Promise<{ ok: true; status: string; source?: SourceLinkResult } | { ok: false; error: string }> {
  try {
    const response = await fetch('/api/office-kpis/review', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...secretHeaders(),
      },
      body: JSON.stringify(input),
    })
    const body = await parseJson<
      | { ok: true; status: string; source?: SourceLinkResult }
      | { ok: false; error: string }
    >(response)
    if (!response.ok) {
      return body.ok === false ? body : { ok: false, error: 'הפעולה נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'הפעולה נכשלה',
    }
  }
}

export async function saveOfficeKpiSiteUpdate(
  id: number,
  headline: string,
): Promise<
  | { ok: true; siteUpdate: OfficeKpiSiteUpdate }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch('/api/office-kpis/site-update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...secretHeaders(),
      },
      body: JSON.stringify({ id, headline }),
    })
    const body = await parseJson<
      | { ok: true; siteUpdate: OfficeKpiSiteUpdate }
      | { ok: false; error: string }
    >(response)
    if (!response.ok) {
      return body.ok === false
        ? body
        : { ok: false, error: 'שמירת הכותרת נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'שמירת הכותרת נכשלה',
    }
  }
}

export type OfficeKpiBoardIndex = {
  indexId: number
  registryKey: number | null
  name: string
  kind: 'kpi' | 'policy'
  frequency: 'yearly' | 'monthly' | null
  adapterFamily: string | null
  tier: string | null
  automated: boolean
  upToDate: boolean
  latestLabel: string | null
  latestRecordedAt: string | null
  targetPeriod: string | null
  windowEnd: string | null
}

export type OfficeKpiBoardOffice = {
  officeId: number
  officeName: string
  indexes: OfficeKpiBoardIndex[]
}

export type OfficeKpiBoardResult =
  | {
      ok: true
      asOf: string
      totals: { indexes: number; upToDate: number; automated: number }
      offices: OfficeKpiBoardOffice[]
    }
  | { ok: false; error: string }

export async function fetchOfficeKpiBoard(): Promise<OfficeKpiBoardResult> {
  try {
    const response = await fetch('/api/office-kpis/board', {
      headers: secretHeaders(),
      cache: 'no-store',
    })
    const body = await parseJson<OfficeKpiBoardResult>(response)
    if (!response.ok) {
      return body.ok === false
        ? body
        : { ok: false, error: 'טעינת לוח המדדים נכשלה' }
    }
    return body
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'טעינת לוח המדדים נכשלה',
    }
  }
}

export const CANDIDATE_STATUS_HE: Record<string, string> = {
  pending: 'ממתין לאישור',
  approved: 'אושר (ממתין לפרסום)',
  rejected: 'נדחה',
  published: 'פורסם',
  superseded: 'הוחלף',
}

export const CANDIDATE_KIND_HE: Record<string, string> = {
  new: 'חדש',
  revision: 'תיקון',
  same: 'זהה',
}

export const METHOD_HE: Record<string, string> = {
  api: 'ממשק רשמי',
  api_unofficial: 'ממשק לא רשמי',
  table: 'טבלה / קובץ',
  llm: 'חילוץ ממודל',
  manual: 'הזנה ידנית',
}

export const CHECK_STATUS_HE: Record<string, string> = {
  waiting: 'ממתין',
  checking: 'בבדיקה',
  found: 'נמצא',
  overdue: 'באיחור',
  error: 'שגיאה',
}

export type OfficeKpiCoverageIndex = {
  indexId: number
  name: string
  kind: 'kpi' | 'policy'
  source: string | null
  /** Whether the public site shows this index (indexes.is_shown). */
  shown: boolean
  registry: {
    key: number
    frequency: 'yearly' | 'monthly'
    adapterFamily: string
    tier: string
    automated: boolean
    release: {
      window?: string
      year_offset?: number
      min_lag_days?: number
      max_lag_days?: number
      check_every_days?: number
    }
  } | null
  /** Published points, oldest first: date, value, label. */
  points: { d: string; v: number; l: string }[]
  check: {
    targetPeriod: string
    windowStart: string | null
    windowEnd: string | null
    lastCheckedAt: string | null
    attempts: number
    status: string
    lastError: string | null
  } | null
  /** Pending / approved candidates, newest first. */
  candidates: OfficeKpiCandidate[]
}

export type OfficeKpiCoverageOffice = {
  officeId: number
  officeName: string
  indexes: OfficeKpiCoverageIndex[]
}

/** Show or hide one index on the public site. */
export async function setOfficeKpiShown(
  indexId: number,
  shown: boolean,
): Promise<{ ok: true; shown: boolean } | { ok: false; error: string }> {
  const fallback = 'שינוי ההצגה באתר נכשל'
  try {
    const response = await fetch('/api/office-kpis/visibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...secretHeaders() },
      body: JSON.stringify({ indexId, shown }),
    })
    const body = (await response.json()) as { ok: true; shown: boolean } | { ok: false; error: string }
    if (!response.ok) return body.ok === false ? body : { ok: false, error: fallback }
    return body
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : fallback }
  }
}

export async function fetchOfficeKpiCoverage(): Promise<
  | { ok: true; asOf: string; offices: OfficeKpiCoverageOffice[] }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch('/api/office-kpis/coverage', {
      headers: { ...secretHeaders() },
      cache: 'no-store',
    })
    const body = (await response.json()) as
      | { ok: true; asOf: string; offices: OfficeKpiCoverageOffice[] }
      | { ok: false; error: string }
    if (!response.ok) {
      return body.ok === false ? body : { ok: false, error: 'טעינת הכיסוי נכשלה' }
    }
    return body
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'טעינת הכיסוי נכשלה' }
  }
}

export const ADAPTER_FAMILY_HE: Record<string, string> = {
  obudget: 'מפתח התקציב',
  cbs_price: 'למ״ס, מדדי מחירים',
  cbs_series: 'למ״ס, סדרות',
  worldbank: 'הבנק העולמי',
  boi_sdmx: 'בנק ישראל',
  datagov: 'data.gov.il',
  curated: 'קובץ ידני',
  document: 'מסמך PDF',
  manual_watch: 'מעקב ידני',
  shkifut: 'שקיפות בחינוך',
}

export const TIER_HE: Record<string, string> = {
  A: 'ממשק רשמי',
  "A'": 'ממשק לא רשמי',
  B: 'קובץ',
  C: 'PDF ומודל שפה',
  D: 'ידני',
}

// ── Source documents ─────────────────────────────────────────────────────────

export type OfficeKpiDocument = {
  id: number
  /** Source URL for files the pipeline downloaded; null for uploads. */
  url: string | null
  /** Original file name for uploads. */
  filename: string | null
  uploaded: boolean
  /** Public page or file entered with an upload. */
  publicUrl: string | null
  sha256: string
  edition: string | null
  fetchedAt: string
  parseStatus: 'new' | 'parsed' | 'failed' | 'ignored' | string
  /** Signed link to the stored copy (valid for an hour). */
  fileUrl: string | null
}

export const DOC_STATUS_HE: Record<string, string> = {
  new: 'עוד לא נקרא',
  parsed: 'נקרא',
  failed: 'הקריאה נכשלה',
  ignored: 'לא בשימוש',
}

export async function fetchOfficeKpiDocuments(
  docKey: string,
): Promise<{ ok: true; documents: OfficeKpiDocument[] } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/office-kpis/documents?doc=${encodeURIComponent(docKey)}`, {
      headers: { ...secretHeaders() },
      cache: 'no-store',
    })
    const body = await parseJson<{ ok: true; documents: OfficeKpiDocument[] } | { ok: false; error: string }>(response)
    if (!response.ok && body.ok !== false) return { ok: false, error: 'טעינת הקבצים נכשלה' }
    return body
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'טעינת הקבצים נכשלה' }
  }
}

async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Upload a source file for one document: the browser sends the file straight to
 * Supabase Storage with a signed URL, then the server records it in kpi_documents.
 */
export async function uploadOfficeKpiDocument(input: {
  docKey: string
  edition: string
  file: File
  publicUrl: string
}): Promise<{ ok: true; replaced: boolean } | { ok: false; error: string }> {
  try {
    const { supabase } = await import('./supabase')
    if (!supabase) return { ok: false, error: 'חסרים משתני הסביבה של Supabase' }

    const meta = {
      doc: input.docKey,
      edition: input.edition,
      filename: input.file.name,
      publicUrl: input.publicUrl,
      sha256: await sha256Hex(input.file),
    }
    const post = async <T,>(route: string) => {
      const response = await fetch(`/api/office-kpis/${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...secretHeaders() },
        body: JSON.stringify(meta),
      })
      return parseJson<({ ok: true } & T) | { ok: false; error: string }>(response)
    }

    const signed = await post<{ path: string; token: string }>('documents/upload-url')
    if (!signed.ok) return signed

    const { error } = await supabase.storage
      .from('kpi-sources')
      .uploadToSignedUrl(signed.path, signed.token, input.file, {
        contentType: input.file.type || 'application/octet-stream',
      })
    if (error) return { ok: false, error: `ההעלאה נכשלה: ${error.message}` }

    const saved = await post<{ replaced: boolean }>('documents/register')
    if (!saved.ok) return saved
    return { ok: true, replaced: saved.replaced }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ההעלאה נכשלה' }
  }
}

// ── Supabase Storage usage ───────────────────────────────────────────────────

export type StorageUsage = {
  ok: true
  limitBytes: number
  limitFromEnv: boolean
  totalBytes: number
  buckets: { name: string; public: boolean; bytes: number; files: number; largest: { path: string; bytes: number } | null }[]
  /** True when the listing stopped early, so totals are a lower bound. */
  truncated: boolean
  checkedAt: string
}

export async function fetchStorageUsage(): Promise<StorageUsage | { ok: false; error: string }> {
  try {
    const response = await fetch('/api/office-kpis/storage', { headers: { ...secretHeaders() }, cache: 'no-store' })
    const body = await parseJson<StorageUsage | { ok: false; error: string }>(response)
    if (!response.ok && body.ok !== false) return { ok: false, error: 'טעינת נתוני האחסון נכשלה' }
    return body
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'טעינת נתוני האחסון נכשלה' }
  }
}
