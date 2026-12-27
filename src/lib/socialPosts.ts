/**
 * social_posts rows and the status changes the admin may make.
 * Pure functions: the /api/social routes apply them, the calendar uses them to pick buttons.
 */

import { checkRedFlags, type RedFlagResult, type SocialPlatform } from './socialRedFlags.ts'

export type SocialPostStatus =
  | 'draft'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'rejected'

export type SocialPost = {
  id: number
  post_type: string
  platform: SocialPlatform
  status: SocialPostStatus
  title: string
  body: string
  facts: unknown
  visual: Record<string, unknown> | null
  image_paths: string[]
  red_flags: RedFlagResult | null
  source_update_id: number | null
  scheduled_at: string | null
  approved_at: string | null
  published_at: string | null
  external_url: string | null
  error: string | null
  notes: string | null
  created_by: 'auto' | 'manual'
  created_at: string
  updated_at: string
  /** Signed URLs for image_paths, added by the API. */
  image_urls?: string[]
}

export const SOCIAL_POST_COLUMNS =
  'id, post_type, platform, status, title, body, facts, visual, image_paths, red_flags, source_update_id, scheduled_at, approved_at, published_at, external_url, error, notes, created_by, created_at, updated_at'

export const STATUS_LABELS: Record<SocialPostStatus, string> = {
  draft: 'טיוטה',
  scheduled: 'מתוזמן',
  publishing: 'בפרסום',
  published: 'פורסם',
  failed: 'נכשל',
  rejected: 'נדחה',
}

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  x: 'X',
  instagram: 'אינסטגרם',
  facebook: 'פייסבוק',
}

export const PLATFORMS: SocialPlatform[] = ['x', 'instagram', 'facebook']

export type PostAction = 'save' | 'schedule' | 'unschedule' | 'reject' | 'restore' | 'mark_published'

export type PostEdit = {
  title?: string
  body?: string
  platform?: SocialPlatform
  scheduled_at?: string | null
  notes?: string | null
  /** The post's address on the platform, when it is marked as published by hand. */
  external_url?: string | null
}

/** Which actions a post in this status allows. Published and in-flight posts are frozen. */
export function allowedActions(status: SocialPostStatus): PostAction[] {
  switch (status) {
    case 'draft':
      return ['save', 'schedule', 'mark_published', 'reject']
    case 'scheduled':
      return ['save', 'schedule', 'unschedule', 'mark_published', 'reject']
    case 'failed':
      return ['save', 'schedule', 'unschedule', 'mark_published', 'reject']
    case 'rejected':
      return ['restore']
    default:
      return []
  }
}

function cleanEdit(edit: PostEdit): PostEdit | string {
  const out: PostEdit = {}
  if (edit.title !== undefined) {
    const title = String(edit.title).trim()
    if (!title) return 'חסרה כותרת פנימית'
    out.title = title.slice(0, 200)
  }
  if (edit.body !== undefined) out.body = String(edit.body)
  if (edit.platform !== undefined) {
    if (!['x', 'instagram', 'facebook'].includes(edit.platform)) return 'פלטפורמה לא מוכרת'
    out.platform = edit.platform
  }
  if (edit.scheduled_at !== undefined) {
    if (edit.scheduled_at === null || edit.scheduled_at === '') out.scheduled_at = null
    else {
      const when = new Date(edit.scheduled_at)
      if (Number.isNaN(when.getTime())) return 'מועד לא תקין'
      out.scheduled_at = when.toISOString()
    }
  }
  if (edit.external_url !== undefined) {
    const raw = String(edit.external_url ?? '').trim()
    if (!raw) out.external_url = null
    else {
      const url = URL.canParse(raw) ? new URL(raw) : null
      if (url?.protocol !== 'https:') return 'הקישור לפוסט צריך להתחיל ב https://'
      out.external_url = url.href
    }
  }
  if (edit.notes !== undefined) out.notes = edit.notes ? String(edit.notes) : null
  return out
}

export type PostUpdate = Partial<
  Pick<SocialPost, 'title' | 'body' | 'platform' | 'scheduled_at' | 'notes' | 'status' | 'approved_at' | 'published_at' | 'external_url' | 'red_flags' | 'error'>
>

/**
 * Turn an admin request into the row update, or an error message.
 * Scheduling is Amir's command to publish this post, so it needs a time in the future
 * and a text with no Red Flags errors.
 */
export function planPostUpdate(
  post: Pick<SocialPost, 'status' | 'title' | 'body' | 'platform' | 'scheduled_at' | 'facts'>,
  action: PostAction,
  edit: PostEdit,
  now: Date,
): { ok: true; update: PostUpdate } | { ok: false; error: string } {
  if (!allowedActions(post.status).includes(action)) {
    return { ok: false, error: `לא ניתן לבצע את הפעולה על פוסט ב${STATUS_LABELS[post.status]}` }
  }

  const cleaned = cleanEdit(edit)
  if (typeof cleaned === 'string') return { ok: false, error: cleaned }

  // The address of a post belongs only to one that went out.
  if (action !== 'mark_published') delete cleaned.external_url

  const next = { ...post, ...cleaned }
  const redFlags = checkRedFlags(next.body, { platform: next.platform, facts: post.facts ?? undefined })
  const update: PostUpdate = { ...cleaned, red_flags: redFlags }

  switch (action) {
    case 'save':
      // Moving a scheduled post keeps it scheduled, but it still needs a time.
      if (post.status === 'scheduled' && !next.scheduled_at) {
        return { ok: false, error: 'פוסט מתוזמן צריך מועד. כדי להסיר מועד, בטלו את התזמון' }
      }
      if (
        post.status === 'scheduled' &&
        cleaned.scheduled_at &&
        new Date(cleaned.scheduled_at).getTime() !== new Date(post.scheduled_at ?? 0).getTime() &&
        new Date(cleaned.scheduled_at).getTime() < now.getTime() - 60_000
      ) {
        return { ok: false, error: 'אי אפשר להזיז פוסט מתוזמן לזמן שכבר עבר' }
      }
      if (post.status === 'scheduled' && !redFlags.ok) {
        return { ok: false, error: 'הטקסט לא עובר את בדיקת הדגלים האדומים. בטלו תזמון או תקנו' }
      }
      return { ok: true, update }
    case 'schedule': {
      if (!next.scheduled_at) return { ok: false, error: 'בחרו מועד פרסום' }
      if (new Date(next.scheduled_at).getTime() < now.getTime() - 60_000) {
        return { ok: false, error: 'המועד כבר עבר' }
      }
      if (!redFlags.ok) return { ok: false, error: 'הטקסט לא עובר את בדיקת הדגלים האדומים' }
      return {
        ok: true,
        update: { ...update, status: 'scheduled', approved_at: now.toISOString(), error: null },
      }
    }
    case 'unschedule':
      return { ok: true, update: { ...update, status: 'draft', approved_at: null } }
    case 'mark_published': {
      // Amir posted it by hand: only a record, nothing is sent. The calendar shows it on the day it
      // went out, so a missing or later time becomes now.
      if (!next.body.trim()) return { ok: false, error: 'אין טקסט בפוסט' }
      const at = now.toISOString()
      const planned = next.scheduled_at
      return {
        ok: true,
        update: {
          ...update,
          status: 'published',
          published_at: at,
          scheduled_at: planned && new Date(planned) <= now ? planned : at,
          error: null,
        },
      }
    }
    case 'reject':
      return { ok: true, update: { ...update, status: 'rejected', approved_at: null } }
    case 'restore':
      return { ok: true, update: { ...update, status: 'draft' } }
  }
}
