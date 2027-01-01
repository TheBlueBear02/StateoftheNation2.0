'use client'

import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import {
  buildYScale,
  chartInsets,
  formatNumber,
  thinLabels,
  tickDecimals,
  tooltipBox,
} from './chartMath'
import { publicLink } from '../../lib/officeKpiSourceLink'
import { useChartScrub } from './useChartScrub'
import { useElementSize } from './useElementSize'

export type { TimeSeriesKind } from './chartMath'
import type { TimeSeriesKind } from './chartMath'

export type TimeSeriesPoint = {
  /** Short x-axis label (null = no tick at this point). */
  axisLabel: string | null
  value: number
  /** Full period for the tooltip, e.g. `2025` or `ספטמבר 2025`. */
  period?: string
  /** Page this value was taken from; the chart's `source` is used when it has none. */
  sourceUrl?: string | null
}

export type TimeSeriesChartProps = {
  kind: TimeSeriesKind
  points: TimeSeriesPoint[]
  /** Visible window: [start, points.length). */
  start?: number
  /** Highlighted point; null while the reader is not pointing at the chart. */
  selected: number | null
  onSelect: (index: number | null) => void
  decimals?: number
  /** Accessible name; keyboard instructions are appended. */
  label: string
  /** Max y tick intervals (SPEC: 3 on phones, 6 on desktop). Defaults by width. */
  maxTicks?: number
  /** Left gutter for y labels; defaults per SPEC (36 / 46px). */
  gutter?: number
  /**
   * Bar value labels: `auto` (SPEC rule: only when bars are wide enough), `all`, or
   * `spaced` (every bar when wide enough, else a few, always with the newest).
   */
  valueLabels?: 'auto' | 'all' | 'spaced'
  /** Bars only: shaded span of points, both ends included. */
  band?: { from: number; to: number } | null
  /** Fill under the line. */
  area?: boolean
  onInteract?: () => void
  /** The index's main source: opened for points without a link of their own. */
  source?: string | null
  className?: string
}

const BLUE = '#4890fd'
const INK = '#14171c'
const RULE = '#e2e4e8'

/**
 * Plain-SVG bar/line chart sized from its container (ResizeObserver), with
 * tap/drag/hover/keyboard scrubbing. Font sizes are real pixels (no viewBox scaling).
 */
