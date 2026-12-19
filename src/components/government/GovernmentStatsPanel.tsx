'use client'

import { type CSSProperties, type ReactNode } from 'react'
import type { GovSummary } from '../../lib/homeGovernment'
import { CountUp } from '../home/CountUp'
import { useReveal } from '../home/useReveal'

type SquareTone = 'line' | 'grey' | 'blue' | 'pale'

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
        <b>
          <CountUp value={value} />
        </b>
        {extra ? <em>{extra}</em> : null}
      </div>
      <div className="hm-gv-stat__l">{label}</div>
      {children}
    </div>
  )
}

export type GovernmentStatsPanelProps = {
  officeCount: number
  summary: GovSummary
  /** When set, party-bar segment buttons highlight the selected member. */
  activePersonId?: number | null
  onSelectMember?: (index: number) => void
  /**
   * `inline` — names under each party column (homepage).
   * `legend` — color bar only; names wrap below as chips (government page).
   */
  partyLabels?: 'inline' | 'legend'
  /**
   * `all` — strip + tallies (default).
   * `strip` — party bar (+ legend) only.
   * `tallies` — numeric grids only (aligns with the member card on the homepage).
   */
  blocks?: 'all' | 'strip' | 'tallies'
}

/** Party split and numeric tally grid (homepage government section). */
export function GovernmentStatsPanel({
  officeCount,
  summary,
  activePersonId = null,
  onSelectMember,
  partyLabels = 'inline',
  blocks = 'all',
}: GovernmentStatsPanelProps) {
  const { ministers, deputies, total, women, parties, members } = summary
  const revealBar = useReveal<HTMLUListElement>()
  const revealLegend = useReveal<HTMLUListElement>()
  const revealTop = useReveal<HTMLDivElement>()
  const revealBottom = useReveal<HTMLDivElement>()
  const womenPct = women != null && total > 0 ? Math.round((women / total) * 100) : null
  const legend = partyLabels === 'legend'
  const showStrip = blocks === 'all' || blocks === 'strip'
  const showTallies = blocks === 'all' || blocks === 'tallies'

  return (
    <div className={blocks === 'all' ? 'hm-gv-main' : `hm-gv-main hm-gv-main--${blocks}`}>
      {showStrip ? (
        <>
          <ul
            ref={revealBar}
            className={legend ? 'hm-gv-bar hm-gv-bar--legend' : 'hm-gv-bar'}
            aria-label="חברי הממשלה לפי מפלגה"
          >
            {parties.map((p) => (
              <li key={p.id} style={{ flexGrow: p.count, ['--c' as string]: p.color } as CSSProperties}>
                <div className="hm-gv-bar__blocks" role="group" aria-label={p.name}>
                  {members.map((m, k) =>
                    m.partyId === p.id ? (
                      <button
                        key={m.personId}
                        type="button"
                        className={m.personId === activePersonId ? 'is-on' : undefined}
                        title={m.fullName}
                        aria-label={m.fullName}
                        aria-pressed={m.personId === activePersonId}
                        onClick={() => onSelectMember?.(k)}
                      />
                    ) : null,
                  )}
                </div>
                {legend ? null : (
                  <>
                    <span>{p.name}</span>
                    <b>{p.count}</b>
                  </>
                )}
              </li>
            ))}
          </ul>
          {legend ? (
            <ul ref={revealLegend} className="hm-gv-legend" aria-label="מפלגות בממשלה">
              {parties.map((p) => (
                <li key={p.id} style={{ ['--c' as string]: p.color } as CSSProperties}>
                  <i aria-hidden="true" />
                  <span>{p.name}</span>
                  <b>{p.count}</b>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {showTallies ? (
        <>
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
        </>
      ) : null}
    </div>
  )
}