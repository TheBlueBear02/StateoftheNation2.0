'use client'

import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import {
  buildYScale,
  chartInsets,
  formatNumber,
  thinLabels,
  tickDecimals,
} from './chartMath'
import { useChartScrub } from './useChartScrub'
import { useElementSize } from './useElementSize'

export type { TimeSeriesKind } from './chartMath'
import type { TimeSeriesKind } from './chartMath'

export type TimeSeriesPoint = {
  /** Short x-axis label (null = no tick at this point). */
  axisLabel: string | null
  value: number
}

export type TimeSeriesChartProps = {
  kind: TimeSeriesKind
  points: TimeSeriesPoint[]
  /** Visible window: [start, points.length). */
  start?: number
  selected: number
  onSelect: (index: number) => void
  decimals?: number
  /** Accessible name; keyboard instructions are appended. */
  label: string
  /** Max y tick intervals (SPEC: 3 on phones, 6 on desktop). Defaults by width. */
  maxTicks?: number
  /** Left gutter for y labels; defaults per SPEC (36 / 46px). */
  gutter?: number
  /** Bar value labels: `auto` (SPEC rule) or `sparse` (first, max and selected). */
  valueLabels?: 'auto' | 'sparse'
  /** Fill under the line. */
  area?: boolean
  onInteract?: () => void
  className?: string
}

const BLUE = '#4890fd'
const PALE = '#bcd3fb'
const INK = '#14171c'
const RULE = '#e2e4e8'

/**
 * Plain-SVG bar/line chart sized from its container (ResizeObserver), with
 * tap/drag/hover/keyboard scrubbing. Font sizes are real pixels (no viewBox scaling).
 */
export function TimeSeriesChart({
  kind,
  points,
  start = 0,
  selected,
  onSelect,
  decimals = 0,
  label,
  maxTicks,
  gutter,
  valueLabels = 'auto',
  area = false,
  onInteract,
  className,
}: TimeSeriesChartProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const { width: W, height: H } = useElementSize(hostRef)
  const end = points.length
  const n = Math.max(0, end - start)
  const wide = W >= 560
  const insets = chartInsets(W, kind, gutter)
  const plotW = Math.max(1, W - insets.left - insets.right)
  const plotH = Math.max(1, H - insets.top - insets.bottom)
  const isBar = kind === 'bar'
  const slot = n > 0 ? plotW / n : plotW

  const xAt = useCallback(
    (i: number) =>
      isBar
        ? insets.left + slot * (i - start + 0.5)
        : insets.left + (n > 1 ? (plotW * (i - start)) / (n - 1) : plotW / 2),
    [insets.left, isBar, n, plotW, slot, start],
  )

  const indexAtX = useCallback(
    (x: number) => {
      const rel = x - insets.left
      const i = isBar ? Math.floor(rel / slot) : Math.round(rel / (n > 1 ? plotW / (n - 1) : 1))
      return start + i
    },
    [insets.left, isBar, n, plotW, slot, start],
  )

  const scrub = useChartScrub({ start, end, selected, onSelect, indexAtX, onInteract })

  const visible = useMemo(() => points.slice(start, end).map((p) => p.value), [end, points, start])
  const tickBudget =
    maxTicks ?? Math.max(2, Math.min(wide ? 6 : 3, Math.floor(plotH / 52) || 2))
  const scale = useMemo(
    () => buildYScale(visible, tickBudget, isBar),
    [isBar, tickBudget, visible],
  )
  const yAt = (v: number) =>
    insets.top + plotH * (1 - (v - scale.min) / (scale.max - scale.min || 1))
  const tickDec = tickDecimals(scale.step)

  let svgBody: ReactNode = null
  if (W > 0 && H > 0 && n > 0) {
    const grid = scale.ticks.map((t, k) => {
      const y = yAt(t)
      return (
        <g key={`t${k}`}>
          <line
            x1={insets.left}
            x2={W - insets.right}
            y1={y}
            y2={y}
            stroke={k === 0 ? INK : RULE}
            strokeWidth={k === 0 ? 1 : 0.8}
          />
          <text x={insets.left - 6} y={y + 4} textAnchor="end">
            {formatNumber(t, tickDec)}
          </text>
        </g>
      )
    })

    const sel = selected < start || selected >= end ? end - 1 : selected
    let marks: ReactNode
    if (isBar) {
      const gap = Math.min(8, Math.max(3, slot * 0.16))
      const bw = Math.max(1, Math.min(slot - gap, 64))
      const maxIdx = visible.indexOf(Math.max(...visible)) + start
      const showAll = valueLabels === 'auto' && slot >= (wide ? 34 : 44)
      const base = yAt(Math.max(0, scale.min))
      marks = points.slice(start, end).map((p, k) => {
        const i = start + k
        const x = xAt(i)
        const y = yAt(p.value)
        const on = i === sel
        const labelled =
          on ||
          showAll ||
          (valueLabels === 'sparse' && (i === start || i === maxIdx))
        return (
          <g key={i}>
            <rect
              x={x - bw / 2}
              y={Math.min(y, base)}
              width={bw}
              height={Math.max(0, Math.abs(base - y))}
              rx={2}
              fill={on ? BLUE : PALE}
            />
            {labelled ? (
              <text x={x} y={Math.min(y, base) - 5} textAnchor="middle" className={on ? 'tsc-sv' : 'tsc-vl'}>
                {formatNumber(p.value, decimals)}
              </text>
            ) : null}
          </g>
        )
      })
    } else {
      let d = ''
      for (let i = start; i < end; i++) {
        d += `${i === start ? 'M' : 'L'}${xAt(i).toFixed(1)} ${yAt(points[i]!.value).toFixed(1)}`
      }
      const baseY = yAt(scale.min)
      const sx = xAt(sel)
      marks = (
        <>
          {area ? (
            <path
              d={`${d}L${xAt(end - 1).toFixed(1)} ${baseY}L${xAt(start).toFixed(1)} ${baseY}Z`}
              fill="rgba(72,144,253,.16)"
            />
          ) : null}
          <path d={d} fill="none" stroke={BLUE} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={sx} x2={sx} y1={insets.top} y2={H - insets.bottom} stroke={INK} strokeWidth={1} strokeDasharray="3 3" />
          <circle cx={sx} cy={yAt(points[sel]!.value)} r={5.5} fill={INK} stroke="#fff" strokeWidth={2} />
        </>
      )
    }

    const xs: number[] = []
    const labels: (string | null)[] = []
    for (let i = start; i < end; i++) {
      xs.push(xAt(i))
      labels.push(points[i]!.axisLabel)
    }
    const picked = thinLabels(xs, labels)
    const axis = picked.map((k) => {
      const x = Math.min(Math.max(xs[k]!, insets.left + 14), W - insets.right - 14)
      return (
        <text key={`x${k}`} x={x} y={H - 5} textAnchor="middle">
          {labels[k]}
        </text>
      )
    })

    svgBody = (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {grid}
        {marks}
        {axis}
      </svg>
    )
  }

  return (
    <div
      ref={hostRef}
      className={className ? `tsc ${className}` : 'tsc'}
      tabIndex={0}
      role="group"
      aria-label={`${label}. חיצי המקלדת מזיזים את הנקודה הנבחרת`}
      {...scrub}
    >
      {svgBody}
    </div>
  )
}
