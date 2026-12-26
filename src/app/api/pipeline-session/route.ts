import { NextResponse } from 'next/server'
import {
  createPipelineSessionToken,
  delay,
  hasValidPipelineSession,
  PIPELINE_AUTH_FAILURE_DELAY_MS,
  pipelinePasswordMatches,
  pipelineSecretState,
  pipelineSessionClearCookie,
  pipelineSessionSetCookie,
} from '@/server/pipelineSession'

/**
 * Login for /admin, /piplines and the pipeline /edit pages.
 * GET: is this browser signed in. POST {password}: sign in (sets an httpOnly cookie).
 * DELETE: sign out. Works whether or not ENABLE_PIPELINE_API is on.
 */

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  const state = pipelineSecretState()
  return NextResponse.json(
    {
      ok: true,
      configured: state.ok,
      error: state.ok ? null : state.error,
      unlocked: state.ok && hasValidPipelineSession(request),
    },
    { headers: NO_STORE },
  )
}

export async function POST(request: Request) {
  const state = pipelineSecretState()
  if (!state.ok) {
    return NextResponse.json({ ok: false, error: state.error }, { status: 503, headers: NO_STORE })
  }

  let password = ''
  try {
    const body = (await request.json()) as { password?: unknown }
    if (typeof body.password === 'string') password = body.password
  } catch {
    // empty or invalid body: treated as a wrong password
  }

  if (!pipelinePasswordMatches(password, state.secret)) {
    await delay(PIPELINE_AUTH_FAILURE_DELAY_MS)
    return NextResponse.json(
      { ok: false, error: 'סיסמה שגויה' },
      { status: 401, headers: NO_STORE },
    )
  }

  const response = NextResponse.json({ ok: true }, { headers: NO_STORE })
  response.headers.append('Set-Cookie', pipelineSessionSetCookie(createPipelineSessionToken(state.secret)))
  return response
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE })
  response.headers.append('Set-Cookie', pipelineSessionClearCookie())
  return response
}
