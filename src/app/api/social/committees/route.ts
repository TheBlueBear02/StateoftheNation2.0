import { jsonError, jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin } from '@/server/socialAuth'
import { listCommitteeSessions, listDraftableCommittees } from '@/server/socialCommitteeDrafter'

export const dynamic = 'force-dynamic'

/**
 * For the admin's committee summary picker. Same password as the rest of /api/social.
 * GET → committees of the current Knesset that have ready protocols, latest first.
 * GET ?committee=ID → that committee's sessions with a ready protocol, newest first.
 */
export async function GET(request: Request) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  const committee = new URL(request.url).searchParams.get('committee')
  try {
    if (committee == null) return jsonOk({ ok: true, committees: await listDraftableCommittees() })
    const committeeId = Number(committee)
    if (!Number.isInteger(committeeId) || committeeId <= 0) return jsonError('ועדה לא תקינה', 400)
    return jsonOk({ ok: true, sessions: await listCommitteeSessions(committeeId) })
  } catch (error) {
    console.error('[social] committees failed', error)
    return jsonError('טעינת הוועדות נכשלה', 500)
  }
}
