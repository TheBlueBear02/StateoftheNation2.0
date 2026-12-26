import { readdir } from 'node:fs/promises'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SOCIAL_POST_COLUMNS, type SocialPost } from '@/lib/socialPosts'
import { fetchKnessetCommittees } from '@/lib/queries/knessetCommittees'
import { db, throwIfError } from '@/lib/queries/db'
import {
  checkHeadlineQuotes,
  cleanHeadline,
  closestSentences,
  cleanName,
  committeeDraft,
  committeeFacts,
  postTextLimit,
  protocolDate, type CommitteePart, type CommitteeSessionInput } from '@/lib/socialDraftsCommittee'
import { COMMITTEE_BACKGROUND_DIR, pickBackground } from '@/components/share/committeeCardModel'
import { committeeHeadlineFix, committeePostText, getCommitteeSessionSummary } from '@/server/committeeSessionSummary'

/**
 * Committee summary drafts, made by hand from the admin: pick a committee of the current Knesset,
 * then one of its sessions whose protocol is ready. Public data is read with the site's own
 * client; only the draft is written with the service role.
 */

export type DraftableCommittee = { id: number; name: string; sessions: number; latest: string | null }
export type DraftableSession = { id: number; date: string; title: string }

const PAGE = 1000
const MAX_SESSIONS = 40

async function activeKnesset(): Promise<{ id: number; number: number }> {
  const { data, error } = await db()
    .from('knessets')
    .select('id, knesset_number')
    .eq('is_active', true)
    .order('id', { ascending: false })
    .limit(1)
  throwIfError(error)
  const row = (data ?? [])[0] as { id: number; knesset_number: number } | undefined
  if (!row) throw new Error('לא נמצאה כנסת פעילה')
  return { id: row.id, number: row.knesset_number }
}

/** Committees of the current Knesset that have at least one ready protocol, latest first. */
export async function listDraftableCommittees(): Promise<DraftableCommittee[]> {
  const knesset = await activeKnesset()
  const committees = await fetchKnessetCommittees(knesset.id)
  return committees
    .filter((c) => c.sessionCount > 0)
    .sort((a, b) => (b.latestSessionAt ?? '').localeCompare(a.latestSessionAt ?? ''))
    .map((c) => ({ id: c.id, name: cleanName(c.name), sessions: c.sessionCount, latest: c.latestSessionAt }))
}

type ReadySessionRow = {
  session:
    | { id: number; start_at: string | null; knesset_committee_session_items: Array<{ name: string; ordinal: number | null }> | null }
    | Array<{ id: number; start_at: string | null; knesset_committee_session_items: Array<{ name: string; ordinal: number | null }> | null }>
}

/** A committee's sessions with a ready protocol, newest first: date and first agenda item. */
export async function listCommitteeSessions(committeeId: number): Promise<DraftableSession[]> {
  const { data, error } = await db()
    .from('knesset_committee_session_transcripts')
    .select('session:knesset_committee_sessions!inner(id, start_at, committee_id, knesset_committee_session_items(name, ordinal))')
    .eq('parse_status', 'ready')
    .eq('session.committee_id', committeeId)
  throwIfError(error)
  const seen = new Set<number>()
  const out: Array<DraftableSession & { at: string }> = []
  for (const row of (data ?? []) as unknown as ReadySessionRow[]) {
    const s = Array.isArray(row.session) ? row.session[0] : row.session
    if (!s || seen.has(s.id)) continue
    seen.add(s.id)
    const items = [...(s.knesset_committee_session_items ?? [])].sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
    const first = items[0] ? cleanName(items[0].name) : 'ללא סדר יום'
    out.push({
      id: s.id,
      at: s.start_at ?? '',
      date: protocolDate([], s.start_at),
      title: items.length > 1 ? `${first} ועוד ${items.length - 1}` : first,
    })
  }
  return out
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_SESSIONS)
    .map(({ at: _at, ...rest }) => rest)
}

async function sessionParts(sessionId: number): Promise<CommitteePart[]> {
  const parts: CommitteePart[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from('knesset_committee_transcript_parts')
      .select('ordinal, speaker_header, body')
      .eq('session_id', sessionId)
      .order('ordinal', { ascending: true })
      .range(from, from + PAGE - 1)
    throwIfError(error)
    const chunk = (data ?? []) as CommitteePart[]
    parts.push(...chunk)
    if (chunk.length < PAGE) return parts
  }
}

type SessionRow = {
  id: number
  committee_id: number
  start_at: string | null
  committee: { id: number; name: string; knesset: { knesset_number: number } | Array<{ knesset_number: number }> | null } | null
}

type AttendanceRow = {
  person_id: number
  person: { full_name: string; image_url: string | null } | Array<{ full_name: string; image_url: string | null }> | null
}

