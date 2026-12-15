'use client'

import { useEffect, useState } from 'react'
import { supabase, supabaseConfigError } from '../../lib/supabase'

/** `people.gender` for the given people (read-only; empty map until loaded or on error). */
export function usePeopleGender(personIds: number[]): ReadonlyMap<number, string | null> {
  const [genders, setGenders] = useState<ReadonlyMap<number, string | null>>(new Map())
  const key = [...personIds].sort((a, b) => a - b).join(',')

  useEffect(() => {
    if (!key || supabaseConfigError || !supabase) return
    let cancelled = false
    const ids = key.split(',').map(Number)
    void supabase
      .from('people')
      .select('id, gender')
      .in('id', ids)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return
        setGenders(new Map((data as { id: number; gender: string | null }[]).map((r) => [r.id, r.gender])))
      })
    return () => {
      cancelled = true
    }
  }, [key])

  return genders
}
