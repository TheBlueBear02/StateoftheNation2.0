import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  authorizePipelineRequest,
  createPipelineSessionToken,
  hasValidPipelineSession,
  PIPELINE_SECRET_MISSING_ERROR,
  PIPELINE_SECRET_TOO_SHORT_ERROR,
  PIPELINE_SESSION_COOKIE,
  PIPELINE_SESSION_MAX_AGE_SECONDS,
  pipelinePasswordMatches,
  pipelineSecretState,
  pipelineSessionClearCookie,
  pipelineSessionSetCookie,
  readCookie,
  readServerPipelineEditSecret,
  verifyPipelineSessionToken,
} from './pipelineSession.ts'

const SECRET = 'a-long-server-only-secret-123'
const NOW = 1_800_000_000_000
const prodEnv = { NODE_ENV: 'production', PIPELINE_EDIT_SECRET: SECRET } as NodeJS.ProcessEnv

function requestWithCookie(cookie?: string): Request {
  return new Request('http://localhost/api/office-kpis/status', {
    headers: cookie === undefined ? {} : { cookie },
  })
}

describe('pipeline secret config', () => {
  it('ignores NEXT_PUBLIC names and prefers PIPELINE_EDIT_SECRET', () => {
    assert.equal(
      readServerPipelineEditSecret({
        NEXT_PUBLIC_PIPELINE_EDIT_SECRET: 'public',
        NEXT_PUBLIC_ELECTIONS_EDIT_SECRET: 'public',
      } as NodeJS.ProcessEnv),
      '',
    )
    assert.equal(
      readServerPipelineEditSecret({
        PIPELINE_EDIT_SECRET: ' pipe ',
        ELECTIONS_EDIT_SECRET: 'elec',
      } as NodeJS.ProcessEnv),
      'pipe',
    )
    assert.equal(
      readServerPipelineEditSecret({ VITE_ELECTIONS_EDIT_SECRET: 'legacy' } as NodeJS.ProcessEnv),
      'legacy',
    )
  })

  it('refuses a missing secret, and a short one outside development', () => {
    assert.deepEqual(pipelineSecretState({ NODE_ENV: 'production' } as NodeJS.ProcessEnv), {
      ok: false,
      status: 503,
      error: PIPELINE_SECRET_MISSING_ERROR,
    })
    assert.deepEqual(
      pipelineSecretState({ NODE_ENV: 'production', PIPELINE_EDIT_SECRET: 'abcd' } as NodeJS.ProcessEnv),
      { ok: false, status: 503, error: PIPELINE_SECRET_TOO_SHORT_ERROR },
    )
    assert.deepEqual(
      pipelineSecretState({ NODE_ENV: 'development', PIPELINE_EDIT_SECRET: 'abcd' } as NodeJS.ProcessEnv),
      { ok: true, secret: 'abcd' },
    )
    assert.deepEqual(pipelineSecretState(prodEnv), { ok: true, secret: SECRET })
  })

  it('compares the typed password with the secret', () => {
    assert.equal(pipelinePasswordMatches(SECRET, SECRET), true)
    assert.equal(pipelinePasswordMatches(` ${SECRET} `, SECRET), true)
    assert.equal(pipelinePasswordMatches('wrong', SECRET), false)
    assert.equal(pipelinePasswordMatches('', ''), false)
    assert.equal(pipelinePasswordMatches('x'.repeat(513), 'x'.repeat(513)), false)
  })
})

