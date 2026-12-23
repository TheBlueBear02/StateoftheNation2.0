import { getSupabaseAnonKey, getSupabaseUrl } from './runtimeEnv'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = getSupabaseUrl()
const supabaseAnonKey = getSupabaseAnonKey()

export const supabaseConfigError =
  !supabaseUrl || !supabaseAnonKey
    ? 'Missing Supabase env vars — add NEXT_PUBLIC_SUPABASE_ANON_KEY (public anon key) to .env'
    : null

export const supabase: SupabaseClient | null = supabaseConfigError
  ? null
  : createClient(supabaseUrl!, supabaseAnonKey!)
