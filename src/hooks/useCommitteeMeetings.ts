import { mapMeeting, storedNow, type CommitteeMeeting, type CommitteeMeetingRow } from '../lib/committeeMeetings'
import { db, throwIfError } from '../lib/queries/db'
import { useQuery } from './useQuery'

const UPCOMING_COUNT = 3
const PREVIOUS_COUNT = 2

const SELECT =
  'id, start_at, status_desc, session_type_desc, knesset_committees!inner(id, name, knesset_id), ' +
  'knesset_committee_session_items(id, name, ordinal, item_type_id, item_type_desc, status_desc)'

type CommitteeMeetings = { upcoming: CommitteeMeeting[]; previous: CommitteeMeeting[] }

const NO_MEETINGS: CommitteeMeeting[] = []

async function fetchCommitteeMeetings(knessetId: number): Promise<CommitteeMeetings> {
  const now = storedNow()
  const base = () =>
    db().from('knesset_committee_sessions').select(SELECT).eq('knesset_committees.knesset_id', knessetId)
  const [next, past] = await Promise.all([
    base().gte('start_at', now).order('start_at', { ascending: true }).limit(UPCOMING_COUNT),
    base().lt('start_at', now).order('start_at', { ascending: false }).limit(PREVIOUS_COUNT),
  ])
  throwIfError(next.error ?? past.error)
  const toMeetings = (data: unknown) => ((data ?? []) as CommitteeMeetingRow[]).map(mapMeeting)
  return { upcoming: toMeetings(next.data), previous: toMeetings(past.data) }
}

/** Nearest upcoming and latest previous committee meetings of one Knesset, with their agenda items. */
export function useCommitteeMeetings(knessetId: number | null) {
  const { data, loading, error } = useQuery(
    knessetId != null ? `committee-meetings:${knessetId}` : null,
    () => fetchCommitteeMeetings(knessetId!),
  )
  return {
    upcoming: data?.upcoming ?? NO_MEETINGS,
    previous: data?.previous ?? NO_MEETINGS,
    loading: knessetId == null || loading,
    error,
  }
}
