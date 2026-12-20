'use client'

import { useCallback, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import {
  buildYScale,
  formatNumber,
  tickDecimals,
  type YScale,
} from '../charts/chartMath'
import { useChartScrub } from '../charts/useChartScrub'
import { useElementSize } from '../charts/useElementSize'
import { useMediaQuery } from '../home/useMediaQuery'
import {
  historyLabelIndexes,
  type GovernmentHistoryPoint,
} from '../../lib/governmentHistory'

export type HistorySeriesKey = 'offices' | 'people' | 'women'

export const HISTORY_SERIES: {
  key: HistorySeriesKey
  label: string
  buttonLabel: string
  unit: string
  value: (point: GovernmentHistoryPoint) => number | null
}[] = [
  {
    key: 'offices',
    label: 'משרדים',
    buttonLabel: 'מספר משרדים',
    unit: '',
    value: (point) => point.officeCount,
  },
  {
    key: 'people',
    label: 'שרים וסגני שרים',
    buttonLabel: 'מספר שרים וסגני שרים',
    unit: '',
    value: (point) => point.peopleCount,
  },
  {
    key: 'women',
    label: 'אחוז נשים',
    buttonLabel: 'אחוז נשים בממשלה',
    unit: '%',
    value: (point) => point.womenPct,
  },
]

const RULE = '#e2e4e8'
const INK = '#14171c'
const BLUE = '#4890fd'

type GovernmentHistoryPlotProps = {
  points: GovernmentHistoryPoint[]
  series: HistorySeriesKey
  selected: number
  onSelect: (index: number) => void
  label: string
  className?: string
}

function linePath(
  points: GovernmentHistoryPoint[],
  valueOf: (point: GovernmentHistoryPoint) => number | null,
  xAt: (index: number) => number,
  yAt: (value: number) => number,
): string {
  let d = ''
  let drawing = false
  points.forEach((point, index) => {
    const value = valueOf(point)
    if (value == null) {
      drawing = false
      return
    }
    d += `${drawing ? 'L' : 'M'}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`
    drawing = true
  })
  return d
}

function yOn(scale: YScale, value: number, top: number, plotH: number): number {
  return top + plotH * (1 - (value - scale.min) / (scale.max - scale.min || 1))
}

/** Keep every couple-year mark, moving a label to a lower row when it would overlap. */
function staggerYearLabels(
  xs: number[],
  labels: (string | null)[],
  charWidth: number,
  gap: number,
  rows: number,
): { index: number; row: number }[] {
  const candidates = labels.flatMap((label, index) => (label ? [index] : []))
  const placed: { index: number; row: number }[] = []
  const rightEdge = Array.from({ length: rows }, () => -Infinity)

  const halfOf = (index: number) => Math.max((labels[index]?.length ?? 0) * charWidth, 16) / 2
  const fits = (index: number, row: number) => xs[index]! - halfOf(index) >= rightEdge[row]! + gap
  const freeRow = (index: number) => rightEdge.findIndex((_, row) => fits(index, row))

  const place = (index: number, row: number) => {
    rightEdge[row] = xs[index]! + halfOf(index)
    placed.push({ index, row })
  }

  for (const index of candidates) {
    const row = freeRow(index)
    if (row < 0) continue
    place(index, row)
  }

  const last = candidates[candidates.length - 1]
  if (last != null && !placed.some((item) => item.index === last)) {
    for (let i = placed.length - 1; i >= 0; i--) {
      const previous = placed[i]!
      if (previous.index === candidates[0]) break
      const half = halfOf(previous.index)
      if (xs[previous.index]! + half + gap > xs[last]! - halfOf(last)) {
        placed.splice(i, 1)
      }
    }
    rightEdge.fill(-Infinity)
    for (const item of placed) {
      rightEdge[item.row] = xs[item.index]! + halfOf(item.index)
    }
    const row = freeRow(last)
    place(last, row < 0 ? rows - 1 : row)
  }

  return placed
}

/** One government index across terms, with year and value labels every couple of years. */
export function GovernmentHistoryPlot({
  points,
  series,
  selected,
  onSelect,
  label,
  className,
}: GovernmentHistoryPlotProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const { width: W, height: H } = useElementSize(hostRef)
  const n = points.length
  const spec = HISTORY_SERIES.find((item) => item.key === series) ?? HISTORY_SERIES[0]!
  const wide = W >= 560
  const gutter = wide ? 46 : 38
  const right = 16
  const top = 18
  const yearRows = wide ? 2 : 3
  const bottom = wide ? 44 : 58
  const plotW = Math.max(1, W - gutter - right)
  const plotH = Math.max(1, H - top - bottom)

  const xAt = useCallback(
    (index: number) => gutter + (n > 1 ? (plotW * index) / (n - 1) : plotW / 2),
    [gutter, n, plotW],
  )

  const indexAtX = useCallback(
    (x: number) => {
      if (n <= 1) return 0
      return Math.round(((x - gutter) / plotW) * (n - 1))
    },
    [gutter, n, plotW],
  )

  const scrub = useChartScrub({
    start: 0,
    end: n,
    selected,
    onSelect,
    indexAtX,
  })
  const [markerOn, setMarkerOn] = useState(false)
  const pointerInside = useRef(false)
  const pointerDown = useRef(false)
  const keyboardFocus = useRef(false)
  const phone = useMediaQuery('(max-width: 640px)')
  const showMarker = markerOn || phone

  const hideMarkerIfIdle = () => {
    if (!pointerInside.current && !pointerDown.current && !keyboardFocus.current) {
      setMarkerOn(false)
    }
  }

  const onPointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    pointerInside.current = true
    setMarkerOn(true)
  }

  const onPointerLeave = () => {
    pointerInside.current = false
    hideMarkerIfIdle()
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointerDown.current = true
    setMarkerOn(true)
    scrub.onPointerDown(event)
  }

  const onPointerUp = () => {
    pointerDown.current = false
    scrub.onPointerUp()
    hideMarkerIfIdle()
  }

  const onFocus = () => {
    keyboardFocus.current = Boolean(hostRef.current?.matches(':focus-visible'))
    if (keyboardFocus.current) setMarkerOn(true)
  }

  const onBlur = () => {
    keyboardFocus.current = false
    hideMarkerIfIdle()
  }

  const scale = useMemo(() => {
    const values = points.flatMap((point) => {
      const value = spec.value(point)
      return value == null ? [] : [value]
    })
    return buildYScale(values, wide ? 4 : 3, true)
  }, [points, spec, wide])

  const sel = n === 0 ? 0 : Math.min(Math.max(selected, 0), n - 1)

  let body: ReactNode = null
  if (W > 0 && H > 0 && n > 0) {
    const dec = tickDecimals(scale.step)
    const cadence = historyLabelIndexes(points.map((point) => point.year))
    const valueGap = wide ? 56 : 72
    const valueIndexes: number[] = []
    for (const index of cadence) {
      if (spec.value(points[index]!) == null) continue
      if (valueIndexes.some((kept) => Math.abs(xAt(kept) - xAt(index)) < valueGap)) continue
      valueIndexes.push(index)
    }

    const labelX = (index: number, text: string) => {
      const width = Math.max(16, text.length * 7)
      return Math.min(Math.max(xAt(index), gutter + width / 2), W - right - width / 2)
    }
    const labels: { key: string; x: number; y: number; text: string; on: boolean }[] = []
    const placeLabel = (index: number, on: boolean) => {
      const value = spec.value(points[index]!)
      if (value == null) return
      const text = `${formatNumber(value, 0)}${spec.unit}`
      const py = yOn(scale, value, top, plotH)
      const slots = on ? [py - 10, py + 18, py - 24, py + 30] : [py - 8, py + 16, py - 22]
      const width = Math.max(16, text.length * 7)
      const x = labelX(index, text)
      const slot = slots.find((y) => {
        if (y < top + 8 || y > H - bottom - 2) return false
        return labels.every((kept) => {
          const keptWidth = Math.max(16, kept.text.length * 7)
          return Math.abs(kept.x - x) > (width + keptWidth) / 2 + 4 || Math.abs(kept.y - y) > 16
        })
      })
      if (slot == null && !on) return
      labels.push({ key: on ? 'marker' : `v${index}`, x, y: slot ?? Math.max(top + 10, py - 10), text, on })
    }
    for (const index of valueIndexes) {
      if (showMarker && index === sel) continue
      placeLabel(index, false)
    }
    if (showMarker) placeLabel(sel, true)

    const xs = points.map((_, index) => xAt(index))
    const yearLabels = points.map((point, index) =>
      cadence.includes(index) && point.year != null ? String(point.year) : null,
    )
    const pickedYears = staggerYearLabels(xs, yearLabels, wide ? 6.4 : 6.6, 3, yearRows)
    const path = linePath(points, spec.value, xAt, (value) => yOn(scale, value, top, plotH))
    const baseY = yOn(scale, scale.min, top, plotH)
    const selectedValue = spec.value(points[sel]!)

    body = (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {scale.ticks.map((tick, k) => {
          const y = yOn(scale, tick, top, plotH)
          return (
            <g key={`t${k}`}>
              <line
                x1={gutter}
                x2={W - right}
                y1={y}
                y2={y}
                stroke={k === 0 ? 'none' : RULE}
                strokeWidth={0.8}
              />
              <text x={gutter - 6} y={y + 4} textAnchor="end">
                {formatNumber(tick, dec)}
                {spec.unit}
              </text>
            </g>
          )
        })}
        {markerOn ? (
          <line x1={xAt(sel)} x2={xAt(sel)} y1={top} y2={H - bottom} stroke="#c9ccd2" strokeWidth={1} />
        ) : null}
        {path ? (
          <path
            d={path}
            fill="none"
            stroke={BLUE}
            strokeWidth={2.4}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        {valueIndexes.map((index) => {
          const value = spec.value(points[index]!)
          if (value == null || (showMarker && index === sel)) return null
          return (
            <circle
              key={`d${index}`}
              cx={xAt(index)}
              cy={yOn(scale, value, top, plotH)}
              r={3.2}
              fill={BLUE}
              stroke="#fff"
              strokeWidth={1.5}
            />
          )
        })}
        {showMarker && selectedValue != null ? (
          <circle
            cx={xAt(sel)}
            cy={yOn(scale, selectedValue, top, plotH)}
            r={5.5}
            fill={INK}
            stroke="#fff"
            strokeWidth={2}
          />
        ) : null}
        {labels.map((item) => (
          <text key={item.key} x={item.x} y={item.y} textAnchor="middle" className={item.on ? 'ghp-sv' : 'ghp-vl'}>
            {item.text}
          </text>
        ))}
        <line x1={gutter} x2={W - right} y1={baseY} y2={baseY} stroke={INK} strokeWidth={1} />
        {pickedYears.map((item) => (
          <text
            key={item.index}
            x={xs[item.index]}
            y={H - 12 - (yearRows - 1 - item.row) * 16}
            textAnchor="middle"
            className="ghp-yr"
          >
            {yearLabels[item.index]}
          </text>
        ))}
      </svg>
    )
  }

  return (
    <div
      ref={hostRef}
      className={className ? `ghp ${className}` : 'ghp'}
      tabIndex={0}
      role="group"
      aria-label={`${label}. חיצי המקלדת מזיזים את הממשלה הנבחרת`}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onPointerMove={scrub.onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={scrub.onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {body}
    </div>
  )
}
