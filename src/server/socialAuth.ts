import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getServiceEnv, jsonError } from './apiCommon'
import { knessetEditSecretsMatch, readServerKnessetEditSecret } from './knessetEditAuth'
import type { SocialPost } from '@/lib/socialPosts'

/**
 * /api/social is checked on the server: scheduling a post is the command to publish it on the
 * public account, so the browser-side admin password is not enough.
 * SOCIAL_ADMIN_SECRET if set, else the server-only Knesset / pipeline edit secret.
 * None of these names is NEXT_PUBLIC_, so the value never reaches the browser bundle.
 */
export function readSocialAdminSecret(env: NodeJS.ProcessEnv = process.env): string {
  const own = env['SOCIAL_ADMIN_SECRET']
  if (typeof own === 'string' && own.trim()) return own.trim()
  return readServerKnessetEditSecret(env)
}

const FAILURE_DELAY_MS = 500

export async function authorizeSocialAdmin(request: Request): Promise<Response | null> {
  const expected = readSocialAdminSecret()
  if (!expected) return jsonError('חסר SOCIAL_ADMIN_SECRET (או KNESSET_EDIT_SECRET) בשרת', 503)
  const provided = (request.headers.get('x-social-admin-secret') ?? '').trim()
  if (!knessetEditSecretsMatch(provided, expected)) {
    await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS))
    return jsonError('אין הרשאה', 401)
  }
  return null
}

export function socialAdminClient(): SupabaseClient | null {
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = getServiceEnv()
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
}

/** Supabase error → message for the admin. A missing table means the schema was not applied yet. */
export function socialDbError(error: { code?: string; message?: string }): Response {
  const message = error.message ?? ''
  const missingTable =
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (/social_(posts|dismissed)/.test(message) && /does not exist|Could not find/.test(message))
  if (missingTable) {
    return jsonError(
      'טבלת social_posts עוד לא קיימת. הריצו את "Layer 3 - Publishing Data/schema_social_posts.sql" ב־Supabase',
      503,
    )
  }
  return jsonError(error.message || 'שגיאת מסד נתונים', 500)
}

const SIGNED_URL_SECONDS = 60 * 60

/** Adds short-lived signed URLs for the rendered images (the bucket is private). */
export async function withImageUrls(client: SupabaseClient, posts: SocialPost[]): Promise<SocialPost[]> {
  const paths = [...new Set(posts.flatMap((p) => p.image_paths ?? []))]
  if (paths.length === 0) return posts
  const { data } = await client.storage.from('social').createSignedUrls(paths, SIGNED_URL_SECONDS)
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]))
  return posts.map((p) => ({
    ...p,
    image_urls: (p.image_paths ?? []).map((path) => byPath.get(path)).filter((u): u is string => Boolean(u)),
  }))
}