describe('pipeline session token', () => {
  it('accepts a fresh token signed with the secret', () => {
    const token = createPipelineSessionToken(SECRET, NOW)
    assert.equal(verifyPipelineSessionToken(token, SECRET, NOW + 1000), true)
  })

  it('rejects an expired token', () => {
    const token = createPipelineSessionToken(SECRET, NOW)
    const after = NOW + PIPELINE_SESSION_MAX_AGE_SECONDS * 1000 + 1
    assert.equal(verifyPipelineSessionToken(token, SECRET, after), false)
  })

  it('rejects a token signed with another secret (secret rotated)', () => {
    const token = createPipelineSessionToken('another-long-secret-value', NOW)
    assert.equal(verifyPipelineSessionToken(token, SECRET, NOW), false)
  })

  it('rejects tampered, extended and malformed tokens', () => {
    const token = createPipelineSessionToken(SECRET, NOW)
    const [expires, signature] = token.split('.')
    assert.equal(verifyPipelineSessionToken(`${Number(expires) + 1000}.${signature}`, SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken(`${expires}.${signature}x`, SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken(`${expires}.`, SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken(signature, SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken('', SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken(null, SECRET, NOW), false)
    assert.equal(verifyPipelineSessionToken(token, '', NOW), false)
    // Signed correctly but claims to last longer than one session.
    const farToken = createPipelineSessionToken(SECRET, NOW + 7 * 24 * 3600 * 1000)
    assert.equal(verifyPipelineSessionToken(farToken, SECRET, NOW), false)
  })
})

describe('pipeline session cookie', () => {
  it('reads the cookie among others', () => {
    const request = requestWithCookie(`a=1; ${PIPELINE_SESSION_COOKIE}=abc.def; b=2`)
    assert.equal(readCookie(request, PIPELINE_SESSION_COOKIE), 'abc.def')
    assert.equal(readCookie(requestWithCookie('a=1'), PIPELINE_SESSION_COOKIE), null)
    assert.equal(readCookie(requestWithCookie(), PIPELINE_SESSION_COOKIE), null)
  })

  it('sets an httpOnly, Secure, SameSite=Strict cookie in production', () => {
    const header = pipelineSessionSetCookie('tok', prodEnv)
    assert.match(header, new RegExp(`^${PIPELINE_SESSION_COOKIE}=tok;`))
    assert.match(header, /HttpOnly/)
    assert.match(header, /Secure/)
    assert.match(header, /SameSite=Strict/)
    assert.match(header, /Path=\/api/)
    assert.match(header, new RegExp(`Max-Age=${PIPELINE_SESSION_MAX_AGE_SECONDS}`))
    assert.match(pipelineSessionClearCookie(prodEnv), /Max-Age=0/)
  })

  it('leaves out Secure in development so plain-http dev works', () => {
    const header = pipelineSessionSetCookie('tok', { NODE_ENV: 'development' } as NodeJS.ProcessEnv)
    assert.doesNotMatch(header, /Secure/)
    assert.match(header, /HttpOnly/)
  })

  it('hasValidPipelineSession checks the cookie against the secret', () => {
    const token = createPipelineSessionToken(SECRET, NOW)
    const cookie = `${PIPELINE_SESSION_COOKIE}=${token}`
    assert.equal(hasValidPipelineSession(requestWithCookie(cookie), prodEnv, NOW), true)
    assert.equal(hasValidPipelineSession(requestWithCookie(), prodEnv, NOW), false)
    const shortEnv = { NODE_ENV: 'production', PIPELINE_EDIT_SECRET: 'abcd' } as NodeJS.ProcessEnv
    const shortCookie = `${PIPELINE_SESSION_COOKIE}=${createPipelineSessionToken('abcd', NOW)}`
    assert.equal(hasValidPipelineSession(requestWithCookie(shortCookie), shortEnv, NOW), false)
  })
})

describe('authorizePipelineRequest', () => {
  it('allows a request with a valid session cookie', async () => {
    const token = createPipelineSessionToken(SECRET, NOW)
    const result = await authorizePipelineRequest(
      requestWithCookie(`${PIPELINE_SESSION_COOKIE}=${token}`),
      { env: prodEnv, now: NOW, delayMs: 0 },
    )
    assert.deepEqual(result, { ok: true })
  })

  it('returns 401 without a cookie, even with the old password header', async () => {
    const request = new Request('http://localhost/api/office-kpis/status', {
      headers: {
        'x-pipeline-edit-secret': SECRET,
        'x-knesset-edit-secret': SECRET,
        'x-social-admin-secret': SECRET,
      },
    })
    const result = await authorizePipelineRequest(request, { env: prodEnv, now: NOW, delayMs: 0 })
    assert.equal(result.ok, false)
    assert.equal(!result.ok && result.status, 401)
  })

  it('returns 503 when no secret is configured', async () => {
    const result = await authorizePipelineRequest(requestWithCookie(), {
      env: { NODE_ENV: 'production' } as NodeJS.ProcessEnv,
      now: NOW,
      delayMs: 0,
    })
    assert.deepEqual(result, { ok: false, status: 503, error: PIPELINE_SECRET_MISSING_ERROR })
  })
})
