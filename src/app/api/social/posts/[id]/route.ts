import { jsonError, jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin, socialAdminClient, socialDbError, withImageUrls } from '@/server/socialAuth'
import {
  planPostUpdate,
  SOCIAL_POST_COLUMNS,
  type PostAction,
  type PostEdit,
  type SocialPost,
} from '@/lib/socialPosts'

export const dynamic = 'force-dynamic'

const ACTIONS: PostAction[] = ['save', 'schedule', 'unschedule', 'reject', 'restore', 'mark_published']

type RouteContext = { params: Promise<{ id: string }> }

/**
 * PATCH { action, edit } — save, schedule (= approve this post for publishing),
 * unschedule, reject, restore or mark_published (posted by hand; nothing is sent). Rules live in planPostUpdate; the Red Flags check runs here
 * again, so a post can only be scheduled with a clean text whatever the browser sent.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonError('מזהה לא תקין', 400)

  let input: { action?: unknown; edit?: unknown }
  try {
    input = await request.json()
  } catch {
    return jsonError('בקשה לא תקינה', 400)
  }
  const action = input.action as PostAction
  if (!ACTIONS.includes(action)) return jsonError('פעולה לא מוכרת', 400)
  const edit = (input.edit && typeof input.edit === 'object' ? input.edit : {}) as PostEdit

  const current = await client.from('social_posts').select(SOCIAL_POST_COLUMNS).eq('id', id).maybeSingle()
  if (current.error) return socialDbError(current.error)
  if (!current.data) return jsonError('הפוסט לא נמצא', 404)
  const post = current.data as SocialPost

  const plan = planPostUpdate(post, action, edit, new Date())
  if (!plan.ok) return jsonError(plan.error, 409)

  // Only update a row still in the status we checked, so a post the publisher just took is left alone.
  const saved = await client
    .from('social_posts')
    .update(plan.update)
    .eq('id', id)
    .eq('status', post.status)
    .select(SOCIAL_POST_COLUMNS)
    .maybeSingle()
  if (saved.error) return socialDbError(saved.error)
  if (!saved.data) return jsonError('הפוסט השתנה בינתיים. רעננו את הדף', 409)

  const [withUrls] = await withImageUrls(client, [saved.data as SocialPost])
  return jsonOk({ ok: true, post: withUrls })
}

/**
 * DELETE → the admin's "דחייה": removes the post and its saved images for good. An automatic
 * draft's key goes to `social_dismissed`, so it is never drafted again. Posts that are being
 * published or were published stay, as the record of what went out.
 */
export async function DELETE(request: Request, context: RouteContext) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonError('מזהה לא תקין', 400)

  const current = await client
    .from('social_posts')
    .select('id, status, image_paths, created_by, dedupe_key, post_type, title')
    .eq('id', id)
    .maybeSingle()
  if (current.error) return socialDbError(current.error)
  if (!current.data) return jsonOk({ ok: true, deleted: id })
  const { status, image_paths: paths, ...row } = current.data as {
    status: string
    image_paths: string[] | null
    created_by: string
    dedupe_key: string
    post_type: string
    title: string
  }
  if (status === 'publishing' || status === 'published') {
    return jsonError('לא ניתן למחוק פוסט שפורסם או שנמצא בפרסום', 409)
  }

  // An automatic draft is remembered first, so the drafter never makes it again.
  if (row.created_by === 'auto') {
    const { error } = await client
      .from('social_dismissed')
      .upsert({ dedupe_key: row.dedupe_key, post_type: row.post_type, title: row.title }, { onConflict: 'dedupe_key' })
    if (error) return socialDbError(error)
  }

  // Only delete a row still in the status we checked, so a post the publisher just took is left alone.
  const removed = await client.from('social_posts').delete().eq('id', id).eq('status', status).select('id')
  if (removed.error) return socialDbError(removed.error)
  if (!removed.data?.length) return jsonError('הפוסט השתנה בינתיים. רעננו את הדף', 409)

  if (paths?.length) {
    const { error } = await client.storage.from('social').remove(paths)
    if (error) console.error('[social] could not remove images of deleted post', id, error.message)
  }
  return jsonOk({ ok: true, deleted: id })
}
