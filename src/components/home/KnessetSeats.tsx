'use client'

import Link from 'next/link'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ARC_CENTER,
  ARC_VIEWBOX,
  SEAT_TREEMAP_OFF_FILL,
  layoutArcSeats,
  layoutSeatTreemap,
  seatTreemapInk,
  seatTreemapLabel,
  type CoalitionSource,
  type SeatParty,
} from '../../lib/homeKnesset'
import { ChartActions, KNESSET_DATA_URL } from '../charts/ChartActions'
import { useReveal } from './useReveal'

type Bloc = 'all' | 'coal' | 'opp'
const BLOC_NAME: Record<Bloc, string> = { all: 'כל הסיעות', coal: 'קואליציה', opp: 'אופוזיציה' }

export type KnessetSeatsProps = {
  knessetNumber: number | null
  parties: SeatParty[]
  source: CoalitionSource
  loading: boolean
  /** Section title + "לעמוד הכנסת" link. Off on /knesset, which has its own title. */
  showHeading?: boolean
  /** Share and source buttons over the arc. Off on the homepage. */
  showActions?: boolean
}

/** Knesset 120-seat arc with all / coalition / opposition / party filters (prototype r7). */
export function KnessetSeats({
  knessetNumber,
  parties,
  source,
  loading,
  showHeading = true,
  showActions = true,
}: KnessetSeatsProps) {
  const [bloc, setBloc] = useState<Bloc>('all')
  const [party, setParty] = useState<string | null>(null)
  const mapRef = useRef<HTMLDivElement | null>(null)
  const revealMap = useReveal<HTMLDivElement>()
  const revealArc = useReveal<HTMLElement>()
  const setMap = useCallback(
    (el: HTMLDivElement | null) => {
      mapRef.current = el
      revealMap(el)
    },
    [revealMap],
  )
  const [mapBox, setMapBox] = useState({ width: 0, height: 0 })
  const total = parties.reduce((sum, p) => sum + p.seats, 0)
  // While members load, draw a grey 120-seat placeholder so the section keeps its size.
  const seats = useMemo(() => layoutArcSeats(total || 120), [total])
  const hasBlocs = source !== 'none'

  useLayoutEffect(() => {
    const el = mapRef.current
    if (!el) return
    const measure = () => {
      const width = el.clientWidth
      const height = el.clientHeight
      setMapBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const blocks = useMemo(
    () => layoutSeatTreemap(
      parties.map((item) => ({ id: item.id, seats: item.seats })),
      mapBox.width,
      mapBox.height,
    ),
    [parties, mapBox.width, mapBox.height],
  )

  const isOn = (p: SeatParty) => (party ? p.id === party : bloc === 'all' || p.bloc === bloc)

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
          className={on ? 'hm-kn-seat' : 'hm-kn-seat is-dim'}
          style={{ ['--i' as string]: k } as CSSProperties}
        />,
      )
    }
  }

  return (
    <section
      className={showHeading ? 'hm-kn' : 'hm-kn hm-kn--bare'}
      aria-labelledby={showHeading ? 'hm-kn-h' : undefined}
      aria-label={showHeading ? undefined : 'מושבי הכנסת לפי סיעה'}
    >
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
          {showHeading ? (
            <div className="hm-sec-title hm-kn-title">
              <h2 id="hm-kn-h">{knessetNumber != null ? `הכנסת ה־${knessetNumber}` : 'הכנסת'}</h2>
              <Link href="/knesset">לעמוד הכנסת</Link>
            </div>
          ) : null}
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
          <div ref={setMap} className="hm-tm" role="group" aria-label="סיעות בכנסת" aria-busy={loading}>
            {blocks.map((block, i) => {
              const p = parties.find((item) => item.id === block.id)
              if (!p) return null
              const on = isOn(p)
              const label = seatTreemapLabel(block.width, block.height, p.name)
              return (
                <button
                  key={p.id}
                  type="button"
                  className={on ? `hm-tm__b is-${label}` : `hm-tm__b is-${label} is-off`}
                  aria-pressed={party === p.id}
                  aria-label={`${p.name}, ${p.seats} מושבים`}
                  title={`${p.name} · ${p.seats}`}
                  style={{
                    left: block.x,
                    top: block.y,
                    width: block.width,
                    height: block.height,
                    background: on ? p.color : SEAT_TREEMAP_OFF_FILL,
                    color: seatTreemapInk(p.color, on),
                    ['--i' as string]: i,
                  } as CSSProperties}
                  onClick={() => {
                    const next = party === p.id ? null : p.id
                    setParty(next)
                    if (next) setBloc('all')
                  }}
                >
                  {label === 'count' ? null : <span className="hm-tm__n">{p.name}</span>}
                  <b className="hm-tm__c">{p.seats}</b>
                </button>
              )
            })}
          </div>
          <figure ref={revealArc} className="hm-kn-arc">
            {showActions ? <ChartActions title="מושבי הכנסת לפי סיעה" source={KNESSET_DATA_URL} /> : null}
            <svg
              viewBox={`0 0 ${ARC_VIEWBOX.width} ${ARC_VIEWBOX.height}`}
              role="img"
              aria-label={`תרשים ${total} מושבי ${knessetNumber != null ? `הכנסת ה־${knessetNumber}` : 'הכנסת'} לפי סיעה`}
              aria-busy={loading}
            >
              {circles}
              {total > 0 ? (
                <>
                  <text className="hm-kn-tot" x={ARC_CENTER.x} y={ARC_CENTER.y - 30}>
                    {total}
                  </text>
                  <text className="hm-kn-lab" x={ARC_CENTER.x} y={ARC_CENTER.y - 8}>
                    חברי כנסת
                  </text>
                </>
              ) : null}
            </svg>
          </figure>
        </div>
      </div>
    </section>
  )
}
