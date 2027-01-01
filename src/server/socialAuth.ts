import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getServiceEnv, jsonError } from './apiCommon'
import { authorizePipelineRequest } from './pipelineSession'
import type { SocialPost } from '@/lib/socialPosts'

/** /api/social needs the admin session cookie, like every other admin API. */
export async function authorizeSocialAdmin(request: Request): Promise<Response | null> {
  const auth = await authorizePipelineRequest(request)
  return auth.ok ? null : jsonError(auth.error, auth.status)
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
