'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { GovSummary } from '../../lib/homeGovernment'
import { useMediaQuery } from './useMediaQuery'

const CARD_MS = 4500

function dmy(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null
}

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
        <b>{value}</b>
        {extra ? <em>{extra}</em> : null}
      </div>
      <div className="hm-gv-stat__l">{label}</div>
      {children}
    </div>
  )
}

/** Member card: photo, party, name, role; steps through every member like stories. */
function MemberCard({ members }: { members: GovSummary['members'] }) {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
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
  }, [i, n, paused, reduced])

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
      className="hm-gv-card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="hm-gv-card__bars" role="group" aria-label="חברי הממשלה">
        {members.map((x, k) => (
          <button
            key={x.personId}
            type="button"
            className={k === idx ? 'is-on' : undefined}
            aria-label={x.fullName}
            aria-current={k === idx ? 'true' : undefined}
            onClick={() => setI(k)}
          >
            <span />
          </button>
        ))}
      </div>
      {m.imageUrl ? (
        <img key={m.personId} className="hm-gv-card__img" src={m.imageUrl} alt="" />
      ) : null}
      <figcaption className="hm-gv-card__cap" aria-live="polite">
        {m.partyName ? <span className="hm-gv-card__party">{m.partyName}</span> : null}
        <strong>{m.fullName}</strong>
        <span className="hm-gv-card__role">{m.roleTitle}</span>
      </figcaption>
    </figure>
  )
}

export type GovernmentSectionProps = {
  governmentNumber: number | null
  startDate: string | null
  officeCount: number
  summary: GovSummary
  loading: boolean
}

/** Homepage government section: party split, size tallies and a member card. */
export function GovernmentSection({
  governmentNumber,
  startDate,
  officeCount,
  summary,
  loading,
}: GovernmentSectionProps) {
  const { ministers, deputies, total, women, parties, members } = summary
  const started = dmy(startDate)
  const sub = [governmentNumber != null ? `הממשלה ה־${governmentNumber}` : null, started ? `הוקמה ב־${started}` : null]
    .filter(Boolean)
    .join(' · ')
  const empty = !loading && total === 0
  const womenPct = women != null && total > 0 ? Math.round((women / total) * 100) : null

  return (
    <section className={loading && total === 0 ? 'hm-gv is-loading' : 'hm-gv'} aria-labelledby="hm-gv-h">
      <div className="hm-gv-deco" aria-hidden="true" />
      <div className="hm-wrap">
        <div className="hm-sec-title hm-gv-title">
          <h2 id="hm-gv-h">הממשלה</h2>
          {sub ? <span className="hm-gv-sub">{sub}</span> : null}
          <Link href="/government">לעמוד הממשלה</Link>
        </div>
        {empty ? null : (
          <div className="hm-gv-grid">
            <div className="hm-gv-main">
              <ul className="hm-gv-bar" aria-label="חברי הממשלה לפי מפלגה">
                {parties.map((p) => (
                  <li key={p.id} style={{ flexGrow: p.count, ['--c' as string]: p.color } as CSSProperties}>
                    <i aria-hidden="true" />
                    <span>{p.name}</span>
                    <b>{p.count}</b>
                  </li>
                ))}
              </ul>
              <div className="hm-gv-stats hm-gv-stats--3">
                <Stat value={officeCount} label="משרדים">
                  <Squares cells={repeat(officeCount, 'line')} label={`${officeCount} משרדים`} />
                </Stat>
                <Stat value={ministers} label="שרים">
                  <Squares cells={repeat(ministers, 'grey')} label={`${ministers} שרים`} />
                </Stat>
                <Stat value={deputies} label="סגני שרים">
                  <Squares
                    cells={[...repeat(deputies, 'grey'), ...repeat(officeCount - deputies, 'line')]}
                    label={`${deputies} סגני שרים ב־${officeCount} משרדים`}
                  />
                </Stat>
              </div>
              <div className="hm-gv-stats hm-gv-stats--2">
                {women != null ? (
                  <Stat value={women} label="נשים" extra={womenPct != null ? `${womenPct}%` : undefined}>
                    <Squares
                      cells={[...repeat(women, 'blue'), ...repeat(total - women, 'pale')]}
                      label={`${women} נשים מתוך ${total} שרים וסגני שרים`}
                    />
                  </Stat>
                ) : null}
                <Stat value={parties.length} label="מפלגות">
                  <Squares
                    cells={parties.flatMap((p) => Array.from({ length: p.count }, () => ({ tone: p.color })))}
                    label={`${total} שרים וסגני שרים לפי מפלגה: ${parties.map((p) => `${p.name} ${p.count}`).join(', ')}`}
                  />
                </Stat>
              </div>
            </div>
            <MemberCard members={members} />
          </div>
        )}
      </div>
    </section>
  )
}
