import { useEffect, useState } from 'react'
import { supabase, supabaseConfigError } from '../lib/supabase'

export type GovernmentOfficeRecord = {
  officeId: number
  officeName: string
  governmentId: number
}

export type UseGovernmentOfficeResult = {
  office: GovernmentOfficeRecord | null
  loading: boolean
  error: string | null
  missing: boolean
}

function officeDisplayName(
  categoryName: string | null | undefined,
  name: string | null | undefined,
): string {
  return categoryName?.trim() || name?.trim() || 'משרד ללא שם'
}

/** Resolve one ministry row and the single government that appointed people to it. */
export function useGovernmentOffice(officeId: number | null): UseGovernmentOfficeResult {
  const [office, setOffice] = useState<GovernmentOfficeRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      setMissing(false)
      setOffice(null)

      if (officeId == null) {
        setMissing(true)
        setLoading(false)
        return
      }

      if (supabaseConfigError || !supabase) {
        setError(supabaseConfigError ?? 'Supabase client is not configured')
        setLoading(false)
        return
      }

      const { data: officeRow, error: officeError } = await supabase
        .from('offices')
        .select('id, name, knesset_category_name')
        .eq('id', officeId)
        .maybeSingle()

      if (cancelled) return

      if (officeError) {
        setError(officeError.message)
        setLoading(false)
        return
      }

      if (!officeRow) {
        setMissing(true)
        setLoading(false)
        return
      }

      const { data: appointment, error: appointmentError } = await supabase
        .from('minister_appointments')
        .select('government_id')
        .eq('office_id', officeId)
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (cancelled) return

      if (appointmentError) {
        setError(appointmentError.message)
        setLoading(false)
        return
      }

      if (!appointment?.government_id) {
        setMissing(true)
        setLoading(false)
        return
      }

      setOffice({
        officeId,
        officeName: officeDisplayName(officeRow.knesset_category_name, officeRow.name),
        governmentId: appointment.government_id,
      })
      setLoading(false)
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [officeId])

  return { office, loading, error, missing }
}
