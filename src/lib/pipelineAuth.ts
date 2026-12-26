/**
 * Shared login for /admin, /piplines and all pipeline /edit pages.
 * The password is checked on the server (/api/pipeline-session), which sets an
 * httpOnly cookie that the admin APIs accept. Nothing secret lives in the browser.
 */

export type PipelineSessionStatus =
  | { ok: true; configured: boolean; unlocked: boolean; error: string | null }
  | { ok: false; error: string }

const SESSION_URL = '/api/pipeline-session'

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown }
    if (typeof body.error === 'string' && body.error) return body.error
  } catch {
    // keep the fallback
  }
  return fallback
}

export async function fetchPipelineSession(): Promise<PipelineSessionStatus> {
  try {
    const response = await fetch(SESSION_URL, { cache: 'no-store' })
    if (!response.ok) {
      return { ok: false, error: await readError(response, 'לא ניתן לבדוק את הגישה') }
    }
    const body = (await response.json()) as {
      configured?: boolean
      unlocked?: boolean
      error?: string | null
    }
    return {
      ok: true,
      configured: Boolean(body.configured),
      unlocked: Boolean(body.unlocked),
      error: body.error ?? null,
    }
  } catch {
    return { ok: false, error: 'אין חיבור לשרת' }
  }
}

export async function loginPipeline(
  password: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  try {
    const response = await fetch(SESSION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      cache: 'no-store',
    })
    if (response.ok) return { ok: true }
    return {
      ok: false,
      status: response.status,
      error: await readError(response, response.status === 401 ? 'סיסמה שגויה' : 'הכניסה נכשלה'),
    }
  } catch {
    return { ok: false, status: 0, error: 'אין חיבור לשרת' }
  }
}

export async function logoutPipeline(): Promise<void> {
  try {
    await fetch(SESSION_URL, { method: 'DELETE', cache: 'no-store' })
  } catch {
    // ignore
  }
}
