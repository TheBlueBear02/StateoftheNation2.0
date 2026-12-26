import type { NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabaseServer'
import { jsonError, jsonOk } from '@/server/apiCommon'
import { getCommitteeSessionSummary } from '@/server/committeeSessionSummary'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  let body: {
    sessionId?: unknown
    committeeName?: unknown
    agenda?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return jsonError('גוף בקשה לא תקין', 400)
  }

  const sessionId =
    typeof body.sessionId === 'number'
      ? body.sessionId
      : typeof body.sessionId === 'string'
        ? Number(body.sessionId)
        : NaN
  if (!Number.isInteger(sessionId) || sessionId < 1) {
    return jsonError('מזהה ישיבה לא תקין', 400)
  }

  const committeeName =
    typeof body.committeeName === 'string' ? body.committeeName.trim() : ''
  const agendaFromClient =
    typeof body.agenda === 'string' ? body.agenda.trim() : ''

  const supabase = createServerSupabaseClient()
  if (!supabase) {
    return jsonError('Supabase אינו מוגדר בשרת', 503)
  }

  const result = await getCommitteeSessionSummary(supabase, sessionId, {
    committeeName,
    agenda: agendaFromClient,
  })
  if (!result.ok) {
    return jsonError(result.error, result.status)
  }
  const { ok: _ok, ...rest } = result
  return jsonOk({ ok: true, ...rest })
}
