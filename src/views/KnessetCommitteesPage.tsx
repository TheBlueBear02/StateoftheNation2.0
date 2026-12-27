'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { HomeHeader } from '../components/home/HomeHeader'
import { SiteFooter } from '../components/SiteFooter'
import { DataFreshness } from '../components/DataFreshness'
import { CommitteeChatPicker } from '../components/knesset/CommitteeChatPicker'
import { CommitteeKnessetTitlePicker } from '../components/knesset/CommitteeKnessetTitlePicker'
import { CommitteeTable } from '../components/knesset/CommitteeTable'
import {
  CommitteeTranscriptChat,
  getFirstSpeechIndex,
  isMetaPart,
} from '../components/knesset/CommitteeTranscriptChat'
import { useCommitteeAttendance } from '../hooks/useCommitteeAttendance'
import { useCommitteeMemberships } from '../hooks/useCommitteeMemberships'
import { useCommitteeSessions } from '../hooks/useCommitteeSessions'
import { useCommitteeSessionKnessets } from '../hooks/useCommitteeSessionKnessets'
import { useCommitteeTranscript } from '../hooks/useCommitteeTranscript'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useKnessetCommittees } from '../hooks/useKnessetCommittees'
import { usePersonFactions } from '../hooks/usePersonFactions'
import { usePersonTenures } from '../hooks/usePersonTenures'
import type { CommitteeMember } from '../lib/committeeTypes'
import type { KnessetCommittee } from '../lib/committeeTypes'
import type { CommitteeSession } from '../lib/committeeTypes'
import { resolveCommitteeKnesset } from '../lib/committeeKnessetOptions'
import { buildCommitteesSharePath } from '../lib/committeeShare'
import { layoutCommitteeSeats } from '../lib/committeeTableLayout'
import {
  partBelongsToPerson,
  resolvePartPersonId,
  coalesceTranscriptParts,
  extractLegalCounselMember,
  extractCommitteeManagerMember,
  isAttendanceProtocolHeader,
  isStaffRosterProtocolHeader,
} from '../lib/committeeSpeakerMatch'
import '../components/home/home.css'
import '../components/government/government-home.css'
import './KnessetCommitteesPage.css'

const PLAY_INTERVAL_MS = 3000

type ChatNav = 'committees' | 'sessions' | 'transcript'

