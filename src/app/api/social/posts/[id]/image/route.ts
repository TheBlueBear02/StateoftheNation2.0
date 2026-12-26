import { jsonError, jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin, socialAdminClient, socialDbError, withImageUrls } from '@/server/socialAuth'
import { SOCIAL_POST_COLUMNS, type SocialPost } from '@/lib/socialPosts'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

const MAX_BYTES = 5 * 1024 * 1024
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47]

/**
 * POST image/png → saves the post's card image as posts/<id>/<platform>.png in the private
 * "social" bucket and puts it on the post. The admin page draws the card from the draft's stored
 * card data and sends the PNG here. Published posts keep the image they went out with.
 */
export async function POST(request: Request, context: RouteContext) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonError('מזהה לא תקין', 400)

  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return jsonError('גודל התמונה לא תקין', 400)
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return jsonError('התמונה חייבת להיות PNG', 400)

  const { data: post, error: readError } = await client
    .from('social_posts')
    .select('id, status, platform')
    .eq('id', id)
    .maybeSingle()
  if (readError) return socialDbError(readError)
  if (!post) return jsonError('הפוסט לא נמצא', 404)
  if (['publishing', 'published'].includes(post.status)) {
    return jsonError('לא ניתן להחליף תמונה של פוסט שפורסם', 409)
  }

  const path = `posts/${id}/${post.platform}.png`
  const { error: uploadError } = await client.storage
    .from('social')
    .upload(path, bytes, { contentType: 'image/png', upsert: true })
  if (uploadError) {
    const missing = /bucket.*not.*found/i.test(uploadError.message)
    return jsonError(
      missing ? 'חסר ה־bucket "social" ב־Supabase Storage (בקובץ schema_social_posts.sql)' : uploadError.message,
      missing ? 503 : 500,
    )
  }

  const { data: saved, error: updateError } = await client
    .from('social_posts')
    .update({ image_paths: [path] })
    .eq('id', id)
    .select(SOCIAL_POST_COLUMNS)
    .single()
  if (updateError) return socialDbError(updateError)
  const [withUrls] = await withImageUrls(client, [saved as SocialPost])
  return jsonOk({ ok: true, post: withUrls })
}
