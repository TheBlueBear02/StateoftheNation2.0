import { mapMeeting, storedNow, type CommitteeMeeting, type CommitteeMeetingRow } from '../lib/committeeMeetings'
import { db, throwIfError } from '../lib/queries/db'
import { useQuery } from './useQuery'

const UPCOMING_COUNT = 4

const SELECT =
  'id, start_at, status_desc, session_type_desc, knesset_committees!inner(id, name, knesset_id), ' +
  'knesset_committee_session_items(id, name, ordinal, item_type_id, item_type_desc, status_desc)'

const NO_MEETINGS: CommitteeMeeting[] = []

async function fetchUpcomingMeetings(knessetId: number): Promise<CommitteeMeeting[]> {
  const { data, error } = await db()
    .from('knesset_committee_sessions')
    .select(SELECT)
    .eq('knesset_committees.knesset_id', knessetId)
    .gte('start_at', storedNow())
    .order('start_at', { ascending: true })
    .limit(UPCOMING_COUNT)
  throwIfError(error)
  return ((data ?? []) as unknown as CommitteeMeetingRow[]).map(mapMeeting)
}

/** The nearest upcoming committee meetings of one Knesset, with their agenda items. */
export function useCommitteeMeetings(knessetId: number | null) {
  const { data, loading, error } = useQuery(
    knessetId != null ? `committee-meetings:${knessetId}` : null,
    () => fetchUpcomingMeetings(knessetId!),
  )
  return {
    upcoming: data ?? NO_MEETINGS,
    loading: knessetId == null || loading,
    error,
  }
}