function parsePositiveInt(raw: string | null): number | null {
  if (!raw) {
    return null
  }
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

export function KnessetCommitteesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const termLabel = useCurrentTermLabel()
  const {
    options: knessetOptions,
    loading: knessetsLoading,
    error: knessetsError,
  } = useCommitteeSessionKnessets()
  const urlKnessetNumber = parsePositiveInt(searchParams.get('knesset'))
  const selectedKnesset = useMemo(
    () =>
      knessetsLoading
        ? null
        : resolveCommitteeKnesset(urlKnessetNumber, knessetOptions),
    [knessetsLoading, knessetOptions, urlKnessetNumber],
  )
  const { committees, loading: committeesLoading, error: committeesError } =
    useKnessetCommittees(selectedKnesset?.id ?? null, !knessetsLoading)

  const [selectedCommittee, setSelectedCommittee] =
    useState<KnessetCommittee | null>(null)
  const [selectedSession, setSelectedSession] =
    useState<CommitteeSession | null>(null)
  const [chatNav, setChatNav] = useState<ChatNav>('committees')
  const [withTranscriptOnly] = useState(true)
  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null)
  const [activeOrdinal, setActiveOrdinal] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const pathKnessetNumber = selectedKnesset?.knessetNumber ?? urlKnessetNumber
  const committeesPath = useCallback(
    (
      committeeId: number | null,
      sessionId: number | null = null,
      messageId: number | null = null,
    ) =>
      buildCommitteesSharePath(committeeId, sessionId, messageId, pathKnessetNumber),
    [pathKnessetNumber],
  )

  const urlCommitteeId = parsePositiveInt(searchParams.get('committee'))
  const urlSessionId = parsePositiveInt(searchParams.get('session'))
  const urlMessageId = parsePositiveInt(searchParams.get('message'))

  const {
    sessions,
    loading: sessionsLoading,
    error: sessionsError,
  } = useCommitteeSessions(selectedCommittee?.id ?? null, withTranscriptOnly)

  const {
    members,
    loading: membersLoading,
    error: membersError,
  } = useCommitteeMemberships(
    selectedCommittee?.id ?? null,
    selectedSession?.startAt ?? selectedKnesset?.endDate ?? null,
  )

  const {
    attendees,
    attendeePersonIds,
    hasAttendanceData,
    loading: attendanceLoading,
    error: attendanceError,
  } = useCommitteeAttendance(selectedSession?.id ?? null)

  const {
    transcript,
    loading: transcriptLoading,
    error: transcriptError,
  } = useCommitteeTranscript(selectedSession?.id ?? null)

  const protocolParts = useMemo(() => {
    const raw = transcript?.parts ?? []
    // Drop the leading untitled "פרוטוקול" preamble and attendance blocks —
    // נכחו / חברי הכנסת are already reflected on the table seats.
    // Keep staff roster blocks here so seat names can still be extracted.
    return raw.filter((part, index) => {
      const header = (part.speakerHeader ?? '').trim()
      if (!header) {
        // Keep only if it is not the first untitled preamble card.
        const firstProtocolIdx = raw.findIndex(
          (candidate) => !(candidate.speakerHeader ?? '').trim(),
        )
        return index !== firstProtocolIdx
      }
      return !isAttendanceProtocolHeader(header)
    })
  }, [transcript?.parts])

  // Legal counsel + committee manager come from protocol staff blocks and
  // link to the flanking seats beside the chair.
  const legalCounsel = useMemo(() => {
    if (protocolParts.length === 0) {
      return null
    }
    return extractLegalCounselMember(protocolParts, selectedCommittee?.id ?? 0)
  }, [protocolParts, selectedCommittee?.id])

  const committeeManager = useMemo(() => {
    if (protocolParts.length === 0) {
      return null
    }
    return extractCommitteeManagerMember(
      protocolParts,
      selectedCommittee?.id ?? 0,
    )
  }, [protocolParts, selectedCommittee?.id])

  // Chat hides ייעוץ משפטי / מנהל/ת הוועדה roster cards (seats already show them).
  const rawParts = useMemo(
    () =>
      protocolParts.filter(
        (part) => !isStaffRosterProtocolHeader(part.speakerHeader),
      ),
    [protocolParts],
  )

  const seatsMembersBase = useMemo((): CommitteeMember[] => {
    const byPerson = new Map(members.map((m) => [m.personId, m]))
    const result: CommitteeMember[] = [...members]

    if (hasAttendanceData) {
      for (const attendee of attendees) {
        if (byPerson.has(attendee.personId)) {
          continue
        }
        result.push({
          id: -attendee.personId,
          committeeId: selectedCommittee?.id ?? 0,
          personId: attendee.personId,
          fullName: attendee.fullName,
          imageUrl: attendee.imageUrl,
          factionName: null,
          seatRole: 'member',
          roleDesc: 'חבר כנסת (לא חבר הוועדה)',
          isGuestMk: true,
          startDate: null,
          endDate: null,
        })
        byPerson.set(attendee.personId, result[result.length - 1]!)
      }
    }

    const withoutStaff = result.filter(
      (member) =>
        member.seatRole !== 'legal_counsel' &&
        member.seatRole !== 'committee_manager',
    )
    if (legalCounsel) {
      withoutStaff.push(legalCounsel)
    }
    if (committeeManager) {
      withoutStaff.push(committeeManager)
    }

    return withoutStaff.sort((a, b) => {
      const rank = (role: string) => {
        if (role === 'chair') return 0
        if (role === 'legal_counsel') return 1
        if (role === 'committee_manager') return 2
        return 3
      }
      const d = rank(a.seatRole) - rank(b.seatRole)
      if (d !== 0) {
        return d
      }
      return a.fullName.localeCompare(b.fullName, 'he')
    })
  }, [
    hasAttendanceData,
    members,
    attendees,
    selectedCommittee?.id,
    legalCounsel,
    committeeManager,
  ])

  const seatPersonIds = useMemo(
    () =>
      seatsMembersBase
        .map((member) => member.personId)
        .filter((personId) => personId > 0),
    [seatsMembersBase],
  )

  const { factionByPersonId } = usePersonFactions(
    seatPersonIds,
    selectedSession?.startAt ?? null,
  )

  const { tenureByPersonId } = usePersonTenures(seatPersonIds)

  const seatsMembers = useMemo(
    (): CommitteeMember[] =>
      seatsMembersBase.map((member) => {
        const tenure = tenureByPersonId.get(member.personId)
        return {
          ...member,
          factionName:
            factionByPersonId.get(member.personId) ?? member.factionName,
          firstElectedYear: tenure?.firstElectedYear ?? null,
          totalDaysInKnesset: tenure?.totalDaysInKnesset ?? 0,
          totalYearsInKnesset: tenure?.totalYearsInKnesset ?? 0,
        }
      }),
    [seatsMembersBase, factionByPersonId, tenureByPersonId],
  )

  // Fold false Hasadna splits (e.g. "ואני אומר לנתניהו") into the prior speech.
  const parts = useMemo(
    () => coalesceTranscriptParts(rawParts, seatsMembers),
    [rawParts, seatsMembers],
  )
  const firstSpeechIndex = useMemo(() => getFirstSpeechIndex(parts), [parts])
  const activePart =
    activeOrdinal != null ? (parts[activeOrdinal] ?? null) : null

  // Speech bubbles per seated person — drives orbit order (most → top-right).
  const messageCountByPersonId = useMemo(() => {
    const counts = new Map<number, number>()
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index]!
      if (isMetaPart(part, index, parts, firstSpeechIndex)) {
        continue
      }
      const personId = resolvePartPersonId(part, seatsMembers)
      if (personId == null) {
        continue
      }
      counts.set(personId, (counts.get(personId) ?? 0) + 1)
    }
    return counts
  }, [parts, seatsMembers, firstSpeechIndex])

  const { seats, overflowCount } = useMemo(
    () =>
      layoutCommitteeSeats(
        seatsMembers,
        hasAttendanceData ? attendeePersonIds : null,
        messageCountByPersonId,
      ),
    [
      seatsMembers,
      hasAttendanceData,
      attendeePersonIds,
      messageCountByPersonId,
    ],
  )

  const speakingPersonId = useMemo(
    () =>
      activePart ? resolvePartPersonId(activePart, seatsMembers) : null,
    [activePart, seatsMembers],
  )

  const selectedMemberIndexes = useMemo(() => {
    if (selectedPersonId == null) {
      return [] as number[]
    }
    return parts
      .map((part, index) => ({ part, index }))
      .filter(({ part }) =>
        partBelongsToPerson(part, selectedPersonId, seatsMembers),
      )
      .map(({ index }) => index)
  }, [parts, selectedPersonId, seatsMembers])

  // Reset play state when session changes (no message highlighted on load,
  // unless a message deep link is present — that effect runs after parts load).
  useEffect(() => {
    setActiveOrdinal(null)
    setPlaying(false)
    setSelectedPersonId(null)
  }, [selectedSession?.id])

  // Deep link: ?message=<transcript_part.id> → highlight + scroll to that bubble.
  useEffect(() => {
    if (
      urlMessageId == null ||
      selectedSession?.id == null ||
      transcriptLoading ||
      parts.length === 0
    ) {
      return
    }
    const index = parts.findIndex((part) => part.id === urlMessageId)
    if (index < 0) {
      return
    }
    setActiveOrdinal(index)
    setPlaying(false)
  }, [
    urlMessageId,
    selectedSession?.id,
    transcriptLoading,
    parts,
  ])

  // When an MK is selected, jump to their first message in the chat.
  useEffect(() => {
    if (selectedPersonId == null) {
      return
    }
    const indexes = parts
      .map((part, index) => ({ part, index }))
      .filter(({ part }) =>
        partBelongsToPerson(part, selectedPersonId, seatsMembers),
      )
      .map(({ index }) => index)
    if (indexes.length === 0) {
      return
    }
    setActiveOrdinal(indexes[0]!)
    // Only re-run when the selected person changes, not on every play tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPersonId])

  // Play ticker — pops the next real speech every 3s (skips meta cards).
  useEffect(() => {
    if (!playing || parts.length === 0) {
      return
    }
    const id = window.setInterval(() => {
      setActiveOrdinal((prev) => {
        const start =
          prev == null
            ? firstSpeechIndex >= 0
              ? firstSpeechIndex
              : 0
            : prev + 1
        let next = start
        while (
          next < parts.length &&
          isMetaPart(parts[next]!, next, parts, firstSpeechIndex)
        ) {
          next += 1
        }
        if (next >= parts.length) {
          setPlaying(false)
          return prev == null ? null : Math.max(prev, parts.length - 1)
        }
        return next
      })
    }, PLAY_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [playing, parts, firstSpeechIndex])

  // Selection is driven by the URL so share links and back/forward stay in sync.
  useEffect(() => {
    if (committeesLoading) {
      return
    }

    if (urlCommitteeId == null) {
      setSelectedCommittee(null)
      setSelectedSession(null)
      setChatNav('committees')
      return
    }

    const committee =
      committees.find((item) => item.id === urlCommitteeId) ?? null
    if (!committee) {
      setSelectedCommittee(null)
      setSelectedSession(null)
      setChatNav('committees')
      return
    }

    setSelectedCommittee((prev) =>
      prev?.id === committee.id ? prev : committee,
    )

    if (urlSessionId == null) {
      setSelectedSession(null)
      setChatNav('sessions')
      return
    }

    // Sessions hook keys off selectedCommittee; wait until it matches the URL.
    // Keep chat on transcript while resolving so deep links don't flash the
    // sessions picker (and so we never treat "not loaded yet" as missing).
    if (selectedCommittee?.id !== committee.id || sessionsLoading) {
      setSelectedSession(null)
      setChatNav('transcript')
      return
    }

    const session = sessions.find((item) => item.id === urlSessionId) ?? null
    if (!session) {
      setSelectedSession(null)
      setChatNav('sessions')
      return
    }

    setSelectedSession((prev) => (prev?.id === session.id ? prev : session))
    setChatNav('transcript')
  }, [
    committees,
    committeesLoading,
    selectedCommittee?.id,
    sessions,
    sessionsLoading,
    urlCommitteeId,
    urlSessionId,
  ])

  // Put the chosen Knesset in the URL. A missing or unknown number falls
  // back to the current term, or the newest term that has sessions.
  useEffect(() => {
    if (knessetsLoading || selectedKnesset == null) {
      return
    }
    if (urlKnessetNumber === selectedKnesset.knessetNumber) {
      return
    }
    const params = new URLSearchParams(searchParams.toString())
    params.set('knesset', String(selectedKnesset.knessetNumber))
    if (urlKnessetNumber != null) {
      params.delete('committee')
      params.delete('session')
      params.delete('message')
    }
    const query = params.toString()
    router.replace(query ? `/knesset/committees?${query}` : '/knesset/committees', {
      scroll: false,
    })
  }, [
    knessetsLoading,
    router,
    searchParams,
    selectedKnesset,
    urlKnessetNumber,
  ])

  // Drop invalid ids from the address bar once lists have loaded.
  useEffect(() => {
    if (committeesLoading) {
      return
    }

    if (
      urlCommitteeId != null &&
      !committees.some((item) => item.id === urlCommitteeId)
    ) {
      router.replace(committeesPath(null), { scroll: false })
      return
    }

    if (
      urlCommitteeId != null &&
      urlSessionId != null &&
      selectedCommittee?.id === urlCommitteeId &&
      !sessionsLoading &&
      !sessions.some((item) => item.id === urlSessionId)
    ) {
      router.replace(committeesPath(urlCommitteeId, null), {
        scroll: false,
      })
    }
  }, [
    committees,
    committeesLoading,
    committeesPath,
    router,
    selectedCommittee?.id,
    sessions,
    sessionsLoading,
    selectedKnesset?.knessetNumber,
    urlCommitteeId,
    urlKnessetNumber,
    urlSessionId,
  ])

  function onKnessetChange(knessetNumber: number) {
    if (knessetNumber === selectedKnesset?.knessetNumber) {
      return
    }
    const params = new URLSearchParams(searchParams.toString())
    params.set('knesset', String(knessetNumber))
    params.delete('committee')
    params.delete('session')
    params.delete('message')
    router.replace(`/knesset/committees?${params.toString()}`, { scroll: false })
  }

  const pageError =
    knessetsError ||
    committeesError ||
    sessionsError ||
    membersError ||
    attendanceError ||
    transcriptError
  const hasParts = parts.length > 0
  const loadingTable = membersLoading || attendanceLoading || committeesLoading
  const sessionOpen = chatNav === 'transcript' && selectedSession != null
  // Wait for memberships + attendance + transcript so seats mount once in
  // final orbit order (avoids a second enter wave when chat messages arrive).
  const tableSeatsReady =
    sessionOpen && !loadingTable && !transcriptLoading

  function selectPerson(personId: number | null) {
    setPlaying(false)
    setSelectedPersonId((prev) => (prev === personId ? null : personId))
  }

  function goToAdjacentMessage(direction: -1 | 1) {
    setPlaying(false)
    if (selectedPersonId != null && selectedMemberIndexes.length > 0) {
      if (direction > 0) {
        const next = selectedMemberIndexes.find(
          (index) => activeOrdinal == null || index > activeOrdinal,
        )
        if (next != null) {
          setActiveOrdinal(next)
        }
        return
      }
      if (activeOrdinal == null) {
        return
      }
      const prev = [...selectedMemberIndexes]
        .reverse()
        .find((index) => index < activeOrdinal)
      if (prev != null) {
        setActiveOrdinal(prev)
      }
      return
    }
    setActiveOrdinal((prev) => {
      if (prev == null) {
        return direction > 0 ? 0 : null
      }
      return direction > 0
        ? Math.min(parts.length - 1, prev + 1)
        : Math.max(0, prev - 1)
    })
  }

  function openCommittee(committee: KnessetCommittee) {
    setPlaying(false)
    setSelectedPersonId(null)
    router.replace(committeesPath(committee.id, null), {
      scroll: false,
    })
  }

  function openSession(session: CommitteeSession) {
    const committeeId = selectedCommittee?.id ?? urlCommitteeId
    setPlaying(false)
    setSelectedPersonId(null)
    if (committeeId == null) {
      return
    }
    router.replace(committeesPath(committeeId, session.id), {
      scroll: false,
    })
  }

  function backFromTranscript() {
    const committeeId = selectedCommittee?.id ?? urlCommitteeId
    setPlaying(false)
    setSelectedPersonId(null)
    if (committeeId != null) {
      router.replace(committeesPath(committeeId, null), {
        scroll: false,
      })
      return
    }
    router.replace(committeesPath(null), { scroll: false })
  }

  function backFromSessions() {
    setPlaying(false)
    setSelectedPersonId(null)
    router.replace(committeesPath(null), { scroll: false })
  }

  const sessionSharePath =
    selectedCommittee != null && selectedSession != null
      ? committeesPath(selectedCommittee.id, selectedSession.id)
      : null

  return (
    <div className="hm hm-gov-page committees-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main className="committees-page__main">
        <section className="hm-gov-hero committees-page__hero" aria-labelledby="committees-title">
          <div className="hm-wrap">
            <header className="hm-gov-hero__head">
              <div className="hm-gov-hero__title-row">
                <CommitteeKnessetTitlePicker
                  id="committees-title"
                  options={knessetOptions}
                  selected={selectedKnesset}
                  onSelect={onKnessetChange}
                  disabled={knessetsLoading}
                />
              </div>
              {selectedKnesset?.isCurrent ? <DataFreshness pipeline="knesset-committees" /> : null}
            </header>
          </div>
        </section>

        <section className="committees-page__section" aria-label="ישיבות הוועדות">
          <div className="committees-page__inner hm-wrap">
            {pageError ? (
              <p className="committees-page__error" role="alert">
                לא ניתן לטעון את נתוני הוועדות
              </p>
            ) : null}

            <div
              className={[
                'committees-page__stage',
                sessionOpen ? '' : 'committees-page__stage--no-session',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="committees-page__stage-table">
                <div className="committees-page__table-stack">
                  <p
                    className={[
                      'committees-page__table-hint',
                      sessionOpen ? 'committees-page__table-hint--hidden' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-hidden={sessionOpen || undefined}
                  >
                    בחרו ישיבת וועדה על מנת להראות את המשתתפים מסביב לשולחן
                  </p>
                  <CommitteeTable
                    seats={tableSeatsReady ? seats : []}
                    overflowCount={tableSeatsReady ? overflowCount : 0}
                    speakingPersonId={
                      tableSeatsReady && playing ? speakingPersonId : null
                    }
                    selectedPersonId={
                      tableSeatsReady ? selectedPersonId : null
                    }
                    onSelectPerson={selectPerson}
                    loading={sessionOpen && !tableSeatsReady}
                    enterKey={
                      tableSeatsReady ? selectedSession?.id ?? null : null
                    }
                  />
                </div>
              </div>

              <div className="committees-page__stage-chat">
                {chatNav === 'committees' ? (
                  <CommitteeChatPicker
                    mode="committees"
                    committees={committees}
                    loading={committeesLoading}
                    onSelectCommittee={openCommittee}
                  />
                ) : null}

                {chatNav === 'sessions' && selectedCommittee ? (
                  <CommitteeChatPicker
                    mode="sessions"
                    committeeName={selectedCommittee.name}
                    sessions={sessions}
                    members={members.map((member) => ({
                      personId: member.personId,
                      fullName: member.fullName,
                      imageUrl: member.imageUrl,
                      roleLabel:
                        member.seatRole === 'chair'
                          ? 'יו״ר'
                          : member.roleDesc,
                    }))}
                    membersLoading={membersLoading}
                    loading={sessionsLoading}
                    onSelectSession={openSession}
                    onBack={backFromSessions}
                  />
                ) : null}

                {chatNav === 'transcript' ? (
                  <CommitteeTranscriptChat
                    parts={parts}
                    members={seatsMembers}
                    session={selectedSession}
                    committeeName={selectedCommittee?.name ?? null}
                    committeeId={selectedCommittee?.id ?? null}
                    knessetNumber={
                      selectedKnesset?.knessetNumber ?? urlKnessetNumber
                    }
                    shareUrl={sessionSharePath}
                    activeOrdinal={activeOrdinal}
                    playing={playing}
                    selectedPersonId={selectedPersonId}
                    disabled={!hasParts || transcriptLoading}
                    loading={transcriptLoading}
                    onBack={backFromTranscript}
                    onPlayPause={() => {
                      if (!hasParts) {
                        return
                      }
                      if (playing) {
                        setPlaying(false)
                        return
                      }
                      // Resume from the current message; only restart after finishing.
                      const firstSpeech = getFirstSpeechIndex(parts)
                      const atEnd =
                        activeOrdinal != null &&
                        activeOrdinal >= parts.length - 1
                      if (activeOrdinal == null || atEnd) {
                        setActiveOrdinal(firstSpeech >= 0 ? firstSpeech : 0)
                      } else if (
                        firstSpeech >= 0 &&
                        activeOrdinal < firstSpeech
                      ) {
                        setActiveOrdinal(firstSpeech)
                      }
                      setPlaying(true)
                    }}
                    onPrev={() => goToAdjacentMessage(-1)}
                    onNext={() => goToAdjacentMessage(1)}
                    onJumpToOrdinal={(ordinal) => {
                      setPlaying(false)
                      setActiveOrdinal(ordinal)
                    }}
                    onClearMemberFilter={() => setSelectedPersonId(null)}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
