import { jsonError, jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin, socialAdminClient, socialDbError, withImageUrls } from '@/server/socialAuth'
import { committeeSessionInput } from '@/server/socialCommitteeDrafter'
import { retitleCommitteeDraft, type CommitteeDraftInsert } from '@/lib/socialDraftsCommittee'
import { isCommitteeCard } from '@/components/share/committeeCardModel'
import { checkRedFlags } from '@/lib/socialRedFlags'
import { SOCIAL_POST_COLUMNS, type SocialPost } from '@/lib/socialPosts'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

/**
 * PATCH { headline } → a committee draft's image headline, as Amir wrote it. The quote and title
 * checks run again against the session's full transcript and attendance, and the Red Flags with
 * them. The browser then redraws and saves the image. Drafts only: an approved post is unscheduled
 * first, so a changed image is approved again.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonError('מזהה לא תקין', 400)
  const input = (await request.json().catch(() => ({}))) as { headline?: unknown }
  const headline = typeof input.headline === 'string' ? input.headline.trim() : ''
  if (!headline) return jsonError('כותרת ריקה', 400)
  if (headline.length > 200) return jsonError('כותרת ארוכה מדי', 400)

  const current = await client.from('social_posts').select(SOCIAL_POST_COLUMNS).eq('id', id).maybeSingle()
  if (current.error) return socialDbError(current.error)
  if (!current.data) return jsonError('הפוסט לא נמצא', 404)
  const post = current.data as SocialPost
  if (post.status !== 'draft') return jsonError('אפשר לשנות את הכותרת רק בטיוטה. בטלו קודם את התזמון', 409)
  const card = post.visual?.card
  const facts = post.facts as CommitteeDraftInsert['facts'] | null
  if (!isCommitteeCard(card) || !facts?.ai || !facts.sessionId) return jsonError('לפוסט הזה אין כותרת תמונה לשינוי', 400)

  let session
  try {
    session = await committeeSessionInput(facts.sessionId)
  } catch (error) {
    console.error('[social] headline: session failed', error)
    return jsonError('טעינת הפרוטוקול נכשלה', 500)
  }
  if (!session) return jsonError('הישיבה לא נמצאה', 404)

  const next = retitleCommitteeDraft(facts, card, headline, session)
  const saved = await client
    .from('social_posts')
    .update({
      facts: next.facts,
      visual: { ...post.visual, card: next.card },
      red_flags: checkRedFlags(post.body, { platform: post.platform, facts: next.facts }),
    })
    .eq('id', id)
    .eq('status', 'draft')
    .select(SOCIAL_POST_COLUMNS)
    .maybeSingle()
  if (saved.error) return socialDbError(saved.error)
  if (!saved.data) return jsonError('הפוסט השתנה בינתיים. רעננו את הדף', 409)
  const [withUrls] = await withImageUrls(client, [saved.data as SocialPost])
  return jsonOk({ ok: true, post: withUrls })
}
