import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { jsonError, jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin, socialAdminClient, socialDbError, withImageUrls } from '@/server/socialAuth'
import { PLATFORMS, SOCIAL_POST_COLUMNS, type SocialPost } from '@/lib/socialPosts'
import { checkRedFlags, type SocialPlatform } from '@/lib/socialRedFlags'

export const dynamic = 'force-dynamic'

function parseDate(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * GET ?from=ISO&to=ISO
 * Posts with a time in [from, to), plus every unscheduled draft or failed post (the drafts tray).
 */
export async function GET(request: NextRequest) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const from = parseDate(request.nextUrl.searchParams.get('from'))
  const to = parseDate(request.nextUrl.searchParams.get('to'))
  if (!from || !to) return jsonError('חסר טווח תאריכים', 400)

  const [inRange, tray] = await Promise.all([
    client
      .from('social_posts')
      .select(SOCIAL_POST_COLUMNS)
      .gte('scheduled_at', from)
      .lt('scheduled_at', to)
      .order('scheduled_at'),
    client
      .from('social_posts')
      .select(SOCIAL_POST_COLUMNS)
      .is('scheduled_at', null)
      .in('status', ['draft', 'failed'])
      .order('created_at', { ascending: false })
      .limit(200),
  ])
  if (inRange.error) return socialDbError(inRange.error)
  if (tray.error) return socialDbError(tray.error)

  const posts = await withImageUrls(client, [
    ...((inRange.data ?? []) as SocialPost[]),
    ...((tray.data ?? []) as SocialPost[]),
  ])
  return jsonOk({ ok: true, posts })
}

/** POST { title, body?, platform?, scheduled_at? } → a manual draft. */
export async function POST(request: Request) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  let input: { title?: unknown; body?: unknown; platform?: unknown; scheduled_at?: unknown }
  try {
    input = await request.json()
  } catch {
    return jsonError('בקשה לא תקינה', 400)
  }

  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 200) : ''
  if (!title) return jsonError('חסרה כותרת פנימית', 400)
  const body = typeof input.body === 'string' ? input.body : ''
  const platform = (PLATFORMS as string[]).includes(String(input.platform))
    ? (input.platform as SocialPlatform)
    : 'x'
  const scheduledAt = typeof input.scheduled_at === 'string' ? parseDate(input.scheduled_at) : null

  const { data, error } = await client
    .from('social_posts')
    .insert({
      post_type: 'manual',
      platform,
      status: 'draft',
      title,
      body,
      scheduled_at: scheduledAt,
      red_flags: checkRedFlags(body, { platform }),
      created_by: 'manual',
      dedupe_key: `manual:${randomUUID()}`,
    })
    .select(SOCIAL_POST_COLUMNS)
    .single()
  if (error) return socialDbError(error)
  return jsonOk({ ok: true, post: data }, 201)
}

/**
 * DELETE ?status=draft → every draft that was not approved, deleted as "דחייה" deletes one: its
 * saved images go too, and an automatic draft's key goes to `social_dismissed` so the drafter does
 * not make it again. Scheduled, published and failed posts are not touched.
 */
export async function DELETE(request: NextRequest) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)
  if (request.nextUrl.searchParams.get('status') !== 'draft') return jsonError('אפשר למחוק בבת אחת רק טיוטות', 400)

  type DraftRow = { id: number; image_paths: string[] | null; created_by: string; dedupe_key: string; post_type: string; title: string }
  const drafts: DraftRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from('social_posts')
      .select('id, image_paths, created_by, dedupe_key, post_type, title')
      .eq('status', 'draft')
      .order('id')
      .range(from, from + 999)
    if (error) return socialDbError(error)
    drafts.push(...((data ?? []) as DraftRow[]))
    if ((data ?? []).length < 1000) break
  }
  if (drafts.length === 0) return jsonOk({ ok: true, deleted: [] })

  // Automatic drafts are remembered first, so the drafter never makes them again.
  const auto = drafts.filter((d) => d.created_by === 'auto')
  if (auto.length > 0) {
    const { error } = await client
      .from('social_dismissed')
      .upsert(
        auto.map((d) => ({ dedupe_key: d.dedupe_key, post_type: d.post_type, title: d.title })),
        { onConflict: 'dedupe_key' },
      )
    if (error) return socialDbError(error)
  }

  // Still a draft when deleted: one approved meanwhile is left alone.
  const deleted: number[] = []
  for (let i = 0; i < drafts.length; i += 200) {
    const ids = drafts.slice(i, i + 200).map((d) => d.id)
    const removed = await client.from('social_posts').delete().in('id', ids).eq('status', 'draft').select('id')
    if (removed.error) return socialDbError(removed.error)
    deleted.push(...(removed.data ?? []).map((r) => (r as { id: number }).id))
  }

  const gone = new Set(deleted)
  const paths = drafts.filter((d) => gone.has(d.id)).flatMap((d) => d.image_paths ?? [])
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await client.storage.from('social').remove(paths.slice(i, i + 500))
    if (error) console.error('[social] could not remove images of deleted drafts', error.message)
  }
  return jsonOk({ ok: true, deleted })
}
