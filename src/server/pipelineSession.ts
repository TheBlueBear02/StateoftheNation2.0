import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Server-side login for every /admin page, /piplines and all /edit pages: one password, one
 * session. The Knesset and social APIs accept the same cookie.
 *
 * The password is compared here, never in the browser. A correct password gets an
 * httpOnly cookie holding a signed expiry time; the admin APIs accept that cookie.
 * NEXT_PUBLIC_* names are absent on purpose, and env[name] is read dynamically,
 * so Next.js never inlines the secret into the client bundle.
 */
const SERVER_SECRET_ENV_NAMES = [
  'PIPELINE_EDIT_SECRET',
  'ELECTIONS_EDIT_SECRET',
  'VITE_ELECTIONS_EDIT_SECRET',
  'KNESSET_EDIT_SECRET',
  'VITE_KNESSET_EDIT_SECRET',
] as const

export const PIPELINE_SESSION_COOKIE = 'sotn_pipeline_session'

/** The cookie only needs to reach the API routes. */
export const PIPELINE_SESSION_COOKIE_PATH = '/api'

export const PIPELINE_SESSION_MAX_AGE_SECONDS = 12 * 60 * 60

/** Outside development the secret must be at least this long (the old short one was public). */
export const PIPELINE_SECRET_MIN_PRODUCTION_LENGTH = 16

export const PIPELINE_AUTH_FAILURE_DELAY_MS = 500

export const PIPELINE_SECRET_MISSING_ERROR = 'חסר PIPELINE_EDIT_SECRET בשרת'

export const PIPELINE_SECRET_TOO_SHORT_ERROR = `PIPELINE_EDIT_SECRET בשרת קצר מדי (לפחות ${PIPELINE_SECRET_MIN_PRODUCTION_LENGTH} תווים)`

export const PIPELINE_UNAUTHORIZED_ERROR = 'אין הרשאה לערוך'

type Env = NodeJS.ProcessEnv

function isDevelopment(env: Env): boolean {
  return env['NODE_ENV'] === 'development'
}

export function readServerPipelineEditSecret(env: Env = process.env): string {
  for (const name of SERVER_SECRET_ENV_NAMES) {
    const value = env[name]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return ''
}

export type PipelineSecretState =
  | { ok: true; secret: string }
  | { ok: false; status: 503; error: string }

/** The configured secret, or why logins are refused. */
export function pipelineSecretState(env: Env = process.env): PipelineSecretState {
  const secret = readServerPipelineEditSecret(env)
  if (!secret) {
    return { ok: false, status: 503, error: PIPELINE_SECRET_MISSING_ERROR }
  }
  if (!isDevelopment(env) && secret.length < PIPELINE_SECRET_MIN_PRODUCTION_LENGTH) {
    return { ok: false, status: 503, error: PIPELINE_SECRET_TOO_SHORT_ERROR }
  }
  return { ok: true, secret }
}

function sign(expiresAt: number, secret: string): string {
  return createHmac('sha256', secret)
    .update(`pipeline-session:${expiresAt}`, 'utf8')
    .digest('base64url')
}

/** `<expiry ms>.<HMAC>`: changing the secret signs everyone out. */
export function createPipelineSessionToken(
  secret: string,
  now: number = Date.now(),
): string {
  const expiresAt = now + PIPELINE_SESSION_MAX_AGE_SECONDS * 1000
  return `${expiresAt}.${sign(expiresAt, secret)}`
}

export function verifyPipelineSessionToken(
  token: string | null | undefined,
  secret: string,
  now: number = Date.now(),
): boolean {
  if (!token || !secret || token.length > 200) return false
  const dot = token.indexOf('.')
  if (dot <= 0) return false
  const expiresPart = token.slice(0, dot)
  if (!/^\d{1,16}$/.test(expiresPart)) return false
  const expiresAt = Number(expiresPart)
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return false
  // A token that claims to last longer than one session was not made here.
  if (expiresAt > now + PIPELINE_SESSION_MAX_AGE_SECONDS * 1000) return false

  const provided = Buffer.from(token.slice(dot + 1), 'utf8')
  const expected = Buffer.from(sign(expiresAt, secret), 'utf8')
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    if (part.slice(0, eq).trim() !== name) continue
    const raw = part.slice(eq + 1).trim()
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return null
}

export function hasValidPipelineSession(
  request: Request,
  env: Env = process.env,
  now: number = Date.now(),
): boolean {
  const state = pipelineSecretState(env)
  if (!state.ok) return false
  return verifyPipelineSessionToken(
    readCookie(request, PIPELINE_SESSION_COOKIE),
    state.secret,
    now,
  )
}

const MAX_PASSWORD_CHARS = 512

/** SHA-256 digests have a fixed length, so timingSafeEqual does not throw on different lengths. */
export function pipelinePasswordMatches(password: string, secret: string): boolean {
  const provided = password.trim()
  if (!secret || provided.length > MAX_PASSWORD_CHARS || secret.length > MAX_PASSWORD_CHARS) {
    return false
  }
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest()
  return timingSafeEqual(digest(provided), digest(secret))
}

function cookieAttributes(env: Env, maxAge: number): string {
  const parts = [
    `Path=${PIPELINE_SESSION_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ]
  // Plain-http dev (localhost or a phone on the LAN) cannot store Secure cookies everywhere.
  if (!isDevelopment(env)) parts.push('Secure')
  return parts.join('; ')
}

export function pipelineSessionSetCookie(token: string, env: Env = process.env): string {
  return `${PIPELINE_SESSION_COOKIE}=${token}; ${cookieAttributes(env, PIPELINE_SESSION_MAX_AGE_SECONDS)}`
}

export function pipelineSessionClearCookie(env: Env = process.env): string {
  return `${PIPELINE_SESSION_COOKIE}=; ${cookieAttributes(env, 0)}`
}

export function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export type PipelineAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string }

/** Check for the admin APIs: a valid session cookie, nothing else. */
export async function authorizePipelineRequest(
  request: Request,
  options?: { env?: Env; now?: number; delayMs?: number },
): Promise<PipelineAuthResult> {
  const env = options?.env ?? process.env
  const state = pipelineSecretState(env)
  if (!state.ok) return state
  const token = readCookie(request, PIPELINE_SESSION_COOKIE)
  if (!verifyPipelineSessionToken(token, state.secret, options?.now ?? Date.now())) {
    await delay(options?.delayMs ?? PIPELINE_AUTH_FAILURE_DELAY_MS)
    return { ok: false, status: 401, error: PIPELINE_UNAUTHORIZED_ERROR }
  }
  return { ok: true }
}
