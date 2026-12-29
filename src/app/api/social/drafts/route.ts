import { jsonError, jsonOk } from '@/server/apiCommon'
import {
  draftForIndex,
  INDEX_DRAFT_TYPES,
  listDraftableIndexes,
  listDraftableOffices,
  runSocialDrafter,
  type IndexDraftType,
} from '@/server/socialDrafter'
import { authorizeSocialAdmin, socialAdminClient, socialDbError } from '@/server/socialAuth'
import { draftForSession } from '@/server/socialCommitteeDrafter'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function dbFailure(error: unknown, fallback: string): Response {
  console.error('[social] drafts failed', error)
  const e = error as { code?: string; message?: string }
  if (e && typeof e === 'object' && ('code' in e || 'message' in e)) return socialDbError(e)
  return jsonError(fallback, 500)
}

/**
 * GET → the offices that have indexes (fast: no data points), for the admin's index picker.
 * GET ?office=ID → that office's charted indexes, loaded when the office is picked.
 */
export async function GET(request: Request) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const office = new URL(request.url).searchParams.get('office')
  try {
    if (office == null) return jsonOk({ ok: true, offices: await listDraftableOffices() })
    const officeId = Number(office)
    if (!Number.isInteger(officeId) || officeId <= 0) return jsonError('משרד לא תקין', 400)
    return jsonOk({ ok: true, indexes: await listDraftableIndexes(officeId) })
  } catch (error) {
    return dbFailure(error, 'טעינת המדדים נכשלה')
  }
}

/**
 * POST → runs the drafter once: new office index values from recent site updates become drafts.
 * POST { indexId, type, officeId? } → one draft for that index, made by hand: type office_index_update
 * (latest value, the default), office_index_eras (minister eras comparison, averages) or
 * office_index_era_ends (the value at the end of each minister's term).
 * POST { sessionId, type: knesset_committee_summary } → one committee summary draft for that session.
 * Same password as the rest of /api/social (header X-Social-Admin-Secret). Never publishes.
 */
export async function POST(request: Request) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const client = socialAdminClient()
  if (!client) return jsonError('חסר SUPABASE_SERVICE_KEY בשרת', 503)

  const input = (await request.json().catch(() => ({}))) as {
    indexId?: unknown
    type?: unknown
    officeId?: unknown
    sessionId?: unknown
  }
  if (input.sessionId !== undefined) {
    const sessionId = Number(input.sessionId)
    if (!Number.isInteger(sessionId) || sessionId <= 0) return jsonError('ישיבה לא תקינה', 400)
    if (input.type !== undefined && input.type !== 'knesset_committee_summary') return jsonError('סוג פוסט לא מוכר', 400)
    try {
      const result = await draftForSession(client, sessionId)
      if (!result.ok) return jsonError(result.error, result.status)
      return jsonOk({ ok: true, post: result.post })
    } catch (error) {
      return dbFailure(error, 'יצירת הטיוטה נכשלה')
    }
  }
  if (input.indexId !== undefined) {
    const indexId = Number(input.indexId)
    if (!Number.isInteger(indexId) || indexId <= 0) return jsonError('מדד לא תקין', 400)
    const type = (input.type ?? 'office_index_update') as IndexDraftType
    if (!INDEX_DRAFT_TYPES.includes(type)) return jsonError('סוג פוסט לא מוכר', 400)
    try {
      const officeId = Number(input.officeId)
      const result = await draftForIndex(client, indexId, {
        type,
        officeId: Number.isInteger(officeId) && officeId > 0 ? officeId : undefined,
      })
      if (!result.ok) return jsonError(result.error, result.status)
      return jsonOk({ ok: true, post: result.post })
    } catch (error) {
      return dbFailure(error, 'יצירת הטיוטה נכשלה')
    }
  }

  try {
    return jsonOk({ ok: true, ...(await runSocialDrafter(client)) })
  } catch (error) {
    return dbFailure(error, 'הרצת הטיוטות נכשלה')
  }
}
