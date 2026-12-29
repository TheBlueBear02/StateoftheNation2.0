import type { SupabaseClient } from '@supabase/supabase-js'
import { SOCIAL_POST_COLUMNS, type SocialPost } from '@/lib/socialPosts'
import { siteSeries } from '@/components/share/siteSeries'
import { OFFICE_INDEX_ERA_ENDS, OFFICE_INDEX_ERAS, OFFICE_INDEX_UPDATE } from '@/content/socialPostTypes'
import { officeIndexEraEndsDraft, officeIndexErasDraft } from '@/lib/socialDraftsEras'
import { fetchOfficeDashboard } from '@/lib/fetchOfficeDashboard'
import { supabase } from '@/lib/supabase'
import {
  newLatestIndexes,
  officeIndexDraft,
  officeIndexFacts,
  updatedIndexNames,
  type IndexDataRow,
  type SiteUpdateRow,
  type SocialDraftInsert,
} from '@/lib/socialDrafts'

export type DrafterResult = {
  /** Site updates looked at. */
  updates: number
  /** Drafts added to the tray this run. */
  created: number
  /** Drafts that were already there (same index and data point). */
  existing: number
  /** Drafts Amir deleted before, never made again. */
  dismissed: number
  /** Updated indexes that got no draft, and why. */
  skipped: Array<{ name: string; reason: string }>
  /** Titles of the new drafts. */
  titles: string[]
  /** The new drafts, for the admin to make their card images. */
  posts: SocialPost[]
}

const DAY = 86_400_000

/**
 * Layer 3 drafter, office index updates: reads recent office KPI site updates, finds the indexes
 * whose latest value on the site is new, and adds one draft per index and data point to
 * `social_posts`. Every run looks back over the whole window and relies on the dedupe key, so an
 * update the site data had not caught up with yet is drafted on a later run. A draft Amir deleted
 * ("דחייה") is in `social_dismissed` and is never made again. Drafts only: each one sits on the day it was made in the calendar, nothing is scheduled to
 * publish or published here.
 */
export async function runSocialDrafter(
  client: SupabaseClient,
  { now = Date.now() }: { now?: number } = {},
): Promise<DrafterResult> {
  const type = OFFICE_INDEX_UPDATE
  const since = new Date(now - type.limits.lookbackDays * DAY).toISOString()
  const result: DrafterResult = { updates: 0, created: 0, existing: 0, dismissed: 0, skipped: [], titles: [], posts: [] }

  const { data: updateRows, error: updateError } = await client
    .from('site_updates')
    .select('id, event_type, payload, occurred_at')
    .eq('event_type', type.trigger.kind === 'site_update' ? type.trigger.eventType : '')
    .gte('occurred_at', since)
    .order('id', { ascending: true })
  if (updateError) throw updateError
  const updates = (updateRows ?? []) as SiteUpdateRow[]
  result.updates = updates.length
  if (updates.length === 0) return result

  // The site's own data: the same server query the dashboard pages use.
  const dashboard = await fetchOfficeDashboard()
  if (dashboard.error) throw new Error(dashboard.error)
  const byId = new Map<number, { office: (typeof dashboard.offices)[number]; index: (typeof dashboard.offices)[number]['indexes'][number] }>()
  for (const office of dashboard.offices) {
    for (const index of [...office.indexes, ...office.kpis, ...office.policies]) {
      if (index.points.length > 0) byId.set(index.id, { office, index })
    }
  }
  const indexes = [...byId.values()].map(({ index }) => ({
    id: index.id,
    name: index.name,
    latestLabel: index.points[index.points.length - 1]?.label ?? null,
  }))

  const names = new Set(updates.flatMap(updatedIndexNames))
  const ids = indexes.filter((i) => names.has(i.name)).map((i) => i.id)
  let rows: IndexDataRow[] = []
  if (ids.length > 0) {
    const earliest = Math.min(...updates.map((u) => Date.parse(u.occurred_at))) - 2 * DAY
    const { data, error } = await client
      .from('index_data')
      .select('index_id, label, created_at')
      .in('index_id', ids)
      .gte('created_at', new Date(earliest).toISOString())
    if (error) throw error
    rows = (data ?? []) as IndexDataRow[]
  }

  const drafts = new Map<string, SocialDraftInsert>()
  const drafted = new Set<number>()
  for (const update of updates) {
    const fresh = new Set(newLatestIndexes(update, indexes, rows))
    for (const name of updatedIndexNames(update)) {
      const match = indexes.filter((i) => i.name === name && fresh.has(i.id))
      if (match.length === 0) {
        result.skipped.push({ name, reason: 'אין ערך חדש באתר (ממתין לאישור או נתון ישן)' })
        continue
      }
      for (const { id } of match) {
        if (drafted.has(id)) continue
        drafted.add(id)
        const entry = byId.get(id)!
        const draft = officeIndexDraft(siteSeries(entry.office, entry.index), update, {
          eras: entry.office.ministerHistory,
          now,
        })
        drafts.set(draft.dedupe_key, draft)
      }
    }
  }
  // One reason per name, and none for a name that did get a draft from another update.
  const seen = new Set<string>()
  result.skipped = result.skipped.filter((s) => {
    const done = indexes.some((i) => i.name === s.name && drafted.has(i.id))
    if (done || seen.has(s.name)) return false
    seen.add(s.name)
    return true
  })
  if (drafts.size === 0) return result

  const { data: known, error: knownError } = await client
    .from('social_posts')
    .select('dedupe_key')
    .in('dedupe_key', [...drafts.keys()])
  if (knownError) throw knownError
  for (const row of (known ?? []) as Array<{ dedupe_key: string }>) {
    if (drafts.delete(row.dedupe_key)) result.existing++
  }
  if (drafts.size > 0) {
    const { data: gone, error: goneError } = await client
      .from('social_dismissed')
      .select('dedupe_key')
      .in('dedupe_key', [...drafts.keys()])
    if (goneError) throw goneError
    for (const row of (gone ?? []) as Array<{ dedupe_key: string }>) {
      if (drafts.delete(row.dedupe_key)) result.dismissed++
    }
  }

  // Newest updates first, up to the per-run limit; the rest wait for the next run.
  const toInsert = [...drafts.values()].reverse().slice(0, type.limits.perRun)
  for (const draft of [...drafts.values()].reverse().slice(type.limits.perRun)) {
    result.skipped.push({ name: draft.facts.name, reason: 'מעבר למגבלת הטיוטות לריצה, יתווסף בריצה הבאה' })
  }
  if (toInsert.length === 0) return result

  const { data: inserted, error: insertError } = await client
    .from('social_posts')
    .upsert(toInsert, { onConflict: 'dedupe_key', ignoreDuplicates: true })
    .select(SOCIAL_POST_COLUMNS)
  if (insertError) throw insertError
  result.posts = (inserted ?? []) as SocialPost[]
  result.created = result.posts.length
  result.titles = result.posts.map((r) => r.title)
  return result
}

