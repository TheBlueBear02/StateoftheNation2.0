'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { GovSummary } from '../../lib/homeGovernment'
import { CountUp } from './CountUp'
import { useMediaQuery } from './useMediaQuery'
import { useReveal } from './useReveal'

const CARD_MS = 4500

type SquareTone = 'line' | 'grey' | 'blue' | 'pale'

/** Small square tally (one square per unit); squares run from the start (right) edge. */
function Squares({ cells, label }: { cells: { tone: SquareTone | string }[]; label: string }) {
  return (
    <span className="hm-gv-sq" role="img" aria-label={label}>
      {cells.map((c, i) =>
        c.tone === 'line' || c.tone === 'grey' || c.tone === 'blue' || c.tone === 'pale' ? (
          <i key={i} className={`is-${c.tone}`} />
        ) : (
          <i key={i} style={{ background: c.tone }} />
        ),
      )}
    </span>
  )
}

function repeat(n: number, tone: SquareTone): { tone: SquareTone }[] {
  return Array.from({ length: Math.max(0, n) }, () => ({ tone }))
}

/**
 * Every tally has one square per office. A count of people (30 ministers and deputies)
 * is scaled to that many squares by share, rounding by largest remainder.
 */
function scaled(parts: { count: number; tone: string }[], slots: number): { tone: string }[] {
  const total = parts.reduce((sum, p) => sum + p.count, 0)
  if (total <= 0 || slots <= 0) return []
  const shares = parts.map((p) => (p.count / total) * slots)
  const counts = shares.map(Math.floor)
  let left = slots - counts.reduce((a, b) => a + b, 0)
  const order = shares.map((s, i) => [s - Math.floor(s), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    counts[i]! += 1
    left -= 1
  }
  return parts.flatMap((p, i) => Array.from({ length: counts[i]! }, () => ({ tone: p.tone })))
}

function Stat({
  value,
  label,
  extra,
  children,
}: {
  value: number
  label: string
  extra?: string
  children: ReactNode
}) {
  return (
    <div className="hm-gv-stat">
      <div className="hm-gv-stat__v">
        <b><CountUp value={value} /></b>
        {extra ? <em>{extra}</em> : null}
      </div>
      <div className="hm-gv-stat__l">{label}</div>
      {children}
    </div>
  )
}

/**
 * Member card in the section's own language: photo, party-colour bar with the caption under it
 * (like the party split), and one square per member to step through them.
 */
function MemberCard({
  members,
  i,
  setI,
}: {
  members: GovSummary['members']
  i: number
  setI: (next: number | ((v: number) => number)) => void
}) {
  const [paused, setPaused] = useState(false)
  const reveal = useReveal<HTMLElement>()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const timer = useRef<number | null>(null)
  const n = members.length
  const idx = n ? i % n : 0

  useEffect(() => {
    if (n < 2 || paused || reduced) return
    timer.current = window.setTimeout(() => setI((v) => (v + 1) % n), CARD_MS)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [i, n, paused, reduced, setI])

  // Warm the next photo so the swap doesn't flash.
  const next = n ? members[(idx + 1) % n] : null
  useEffect(() => {
    if (!next?.imageUrl) return
    const img = new Image()
    img.src = next.imageUrl
  }, [next?.imageUrl])

  if (n === 0) return <div className="hm-gv-card is-empty" aria-hidden="true" />
  const m = members[idx]!

  return (
    <figure
      ref={reveal}
      className="hm-gv-card"
      style={{ ['--c' as string]: m.partyColor } as CSSProperties}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="hm-gv-card__photo">
        {m.imageUrl ? <img key={m.personId} src={m.imageUrl} alt="" /> : null}
      </div>
      <figcaption className="hm-gv-card__cap" aria-live="polite">
        <span className="hm-gv-card__party">{m.partyName ?? 'ללא שיוך'}</span>
        <strong>{m.fullName}</strong>
        <span className="hm-gv-card__role">{m.roleTitle}</span>
      </figcaption>
      <div className="hm-gv-card__nav" role="group" aria-label="חברי הממשלה">
        {members.map((x, k) => (
          <button
            key={x.personId}
            type="button"
            className={k === idx ? 'is-on' : undefined}
            style={{ ['--m' as string]: x.partyColor } as CSSProperties}
            title={x.fullName}
            aria-label={x.fullName}
            aria-current={k === idx ? 'true' : undefined}
            onClick={() => setI(k)}
          />
        ))}
      </div>
    </figure>
  )
}

export type GovernmentSectionProps = {
  governmentNumber: number | null
  officeCount: number
  summary: GovSummary
  loading: boolean
}

/** Homepage government section: party split, size tallies and a member card. */
export function GovernmentSection({
  governmentNumber,
  officeCount,
  summary,
  loading,
}: GovernmentSectionProps) {
  const { ministers, deputies, total, women, parties, members } = summary
  const revealBar = useReveal<HTMLUListElement>()
  const revealTop = useReveal<HTMLDivElement>()
  const revealBottom = useReveal<HTMLDivElement>()
  const empty = !loading && total === 0
  const womenPct = women != null && total > 0 ? Math.round((women / total) * 100) : null
  // Shared by the party bar's blocks and the member card.
  const [cardIndex, setCardIndex] = useState(0)
  const shownId = members.length ? members[cardIndex % members.length]!.personId : null

  return (
    <section className={loading && total === 0 ? 'hm-gv is-loading' : 'hm-gv'} aria-labelledby="hm-gv-h">
      <div className="hm-gv-deco" aria-hidden="true" />
      <div className="hm-wrap">
        <div className="hm-sec-title hm-gv-title">
          <h2 id="hm-gv-h">{governmentNumber != null ? `הממשלה ה־${governmentNumber}` : 'הממשלה'}</h2>
          <Link href="/government">לעמוד הממשלה</Link>
        </div>
        {empty ? null : (
          <div className="hm-gv-grid">
            <div className="hm-gv-main">
              <ul ref={revealBar} className="hm-gv-bar" aria-label="חברי הממשלה לפי מפלגה">
                {parties.map((p) => (
                  <li key={p.id} style={{ flexGrow: p.count, ['--c' as string]: p.color } as CSSProperties}>
                    <div className="hm-gv-bar__blocks" role="group" aria-label={p.name}>
                      {members.map((m, k) =>
                        m.partyId === p.id ? (
                          <button
                            key={m.personId}
                            type="button"
                            className={m.personId === shownId ? 'is-on' : undefined}
                            title={m.fullName}
                            aria-label={m.fullName}
                            aria-pressed={m.personId === shownId}
                            onClick={() => setCardIndex(k)}
                          />
                        ) : null,
                      )}
                    </div>
                    <span>{p.name}</span>
                    <b>{p.count}</b>
                  </li>
                ))}
              </ul>
              <div ref={revealTop} className="hm-gv-stats hm-gv-stats--3">
                <Stat value={officeCount} label="משרדים">
                  <Squares cells={repeat(officeCount, 'line')} label={`${officeCount} משרדים`} />
                </Stat>
                <Stat value={ministers} label="שרים">
                  <Squares
                    cells={[...repeat(ministers, 'grey'), ...repeat(officeCount - ministers, 'line')]}
                    label={`${ministers} שרים ב־${officeCount} משרדים`}
                  />
                </Stat>
                <Stat value={deputies} label="סגני שרים">
                  <Squares
                    cells={[...repeat(deputies, 'grey'), ...repeat(officeCount - deputies, 'line')]}
                    label={`${deputies} סגני שרים ב־${officeCount} משרדים`}
                  />
                </Stat>
              </div>
              <div ref={revealBottom} className="hm-gv-stats hm-gv-stats--2">
                {women != null ? (
                  <Stat value={women} label="נשים" extra={womenPct != null ? `${womenPct}%` : undefined}>
                    <Squares
                      cells={scaled(
                        [
                          { count: women, tone: 'blue' },
                          { count: total - women, tone: 'pale' },
                        ],
                        officeCount,
                      )}
                      label={`${women} נשים מתוך ${total} שרים וסגני שרים`}
                    />
                  </Stat>
                ) : null}
                <Stat value={parties.length} label="מפלגות">
                  <Squares
                    cells={scaled(
                      parties.map((p) => ({ count: p.count, tone: p.color })),
                      officeCount,
                    )}
                    label={`${total} שרים וסגני שרים לפי מפלגה: ${parties.map((p) => `${p.name} ${p.count}`).join(', ')}`}
                  />
                </Stat>
              </div>
            </div>
            <Link className="hm-gv-more" href="/government">
              <span className="hm-cell__btn">לעוד מידע על הממשלה</span>
            </Link>
            <MemberCard members={members} i={cardIndex} setI={setCardIndex} />
          </div>
        )}
      </div>
    </section>
  )
}
