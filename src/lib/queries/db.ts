import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase, supabaseConfigError } from '../supabase'

/** The anon Supabase client, or a thrown error the query cache turns into an error state. */
export function db(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? 'Supabase client is not configured')
  }
  return supabase
}

/** Throw a Supabase/PostgREST error so callers only handle the success path. */
export function throwIfError(error: { message: string } | null): void {
  // The original error rides along as `cause`: for network failures its `details` say why.
  if (error) throw new Error(error.message, { cause: error })
}

/** PostgREST embeds come back as an object or a one-item array depending on the relation. */
export function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}
