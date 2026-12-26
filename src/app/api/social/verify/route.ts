import { jsonOk } from '@/server/apiCommon'
import { authorizeSocialAdmin } from '@/server/socialAuth'

/** Checks the /admin/social password on the server. */
export async function POST(request: Request) {
  const denied = await authorizeSocialAdmin(request)
  if (denied) return denied
  return jsonOk({ ok: true })
}
