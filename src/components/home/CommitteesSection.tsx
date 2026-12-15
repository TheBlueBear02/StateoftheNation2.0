'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KnessetCommittee } from '../../lib/committeeTypes'
import { CommitteeVotesPlaceholder } from './CommitteeVotesPlaceholder'

/**
 * Cut-out chair portraits from the r7 prototype, used only when the DB says
 * this person chairs the committee. Keyed by normalised full name.
 */
const CHAIR_CUTOUTS: Record<string, { src: string; credit?: string }> = {
  'יצחק פינדרוס': { src: '/home/chairs/chair-pindrus.png' },
  'אביגדור ליברמן': { src: '/home/chairs/chair-lieberman.png' },
  'רועי פולקמן': { src: '/home/chairs/chair-polkman.png' },
  'יוסף גבארין': { src: '/home/chairs/chair-jabareen.png', credit: 'צילום: אמיר דיב' },
  'יוליה מלינובסקי': { src: '/home/chairs/chair-malinovsky.png' },
  'מירב בן ארי': { src: '/home/chairs/chair-benari.png' },
}

function normaliseName(name: string): string {
  return name
    .replace(/[׳'`"״]/g, '')
    .replace(/[-־]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cutoutFor(chairName: string | null) {
  if (!chairName) return null
  return CHAIR_CUTOUTS[normaliseName(chairName)] ?? null
}

const MAX_CARDS = 10

function shortDate(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null
}

export function CommitteesSection({
  committees,
  knessetNumber,
  todayLabel,
}: {
  committees: KnessetCommittee[]
  knessetNumber: number | null
  todayLabel: string
}) {
  const stripRef = useRef<HTMLDivElement | null>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(true)
  // Committees with a known chair first (they carry the portrait), then the hook's order.
  const cards = committees
    .filter((c) => c.isCurrent !== false)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => Number(Boolean(b.c.chairName)) - Number(Boolean(a.c.chairName)) || a.i - b.i)
    .map(({ c }) => c)
    .slice(0, MAX_CARDS)
  const hasChairs = cards.some((c) => c.chairName)

  const update = useCallback(() => {
    const s = stripRef.current
    if (!s) return
    const x = Math.abs(s.scrollLeft)
    const max = s.scrollWidth - s.clientWidth
    setAtStart(x < 2)
    setAtEnd(x > max - 2)
  }, [])

  useEffect(() => {
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [update, cards.length])

  const step = (d: 1 | -1) => {
    const s = stripRef.current
    if (!s) return
    const card = s.querySelector<HTMLElement>('.hm-cc')
    const w = card ? card.getBoundingClientRect().width + 16 : 300
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // RTL strip: "previous" scrolls towards the start (right).
    s.scrollBy({ left: d * w * 2, behavior: smooth ? 'smooth' : 'auto' })
  }

  const committeeHref = (c: KnessetCommittee) => {
    const params = new URLSearchParams({ committee: String(c.id) })
    if (knessetNumber != null) params.set('knesset', String(knessetNumber))
    return `/knesset/committees?${params.toString()}`
  }

  return (
    <section className="hm-cm" aria-labelledby="hm-cm-h">
      <svg className="hm-deco hm-d-table" viewBox="0 0 440 520" aria-hidden="true" fill="none" stroke="#e6e8eb" strokeWidth={1.2}>
        <rect x="30" y="30" width="380" height="460" rx="190" />
        <rect x="80" y="80" width="280" height="360" rx="140" />
        <rect x="130" y="130" width="180" height="260" rx="90" />
      </svg>
      <div className="hm-wrap">
        <div className="hm-cm-top">
          <div className="hm-cm-side">
            <div className="hm-sec-title">
              <h2 id="hm-cm-h">ועדות הכנסת</h2>
              <Link href="/knesset/committees">לכל הוועדות</Link>
            </div>
            <CommitteeVotesPlaceholder />
          </div>
          <Link className="hm-cm-lead" href="/knesset/committees" aria-label="לעמוד ועדות הכנסת">
            <img
              src="/committees-home-page.png"
              alt="שולחן ועדת הכספים עם חברי הכנסת, ותמלול הדיון לצידו"
              width={1099}
              height={771}
              loading="lazy"
              decoding="async"
            />
          </Link>
        </div>

        {cards.length > 0 ? (
          <>
            <div className="hm-cm-bar">
              <button type="button" aria-label="הוועדות הקודמות" disabled={atStart} onClick={() => step(1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <button type="button" aria-label="הוועדות הבאות" disabled={atEnd} onClick={() => step(-1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
            </div>
            <div
              ref={stripRef}
              className="hm-cm-strip"
              role="list"
              aria-label={hasChairs ? 'יו״רי ועדות הכנסת' : 'ועדות הכנסת'}
              onScroll={update}
            >
              {cards.map((c) => {
                const cutout = cutoutFor(c.chairName)
                const photo = cutout?.src ?? c.chairImageUrl
                const last = shortDate(c.latestSessionAt)
                return (
                  <Link
                    key={c.id}
                    className="hm-cc"
                    role="listitem"
                    href={committeeHref(c)}
                    aria-label={`${c.name}${c.chairName ? ` — יו״ר: ${c.chairName}` : ''}. למידע על הועדה`}
                  >
                    <span className="hm-cc__body">
                      {c.committeeTypeDesc ? <span className="hm-cc__type">{c.committeeTypeDesc}</span> : null}
                      <b className="hm-cc__name">{c.name}</b>
                      {c.chairName ? <span className="hm-cc__chair">יו״ר: {c.chairName}</span> : null}
                      {c.sessionCount > 0 ? (
                        <span className="hm-cc__meta">
                          {c.sessionCount} ישיבות מתומללות{last ? ` · אחרונה ${last}` : ''}
                        </span>
                      ) : null}
                      <span className="hm-cc__go">
                        למידע על הועדה <span aria-hidden="true">←</span>
                      </span>
                    </span>
                    {photo ? (
                      <span className={cutout ? 'hm-cc__face is-cut' : 'hm-cc__face'} aria-hidden="true">
                        <img src={photo} alt="" loading="lazy" />
                      </span>
                    ) : null}
                    {cutout?.credit ? <small>{cutout.credit}</small> : null}
                  </Link>
                )
              })}
            </div>
          </>
        ) : null}
        <p className="hm-cm-note">
          {hasChairs ? `יו״ר הוועדה נכון ל־${todayLabel}. ` : ''}
          מקור: מאגר המידע הפתוח של הכנסת.
        </p>
      </div>
    </section>
  )
}
