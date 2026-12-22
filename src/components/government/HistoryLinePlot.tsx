'use client'

import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import {
  buildYScale,
  formatNumber,
  tickDecimals,
  type YScale,
} from '../charts/chartMath'
import { useChartScrub } from '../charts/useChartScrub'
import { useElementSize } from '../charts/useElementSize'
import { historyLabelIndexes } from '../../lib/governmentHistory'

const RULE = '#e2e4e8'
const INK = '#14171c'
const BLUE = '#4890fd'

export type HistoryLinePoint = {
  year: number | null
  value: number | null
}

type HistoryLinePlotProps = {
  points: HistoryLinePoint[]
  /** Printed right after each value, e.g. `%`. */
  unit?: string
  decimals?: number
  /** null while the reader is not pointing at the chart. */
  selected: number | null
  onSelect: (index: number | null) => void
  label: string
  /** What the arrow keys move, for screen readers. */
  keyTarget: string
  className?: string
}

function linePath(
  points: HistoryLinePoint[],
  xAt: (index: number) => number,
  yAt: (value: number) => number,
): string {
  let d = ''
  let drawing = false
  points.forEach((point, index) => {
    const value = point.value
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

/** One line over time, with year and value labels every couple of years. The newest value is always labeled. */
export function HistoryLinePlot({
  points,
  unit = '',
  decimals = 0,
  selected,
  onSelect,
  label,
  keyTarget,
  className,
}: HistoryLinePlotProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const { width: W, height: H } = useElementSize(hostRef)
  const n = points.length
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
  const scale = useMemo(() => {
    const values = points.flatMap((point) => {
      return point.value == null ? [] : [point.value]
    })
    return buildYScale(values, wide ? 4 : 3, true)
  }, [points, wide])

  const sel = selected == null || n === 0 ? null : Math.min(Math.max(selected, 0), n - 1)

  let body: ReactNode = null
  if (W > 0 && H > 0 && n > 0) {
    const dec = tickDecimals(scale.step)
    const cadence = historyLabelIndexes(points.map((point) => point.year))
    const valueGap = wide ? 56 : 72
    // The newest value is picked first, so an older label can never push it out.
    const newest = points.findLastIndex((point) => point.value != null)
    const valueIndexes: number[] = newest >= 0 ? [newest] : []
    for (const index of cadence) {
      if (index === newest || points[index]!.value == null) continue
      if (valueIndexes.some((kept) => Math.abs(xAt(kept) - xAt(index)) < valueGap)) continue
      valueIndexes.push(index)
    }

    const labelX = (index: number, text: string) => {
      const width = Math.max(16, text.length * 7)
      return Math.min(Math.max(xAt(index), gutter + width / 2), W - right - width / 2)
    }
    const labels: { key: string; x: number; y: number; text: string; on: boolean }[] = []
    const placeLabel = (index: number, on: boolean) => {
      const value = points[index]!.value
      if (value == null) return
      const text = `${formatNumber(value, decimals)}${unit}`
      const py = yOn(scale, value, top, plotH)
      const slots = on ? [py - 10, py + 18, py - 26, py + 30] : [py - 8, py + 16, py - 22]
      const width = Math.max(16, text.length * 7)
      const x = labelX(index, text)
      const slot = slots.find((y) => {
        // The newest label may use the space above the plot, clear of a rising line.
        if (y < (index === newest ? 10 : top + 8) || y > H - bottom - 2) return false
        return labels.every((kept) => {
          const keptWidth = Math.max(16, kept.text.length * 7)
          return Math.abs(kept.x - x) > (width + keptWidth) / 2 + 4 || Math.abs(kept.y - y) > 16
        })
      })
      if (slot == null && !on && index !== newest) return
      labels.push({ key: on ? 'marker' : `v${index}`, x, y: slot ?? Math.max(top + 10, py - 10), text, on })
    }
    if (newest >= 0 && newest !== sel) placeLabel(newest, false)
    if (sel != null) placeLabel(sel, true)
    for (const index of valueIndexes) {
      if (index === newest || index === sel) continue
      placeLabel(index, false)
    }

    const xs = points.map((_, index) => xAt(index))
    const yearLabels = points.map((point, index) =>
      cadence.includes(index) && point.year != null ? String(point.year) : null,
    )
    const pickedYears = staggerYearLabels(xs, yearLabels, wide ? 6.4 : 6.6, 3, yearRows)
    const path = linePath(points, xAt, (value) => yOn(scale, value, top, plotH))
    const baseY = yOn(scale, scale.min, top, plotH)
    const selectedValue = sel == null ? null : points[sel]!.value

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
                {unit}
              </text>
            </g>
          )
        })}
        {sel != null ? (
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
          const value = points[index]!.value
          if (value == null || index === sel) return null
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
        {sel != null && selectedValue != null ? (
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
      aria-label={`${label}. חיצי המקלדת מזיזים את ${keyTarget}`}
      {...scrub}
    >
      {body}
    </div>
  )
}
