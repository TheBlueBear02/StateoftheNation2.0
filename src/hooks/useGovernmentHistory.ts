import { useEffect, useState } from 'react'
import {
  buildGovernmentHistory,
  type GovernmentHistoryAppointment,
  type GovernmentHistoryPoint,
} from '../lib/governmentHistory'
import {
  supabase,
  supabaseConfigError,
  type GovernmentOption,
} from '../lib/supabase'

export type UseGovernmentHistoryResult = {
  points: GovernmentHistoryPoint[]
  loading: boolean
  error: string | null
}

const PAGE = 1000

async function fetchAllAppointments(): Promise<{
  rows: GovernmentHistoryAppointment[]
  error: string | null
}> {
  if (!supabase) return { rows: [], error: 'Supabase client is not configured' }
  const rows: GovernmentHistoryAppointment[] = []
  let from = 0
  for (;;) {
    const { data, error } = await supabase
      .from('minister_appointments')
      .select(
        'id, person_id, government_id, office_id, start_date, end_date, office:offices(name, knesset_category_name)',
      )
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { rows: [], error: error.message }
    const chunk = (data ?? []) as unknown as GovernmentHistoryAppointment[]
    rows.push(...chunk)
    if (chunk.length < PAGE) break
    from += PAGE
  }
  return { rows, error: null }
}

async function fetchGenders(
  personIds: number[],
): Promise<{ genders: Map<number, string | null>; error: string | null }> {
  if (!supabase) return { genders: new Map(), error: 'Supabase client is not configured' }
  const genders = new Map<number, string | null>()
  for (let i = 0; i < personIds.length; i += 200) {
    const chunk = personIds.slice(i, i + 200)
    const { data, error } = await supabase.from('people').select('id, gender').in('id', chunk)
    if (error) return { genders: new Map(), error: error.message }
    for (const row of (data ?? []) as { id: number; gender: string | null }[]) {
      genders.set(row.id, row.gender)
    }
  }
  return { genders, error: null }
}

/** End-of-term office, people, and women figures for every government. */
export function useGovernmentHistory(
  governments: GovernmentOption[],
  governmentsLoading: boolean,
): UseGovernmentHistoryResult {
  const [points, setPoints] = useState<GovernmentHistoryPoint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const key = governments.map((government) => government.id).join(',')

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (governmentsLoading) return
      setLoading(true)
      setError(null)

      if (governments.length === 0) {
        setPoints([])
        setLoading(false)
        return
      }

      if (supabaseConfigError || !supabase) {
        setError(supabaseConfigError ?? 'Supabase client is not configured')
        setPoints([])
        setLoading(false)
        return
      }

      const appointments = await fetchAllAppointments()
      if (cancelled) return
      if (appointments.error) {
        setError(appointments.error)
        setPoints([])
        setLoading(false)
        return
      }

      const personIds = [...new Set(appointments.rows.map((row) => row.person_id))]
      const genders = await fetchGenders(personIds)
      if (cancelled) return
      if (genders.error) {
        setError(genders.error)
        setPoints([])
        setLoading(false)
        return
      }

      setPoints(buildGovernmentHistory(governments, appointments.rows, genders.genders))
      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
    // `key` changes when the government list changes; the array identity does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, governmentsLoading])

  return { points, loading, error }
}
