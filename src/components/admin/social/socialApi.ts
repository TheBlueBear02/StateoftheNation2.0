/** Browser side of /api/social. The password lives in sessionStorage and is checked by the server. */

import type { PostAction, PostEdit, SocialPost } from '@/lib/socialPosts'
import type { SocialPlatform } from '@/lib/socialRedFlags'

const STORAGE_KEY = 'social-admin-secret'

export function readSocialSecret(): string {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function storeSocialSecret(secret: string) {
  sessionStorage.setItem(STORAGE_KEY, secret)
}

export function clearSocialSecret() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

async function call<T>(path: string, init: RequestInit & { secret?: string } = {}): Promise<ApiResult<T>> {
  const { secret = readSocialSecret(), ...rest } = init
  let response: Response
  try {
    response = await fetch(path, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        'X-Social-Admin-Secret': secret,
        ...(rest.headers ?? {}),
      },
      cache: 'no-store',
    })
  } catch {
    return { ok: false, status: 0, error: 'אין חיבור לשרת' }
  }
  let body: { ok?: boolean; error?: string } & Record<string, unknown> = {}
  try {
    body = await response.json()
  } catch {
    // keep empty
  }
  if (!response.ok || !body.ok) {
    return { ok: false, status: response.status, error: body.error || `שגיאה ${response.status}` }
  }
  return { ok: true, data: body as T }
}

export function verifySocialSecret(secret: string) {
  return call<{ ok: true }>('/api/social/verify', { method: 'POST', secret })
}

export async function fetchPosts(from: string, to: string): Promise<ApiResult<SocialPost[]>> {
  const params = new URLSearchParams({ from, to })
  const result = await call<{ posts: SocialPost[] }>(`/api/social/posts?${params}`)
  return result.ok ? { ok: true, data: result.data.posts } : result
}

export async function createPost(input: {
  title: string
  body?: string
  platform?: SocialPlatform
  scheduled_at?: string | null
}): Promise<ApiResult<SocialPost>> {
  const result = await call<{ post: SocialPost }>('/api/social/posts', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return result.ok ? { ok: true, data: result.data.post } : result
}

export async function updatePost(id: number, action: PostAction, edit: PostEdit = {}): Promise<ApiResult<SocialPost>> {
  const result = await call<{ post: SocialPost }>(`/api/social/posts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ action, edit }),
  })
  return result.ok ? { ok: true, data: result.data.post } : result
}

export type DrafterRun = {
  updates: number
  created: number
  existing: number
  dismissed: number
  skipped: Array<{ name: string; reason: string }>
  titles: string[]
  posts: SocialPost[]
}

/** Runs the drafter once: new office index values become drafts in the tray. */
export function runDrafter(): Promise<ApiResult<DrafterRun>> {
  return call<DrafterRun>('/api/social/drafts', { method: 'POST' })
}

/** Saves a post's card image (PNG) and returns the post with its new image URL. */
export async function uploadPostImage(id: number, png: Blob): Promise<ApiResult<SocialPost>> {
  let response: Response
  try {
    response = await fetch(`/api/social/posts/${id}/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', 'X-Social-Admin-Secret': readSocialSecret() },
      body: png,
      cache: 'no-store',
    })
  } catch {
    return { ok: false, status: 0, error: 'אין חיבור לשרת' }
  }
  const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; post?: SocialPost }
  if (!response.ok || !body.ok || !body.post) {
    return { ok: false, status: response.status, error: body.error || `שגיאה ${response.status}` }
  }
  return { ok: true, data: body.post }
}

export type DraftableOffice = { id: number; name: string }
export type DraftableIndex = { id: number; name: string; title: string; period: string }

/** The offices that have indexes, for the picker's first list (no data points: fast). */
export async function fetchDraftableOffices(): Promise<ApiResult<DraftableOffice[]>> {
  const result = await call<{ offices: DraftableOffice[] }>('/api/social/drafts')
  return result.ok ? { ok: true, data: result.data.offices } : result
}

/** One office's charted indexes, loaded once the office is picked. */
export async function fetchDraftableIndexes(officeId: number): Promise<ApiResult<DraftableIndex[]>> {
  const result = await call<{ indexes: DraftableIndex[] }>(`/api/social/drafts?office=${officeId}`)
  return result.ok ? { ok: true, data: result.data.indexes } : result
}

export type DraftableCommittee = { id: number; name: string; sessions: number; latest: string | null }
export type DraftableSession = { id: number; date: string; title: string }

/** Committees of the current Knesset with ready protocols, for the committee summary picker. */
export async function fetchDraftableCommittees(): Promise<ApiResult<DraftableCommittee[]>> {
  const result = await call<{ committees: DraftableCommittee[] }>('/api/social/committees')
  return result.ok ? { ok: true, data: result.data.committees } : result
}

/** One committee's sessions with a ready protocol, newest first. */
export async function fetchCommitteeSessions(committeeId: number): Promise<ApiResult<DraftableSession[]>> {
  const result = await call<{ sessions: DraftableSession[] }>(`/api/social/committees?committee=${committeeId}`)
  return result.ok ? { ok: true, data: result.data.sessions } : result
}

/** A committee summary draft for one session. */
export async function draftFromSession(sessionId: number): Promise<ApiResult<SocialPost>> {
  const result = await call<{ post: SocialPost }>('/api/social/drafts', {
    method: 'POST',
    body: JSON.stringify({ sessionId, type: 'knesset_committee_summary' }),
  })
  return result.ok ? { ok: true, data: result.data.post } : result
}

/** One draft for an index from its latest value on the site (text and card as the drafter's). */
export async function draftFromIndex(
  indexId: number,
  type: string,
  officeId?: number,
): Promise<ApiResult<SocialPost>> {
  const result = await call<{ post: SocialPost }>('/api/social/drafts', {
    method: 'POST',
    body: JSON.stringify({ indexId, type, officeId }),
  })
  return result.ok ? { ok: true, data: result.data.post } : result
}

/** Deletes a post and its saved images ("דחייה"). */
export async function deletePost(id: number): Promise<ApiResult<{ deleted: number }>> {
  return call<{ ok: true; deleted: number }>(`/api/social/posts/${id}`, { method: 'DELETE' })
}

/** Deletes every draft that was not approved, with its images; returns the ids deleted. */
export async function deleteAllDrafts(): Promise<ApiResult<{ deleted: number[] }>> {
  return call<{ ok: true; deleted: number[] }>('/api/social/posts?status=draft', { method: 'DELETE' })
}

/** A committee draft's image headline; the server checks its quote again. Redraw the image after. */
export async function updateHeadline(id: number, headline: string): Promise<ApiResult<SocialPost>> {
  const result = await call<{ post: SocialPost }>(`/api/social/posts/${id}/headline`, {
    method: 'PATCH',
    body: JSON.stringify({ headline }),
  })
  return result.ok ? { ok: true, data: result.data.post } : result
}
