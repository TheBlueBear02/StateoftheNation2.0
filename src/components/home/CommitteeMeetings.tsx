'use client'

import Link from 'next/link'
import { useCommitteeMeetings } from '../../hooks/useCommitteeMeetings'
import { meetingDayLabel, type CommitteeMeeting } from '../../lib/committeeMeetings'

const MAX_ITEMS = 2

function Meeting({ meeting, href }: { meeting: CommitteeMeeting; href: string }) {
  const more = meeting.items.length - MAX_ITEMS
  return (
    <li className={meeting.cancelled ? 'is-off' : undefined}>
      <div className="hm-mt__h">
        <Link href={href} title={meeting.committeeName}>
          {meeting.committeeName}
        </Link>
        {meeting.cancelled ? <span className="hm-mt__tag">בוטלה</span> : null}
        {meeting.closed ? <span className="hm-mt__tag">חסויה</span> : null}
        <time dateTime={`${meeting.date}T${meeting.time}`}>
          {meetingDayLabel(meeting.date)} · {meeting.time}
        </time>
      </div>
      {meeting.items.slice(0, MAX_ITEMS).map((item) => (
        <div key={item.id} className="hm-mt__i">
          <p title={item.name}>{item.name}</p>
          {item.typeLabel || item.statusDesc ? (
            <small>
              {item.typeLabel ? <b>{item.typeLabel}</b> : null}
              {item.typeLabel && item.statusDesc ? ' · ' : null}
              {item.statusDesc}
            </small>
          ) : null}
        </div>
      ))}
      {more > 0 ? <p className="hm-mt__more">ועוד {more === 1 ? 'סעיף אחד' : `${more} סעיפים`} בסדר היום</p> : null}
    </li>
  )
}

/** Homepage panel: the next committee meetings, with what is on their agenda. */
export function CommitteeMeetings({
  knessetId,
  committeeHref,
}: {
  knessetId: number | null
  committeeHref: (committeeId: number) => string
}) {
  const { upcoming, loading, error } = useCommitteeMeetings(knessetId)
  if (loading && !error) return <div className="hm-mt is-loading" aria-busy="true" />

  const title = 'הישיבות הקרובות'
  return (
    <div className="hm-mt">
      {error ? (
        <p className="hm-mt__empty">לא הצלחנו לטעון את הישיבות.</p>
      ) : (
        <section aria-label={title}>
          <h3>{title}</h3>
          {upcoming.length > 0 ? (
            <ul>
              {upcoming.map((m) => (
                <Meeting key={m.id} meeting={m} href={committeeHref(m.committeeId)} />
              ))}
            </ul>
          ) : (
            <p className="hm-mt__empty">אין כרגע ישיבות מתוכננות.</p>
          )}
        </section>
      )}
    </div>
  )
}
