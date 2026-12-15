'use client'

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import {
  ARC_CENTER,
  ARC_VIEWBOX,
  layoutArcSeats,
  type CoalitionSource,
  type SeatParty,
} from '../../lib/homeKnesset'

type Bloc = 'all' | 'coal' | 'opp'
const BLOC_NAME: Record<Bloc, string> = { all: 'כל הסיעות', coal: 'קואליציה', opp: 'אופוזיציה' }

export type KnessetSeatsProps = {
  knessetNumber: number | null
  parties: SeatParty[]
  source: CoalitionSource
  governmentNumber: number | null
  governmentStart: string | null
  todayLabel: string
  loading: boolean
}

function dmy(iso: string | null): string | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null
}

/** Knesset 120-seat arc with all / coalition / opposition / party filters (prototype r7). */
export function KnessetSeats({
  knessetNumber,
  parties,
  source,
  governmentNumber,
  governmentStart,
  todayLabel,
  loading,
}: KnessetSeatsProps) {
  const [bloc, setBloc] = useState<Bloc>('all')
  const [party, setParty] = useState<string | null>(null)
  const total = parties.reduce((sum, p) => sum + p.seats, 0)
  // While members load, draw a grey 120-seat placeholder so the section keeps its size.
  const seats = useMemo(() => layoutArcSeats(total || 120), [total])
  const hasBlocs = source !== 'none'

  const isOn = (p: SeatParty) => (party ? p.id === party : bloc === 'all' || p.bloc === bloc)
  const selected = party ? parties.find((p) => p.id === party) ?? null : null
  const readName = selected ? selected.name : BLOC_NAME[bloc]
  const readNum = selected
    ? selected.seats
    : parties.filter(isOn).reduce((sum, p) => sum + p.seats, 0)

  const circles: ReactNode[] = []
  if (total === 0) {
    seats.forEach((seat, i) =>
      circles.push(<circle key={`ph-${i}`} cx={seat.x.toFixed(1)} cy={seat.y.toFixed(1)} r={8} fill="#eceef1" />),
    )
  }
  let k = 0
  for (const p of parties) {
    const on = isOn(p)
    for (let s = 0; s < p.seats; s++) {
      const seat = seats[k++]
      if (!seat) break
      circles.push(
        <circle
          key={`${p.id}-${s}`}
          cx={seat.x.toFixed(1)}
          cy={seat.y.toFixed(1)}
          r={8}
          fill={p.color}
          className={on ? undefined : 'is-dim'}
        />,
      )
    }
  }

  let note: string
  if (source === 'government' && governmentNumber != null) {
    const start = dmy(governmentStart)
    note = `קואליציה לפי הרכב הממשלה ה־${governmentNumber}${start ? ` (${start})` : ''}.`
  } else if (source === 'db') {
    note = 'קואליציה ואופוזיציה לפי סימון הסיעות במאגר.'
  } else {
    note = 'אין עדיין נתוני קואליציה לכנסת זו.'
  }
  note += ` נכון ל־${todayLabel}.`

  return (
    <section className="hm-kn" aria-labelledby="hm-kn-h">
      {knessetNumber != null ? (
        <div className="hm-deco hm-d-num" aria-hidden="true">
          {knessetNumber}
        </div>
      ) : null}
      <svg className="hm-deco hm-d-arcs" viewBox="0 0 640 640" aria-hidden="true" fill="none" stroke="#e6e8eb" strokeWidth={1.2}>
        <circle cx="0" cy="640" r="170" />
        <circle cx="0" cy="640" r="250" />
        <circle cx="0" cy="640" r="330" />
        <circle cx="0" cy="640" r="410" className="far" />
        <circle cx="0" cy="640" r="490" className="far" />
        <circle cx="0" cy="640" r="570" className="far" />
      </svg>
      <div className="hm-wrap">
        <div className="hm-kn-grid">
          <div className="hm-sec-title hm-kn-title">
            <h2 id="hm-kn-h">{knessetNumber != null ? `הכנסת ה־${knessetNumber}` : 'הכנסת'}</h2>
            <Link href="/knesset">לעמוד הכנסת</Link>
          </div>
          {hasBlocs ? (
            <div className="hm-seg" role="group" aria-label="סינון לפי גוש">
              {(['all', 'coal', 'opp'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={!party && bloc === b}
                  onClick={() => {
                    setBloc(b)
                    setParty(null)
                  }}
                >
                  {b === 'all' ? 'הכל' : BLOC_NAME[b]}
                </button>
              ))}
            </div>
          ) : null}
          <ul className="hm-chips" aria-label="סיעות בכנסת">
            {parties.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={isOn(p) ? 'hm-pc' : 'hm-pc is-dim'}
                  aria-pressed={party === p.id}
                  aria-label={`${p.name}, ${p.seats} מושבים`}
                  style={{ ['--c' as string]: p.color }}
                  onClick={() => {
                    const next = party === p.id ? null : p.id
                    setParty(next)
                    if (next) setBloc('all')
                  }}
                >
                  <i />
                  <span>{p.name}</span>
                  <b>{p.seats}</b>
                </button>
              </li>
            ))}
          </ul>
          <figure className="hm-kn-arc">
            <svg
              viewBox={`0 0 ${ARC_VIEWBOX.width} ${ARC_VIEWBOX.height}`}
              role="img"
              aria-label={`תרשים ${total} מושבי ${knessetNumber != null ? `הכנסת ה־${knessetNumber}` : 'הכנסת'} לפי סיעה`}
              aria-busy={loading}
            >
              {circles}
              {total > 0 ? (
                <>
                  <text className="hm-kn-tot" x={ARC_CENTER.x} y={ARC_CENTER.y - 34}>
                    {total}
                  </text>
                  <text className="hm-kn-lab" x={ARC_CENTER.x} y={ARC_CENTER.y - 8}>
                    חברי כנסת
                  </text>
                </>
              ) : null}
            </svg>
            {total > 0 ? (
              <figcaption className="hm-kn-read" aria-live="polite">
                {selected ? <i style={{ background: selected.color }} aria-hidden="true" /> : null}
                <span>
                  {readName} · {readNum} מושבים
                </span>
              </figcaption>
            ) : null}
          </figure>
          <p className="hm-kn-note">{note}</p>
        </div>
      </div>
    </section>
  )
}