/** Bar from `base` to `y`, rounded only at its free end (square on the axis). */
function barPath(x: number, w: number, y: number, base: number): string {
  const h = Math.abs(base - y)
  if (h === 0) return ''
  const r = Math.min(2, w / 2, h)
  const up = y <= base
  const tip = up ? base - h : base + h
  const dir = up ? 1 : -1
  return (
    `M${x} ${base}V${tip + dir * r}` +
    `Q${x} ${tip} ${x + r} ${tip}H${x + w - r}` +
    `Q${x + w} ${tip} ${x + w} ${tip + dir * r}V${base}Z`
  )
}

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
  band = null,
  area = false,
  onInteract,
  source = null,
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

  const hrefAt = (i: number) => publicLink(points[i]?.sourceUrl) ?? publicLink(source)
  const open = (i: number) => {
    const href = hrefAt(i)
    if (href) window.open(href, '_blank', 'noopener,noreferrer')
  }
  const scrub = useChartScrub({ start, end, selected, onSelect, indexAtX, onInteract, onOpen: open })
  const opens = selected != null && hrefAt(selected) != null
  const hasLinks = publicLink(source) != null || points.some((p) => publicLink(p.sourceUrl) != null)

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
            stroke={k === 0 ? 'none' : RULE}
            strokeWidth={0.8}
          />
          <text x={insets.left - 6} y={y + 4} textAnchor="end">
            {formatNumber(t, tickDec)}
          </text>
        </g>
      )
    })

    const sel = selected == null || selected < start || selected >= end ? null : selected
    let marks: ReactNode
    if (isBar) {
      const gap = Math.min(8, Math.max(3, slot * 0.16))
      const bw = Math.max(1, Math.min(slot - gap, 64))
      const showAll = valueLabels === 'all' || slot >= (wide ? 34 : 44)
      // Narrow bars (phones): shrink the value labels just enough to keep neighbours apart.
      const longest = Math.max(...visible.map((v) => formatNumber(v, decimals).length))
      const fitSize = (slot - 1) / (longest * 0.5)
      const labelStyle = showAll && fitSize < 10.5 ? { fontSize: Math.max(8, fitSize) } : undefined
      const base = yAt(Math.max(0, scale.min))
      const newest = end - 1
      const every = Math.max(1, Math.ceil(44 / slot))
      const spaced = (i: number) =>
        valueLabels === 'spaced' &&
        (i === newest || ((newest - i) % every === 0 && (sel == null || Math.abs(i - sel) * slot >= 32)))
      const fontPx = labelStyle?.fontSize ?? 12
      const vis = points.slice(start, end)
      const tops = vis.map((p) => Math.min(yAt(p.value), base))
      // Label baseline: clear of every bar under the label's width, not only its own,
      // so a taller neighbour never covers it.
      const labelY = (i: number, x: number, text: string) => {
        const half = (text.length * fontPx * 0.56) / 2 + 2
        const from = Math.max(start, indexAtX(x - half))
        const to = Math.min(end - 1, indexAtX(x + half))
        let top = tops[i - start]!
        for (let j = from; j <= to; j++) top = Math.min(top, tops[j - start]!)
        return Math.max(fontPx, top - 5)
      }
      const bars: ReactNode[] = []
      const labels: ReactNode[] = []
      vis.forEach((p, k) => {
        const i = start + k
        const x = xAt(i)
        const y = yAt(p.value)
        const on = i === sel
        // The selected bar's value is in the tooltip.
        const labelled = !on && (showAll || spaced(i))
        bars.push(<path key={i} d={barPath(x - bw / 2, bw, y, base)} className={on ? 'tsc-bar is-on' : 'tsc-bar'} />)
        if (!labelled) return
        const text = formatNumber(p.value, decimals)
        // Spaced labels can be lifted above taller neighbours; every-bar labels have their own slot.
        const ly = showAll ? Math.min(y, base) - 5 : labelY(i, x, text)
        labels.push(
          <text key={i} x={x} y={ly} textAnchor="middle" className="tsc-vl" style={labelStyle}>
            {text}
          </text>,
        )
      })
      // Labels after all bars, so no bar is painted over a label.
      marks = (
        <>
          {bars}
          {labels}
        </>
      )
    } else {
      let d = ''
      for (let i = start; i < end; i++) {
        d += `${i === start ? 'M' : 'L'}${xAt(i).toFixed(1)} ${yAt(points[i]!.value).toFixed(1)}`
      }
      const baseY = yAt(scale.min)
      // Value labels on key points (selected, high, low, latest, first), then evenly spaced ones.
      // Lower-priority labels that would sit too close to a kept one are dropped.
      let hi = start
      let lo = start
      for (let i = start; i < end; i++) {
        if (points[i]!.value > points[hi]!.value) hi = i
        if (points[i]!.value < points[lo]!.value) lo = i
      }
      const minGap = 46
      const pointLabels: number[] = []
      const spacing = n > 1 ? plotW / (n - 1) : plotW
      const every = Math.max(1, Math.ceil(90 / spacing))
      const evenly: number[] = []
      for (let i = end - 1; i >= start; i -= every) evenly.push(i)
      for (const i of [...(sel == null ? [] : [sel]), hi, lo, end - 1, start, ...evenly]) {
        if (pointLabels.includes(i)) continue
        if (pointLabels.some((j) => Math.abs(xAt(j) - xAt(i)) < minGap)) continue
        pointLabels.push(i)
      }
      marks = (
        <>
          {area ? (
            <path
              d={`${d}L${xAt(end - 1).toFixed(1)} ${baseY}L${xAt(start).toFixed(1)} ${baseY}Z`}
              fill="rgba(72,144,253,.16)"
            />
          ) : null}
          <path d={d} fill="none" stroke={BLUE} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
          {pointLabels.map((i) => (
            <circle key={`p${i}`} cx={xAt(i)} cy={yAt(points[i]!.value)} r={3} fill={BLUE} stroke="#fff" strokeWidth={1.5} />
          ))}
          {sel != null ? (
            <circle cx={xAt(sel)} cy={yAt(points[sel]!.value)} r={5.5} fill={INK} stroke="#fff" strokeWidth={2} />
          ) : null}
          {pointLabels.map((i) => {
            if (i === sel) return null // its value is in the tooltip
            const py = yAt(points[i]!.value)
            const below = py - 12 < insets.top
            const x = Math.min(Math.max(xAt(i), insets.left + 16), W - insets.right - 16)
            return (
              <text
                key={`l${i}`}
                x={x}
                y={below ? py + 18 : py - 10}
                textAnchor="middle"
                className="tsc-vl"
              >
                {formatNumber(points[i]!.value, decimals)}
              </text>
            )
          })}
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

    let tooltip: ReactNode = null
    if (sel != null) {
      const point = points[sel]!
      const value = formatNumber(point.value, decimals)
      const lines = point.period ? [point.period, value] : [value]
      const px = xAt(sel)
      const box = tooltipBox(px, yAt(point.value), lines, {
        left: 0,
        right: W,
        bottom: H - insets.bottom,
      })
      const cx = box.x + box.width / 2
      tooltip = (
        <g className="tsc-tip">
          <rect x={box.x} y={box.y} width={box.width} height={box.height} rx={4} />
          {lines.map((line, k) => (
            <text
              key={k}
              x={cx}
              y={box.y + 17 + k * 16}
              textAnchor="middle"
              className={k === lines.length - 1 ? 'tsc-tip-v' : 'tsc-tip-p'}
            >
              {line}
            </text>
          ))}
        </g>
      )
    }

    svgBody = (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {isBar && band ? (
          <rect
            x={insets.left + slot * (band.from - start)}
            y={insets.top}
            width={slot * (band.to - band.from + 1)}
            height={plotH}
            fill="#eaf2ff"
          />
        ) : null}
        {grid}
        {marks}
        {/* x axis line, drawn over the marks so bars sit on it */}
        <line
          x1={insets.left}
          x2={W - insets.right}
          y1={yAt(scale.ticks[0] ?? scale.min)}
          y2={yAt(scale.ticks[0] ?? scale.min)}
          stroke={INK}
          strokeWidth={1}
        />
        {axis}
        {/* Last, so nothing is drawn over it */}
        {tooltip}
      </svg>
    )
  }

  return (
    <div
      ref={hostRef}
      className={['tsc', opens ? 'is-link' : '', className].filter(Boolean).join(' ')}
      tabIndex={0}
      role="group"
      aria-label={`${label}. חיצי המקלדת מזיזים את הנקודה הנבחרת${hasLinks ? ', Enter פותח את המקור שלה' : ''}`}
      {...scrub}
    >
      {svgBody}
    </div>
  )
}
