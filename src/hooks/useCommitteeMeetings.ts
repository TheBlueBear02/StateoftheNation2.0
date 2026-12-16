import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mapMeeting, storedNow, type CommitteeMeeting, type CommitteeMeetingRow } from '../lib/committeeMeetings'

const UPCOMING_COUNT = 4
const PREVIOUS_COUNT = 5

const SELECT =
  'id, start_at, status_desc, session_type_desc, knesset_committees!inner(id, name, knesset_id), ' +
  'knesset_committee_session_items(id, name, ordinal, item_type_id, item_type_desc, status_desc)'

/** Nearest upcoming and latest previous committee meetings of one Knesset, with their agenda items. */
export function useCommitteeMeetings(knessetId: number | null) {
  const [upcoming, setUpcoming] = useState<CommitteeMeeting[]>([])
  const [previous, setPrevious] = useState<CommitteeMeeting[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client || knessetId == null) return
    let cancelled = false

    const load = async () => {
      setLoading(true)
      setError(null)
      const now = storedNow()
      const base = () =>
        client.from('knesset_committee_sessions').select(SELECT).eq('knesset_committees.knesset_id', knessetId)
      const [next, past] = await Promise.all([
        base().gte('start_at', now).order('start_at', { ascending: true }).limit(UPCOMING_COUNT),
        base().lt('start_at', now).order('start_at', { ascending: false }).limit(PREVIOUS_COUNT),
      ])
      if (cancelled) return
      const failed = next.error ?? past.error
      if (failed) setError(failed.message)
      const toMeetings = (data: unknown) => ((data ?? []) as CommitteeMeetingRow[]).map(mapMeeting)
      setUpcoming(toMeetings(next.data))
      setPrevious(toMeetings(past.data))
      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [knessetId])

  return { upcoming, previous, loading, error }
}