/** An index the admin can make a draft from, with its latest period on the site. */
export type DraftableIndex = { id: number; name: string; title: string; period: string }

type DashboardEntry = {
  office: Awaited<ReturnType<typeof fetchOfficeDashboard>>['offices'][number]
  index: Awaited<ReturnType<typeof fetchOfficeDashboard>>['offices'][number]['indexes'][number]
}

async function dashboardIndexes(officeId?: number): Promise<DashboardEntry[]> {
  const dashboard = await fetchOfficeDashboard({ officeId })
  if (dashboard.error) throw new Error(dashboard.error)
  const out: DashboardEntry[] = []
  const seen = new Set<number>()
  for (const office of dashboard.offices) {
    for (const index of [...office.kpis, ...office.policies, ...office.indexes]) {
      if (index.points.length === 0 || seen.has(index.id)) continue
      seen.add(index.id)
      out.push({ office, index })
    }
  }
  return out
}

/** Every charted index on the dashboard, by office, for the admin's "draft from an index" picker. */
/**
 * The picker's first list: shown offices that have at least one shown index. Two small queries,
 * no data points, so it loads fast; an office's indexes load when it is picked.
 */
export async function listDraftableOffices(): Promise<Array<{ id: number; name: string }>> {
  if (!supabase) throw new Error('Supabase client is not configured')
  const [{ data: offices, error: officeError }, { data: indexes, error: indexError }] = await Promise.all([
    supabase.from('offices').select('id, name').eq('is_shown', true).order('id'),
    supabase.from('indexes').select('office_id').eq('is_shown', true),
  ])
  if (officeError) throw officeError
  if (indexError) throw indexError
  const withIndexes = new Set((indexes ?? []).map((row) => (row as { office_id: number }).office_id))
  return ((offices ?? []) as Array<{ id: number; name: string }>).filter((o) => withIndexes.has(o.id))
}

/** One office's charted indexes, with the period of their latest value. */
export async function listDraftableIndexes(officeId: number): Promise<DraftableIndex[]> {
  return (await dashboardIndexes(officeId)).map(({ office, index }) => {
    const series = siteSeries(office, index)
    return {
      id: index.id,
      name: index.name,
      title: series.title.trim() || index.name,
      period: officeIndexFacts(series, null).period,
    }
  })
}

/** Index post types the admin can make by hand. */
export const INDEX_DRAFT_TYPES = [OFFICE_INDEX_UPDATE.key, OFFICE_INDEX_ERAS.key, OFFICE_INDEX_ERA_ENDS.key] as const
export type IndexDraftType = (typeof INDEX_DRAFT_TYPES)[number]

/**
 * A draft for one index, on demand, of the chosen index post type: the latest update (the same
 * text and card as the drafter, whether or not there was a new data point), the minister eras
 * comparison (averages) or the end-of-term comparison. Lands on today in the calendar.
 */
export async function draftForIndex(
  client: SupabaseClient,
  indexId: number,
  {
    type = OFFICE_INDEX_UPDATE.key,
    officeId,
    now = Date.now(),
  }: { type?: IndexDraftType; officeId?: number; now?: number } = {},
): Promise<{ ok: true; post: SocialPost } | { ok: false; status: number; error: string }> {
  // With the office known, only that office is loaded.
  const entry = (await dashboardIndexes(officeId)).find((e) => e.index.id === indexId)
  if (!entry) return { ok: false, status: 404, error: 'המדד לא נמצא או שאין לו נתונים' }
  const series = siteSeries(entry.office, entry.index)
  const options = { eras: entry.office.ministerHistory, now }
  const draft =
    type === OFFICE_INDEX_ERAS.key
      ? officeIndexErasDraft(series, options)
      : type === OFFICE_INDEX_ERA_ENDS.key
        ? officeIndexEraEndsDraft(series, options)
        : officeIndexDraft(series, null, options)
  if (!draft) {
    return { ok: false, status: 422, error: 'למדד הזה אין נתונים בתקופות של לפחות שני שרים, ולכן אין מה להשוות' }
  }
  const row: Record<string, unknown> = { ...draft }
  const { data, error } = await client.from('social_posts').insert(row).select(SOCIAL_POST_COLUMNS).single()
  if (error) throw error
  return { ok: true, post: data as SocialPost }
}