/** Everything the committee draft is built from, read from the site's tables. */
export async function committeeSessionInput(sessionId: number): Promise<CommitteeSessionInput | null> {
  const [sessionRes, itemsRes, attendanceRes, parts] = await Promise.all([
    db()
      .from('knesset_committee_sessions')
      .select('id, committee_id, start_at, committee:knesset_committees(id, name, knesset:knessets(knesset_number))')
      .eq('id', sessionId)
      .maybeSingle(),
    db()
      .from('knesset_committee_session_items')
      .select('name, item_type_desc, status_desc, ordinal')
      .eq('session_id', sessionId),
    db()
      .from('knesset_committee_session_attendance')
      .select('person_id, person:people(full_name, image_url)')
      .eq('session_id', sessionId)
      .or('attended.is.null,attended.eq.true'),
    sessionParts(sessionId),
  ])
  throwIfError(sessionRes.error)
  throwIfError(itemsRes.error)
  throwIfError(attendanceRes.error)
  const session = sessionRes.data as unknown as SessionRow | null
  if (!session?.committee) return null
  const knesset = Array.isArray(session.committee.knesset) ? session.committee.knesset[0] : session.committee.knesset
  const attendees = ((attendanceRes.data ?? []) as unknown as AttendanceRow[]).flatMap((row) => {
    const person = Array.isArray(row.person) ? row.person[0] : row.person
    return person?.full_name ? [{ personId: row.person_id, fullName: person.full_name, imageUrl: person.image_url }] : []
  })
  return {
    sessionId: session.id,
    committeeId: session.committee_id,
    committeeName: session.committee.name,
    knessetNumber: knesset?.knesset_number ?? 0,
    startAt: session.start_at,
    items: ((itemsRes.data ?? []) as Array<{ name: string; item_type_desc: string | null; status_desc: string | null; ordinal: number | null }>).map(
      (i) => ({ name: i.name, itemTypeDesc: i.item_type_desc, statusDesc: i.status_desc, ordinal: i.ordinal }),
    ),
    attendees,
    parts,
  }
}

/**
 * The headline as is when its quotes were said word for word by who it names; otherwise one more
 * try, given the sentences that were really said. The new headline is kept only if it passes;
 * else the first one stays, and the red flag shows the closest real sentence.
 */
async function headlineWithRealQuote(headline: string, parts: CommitteeSessionInput['parts']): Promise<string> {
  const clean = cleanHeadline(headline)
  const failed = checkHeadlineQuotes(clean, parts).filter((c) => c.status !== 'found')
  if (failed.length === 0) return headline
  try {
    const sentences = failed.flatMap((c) => closestSentences(clean, c.quote, parts, 25))
    const fixed = cleanHeadline(await committeeHeadlineFix({ headline: clean, sentences }))
    const checks = checkHeadlineQuotes(fixed, parts)
    if (fixed && checks.length > 0 && checks.every((c) => c.status === 'found')) return fixed
  } catch (error) {
    console.error('[social] committee headline retry failed', error)
  }
  return headline
}

/** The room photos the admin dropped in public/social/committee-backgrounds; none is fine. */
async function backgroundFor(sessionId: number): Promise<string | null> {
  try {
    const files = await readdir(path.join(process.cwd(), 'public', ...COMMITTEE_BACKGROUND_DIR.split('/')))
    return pickBackground(files, sessionId)
  } catch {
    return null
  }
}

/**
 * A committee summary draft for one session; on today in the calendar. The text is the site's AI
 * summary of the session (the same one the committee page shows, made now if it has none yet),
 * shortened by a second call that also writes the image headline from the transcript.
 */
export async function draftForSession(
  client: SupabaseClient,
  sessionId: number,
  { now = Date.now() }: { now?: number } = {},
): Promise<{ ok: true; post: SocialPost } | { ok: false; status: number; error: string }> {
  const input = await committeeSessionInput(sessionId)
  if (!input) return { ok: false, status: 404, error: 'הישיבה לא נמצאה' }
  if (input.parts.length === 0) return { ok: false, status: 422, error: 'לישיבה הזו עדיין אין פרוטוקול' }
  const summary = await getCommitteeSessionSummary(db(), sessionId, { committeeName: cleanName(input.committeeName) })
  if (!summary.ok) return { ok: false, status: summary.status, error: `סיכום הישיבה נכשל: ${summary.error}` }
  let text = { headline: '', post: '' }
  try {
    text = await committeePostText({
      committeeName: cleanName(input.committeeName),
      summary: summary.summary,
      parts: input.parts,
      // A little under the room left by the footer: the model counts loosely; longer is cut.
      maxChars: postTextLimit(committeeFacts(input)) - 8,
    })
  } catch (error) {
    // Then the post is the summary cut to fit, and the card shows the first agenda item.
    console.error('[social] committee post text failed', error)
  }
  text.headline = await headlineWithRealQuote(text.headline, input.parts)
  const background = await backgroundFor(sessionId)
  const row: Record<string, unknown> = { ...committeeDraft(input, { now, summary: summary.summary, post: text.post, headline: text.headline, background }) }
  const { data, error } = await client.from('social_posts').insert(row).select(SOCIAL_POST_COLUMNS).single()
  if (error) throw error
  return { ok: true, post: data as SocialPost }
}
