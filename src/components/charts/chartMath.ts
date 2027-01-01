/**
 * Pure helpers shared by the mechanic-C charts (see design/mobile-charts/SPEC.md).
 * Kept free of React/DOM so they can be unit-tested with `node --test`.
 */

export const HEBREW_MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
] as const

/** Format a number with fixed decimals in he-IL (thousands separators). */
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return value.toLocaleString('he-IL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

/** Signed number with a real minus sign, e.g. `+9.6` / `−3.1`. */
export function formatSigned(value: number, decimals = 1): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${formatNumber(Math.abs(value), decimals)}`
}

/** Percent change from `prev` to `next`; null when it cannot be computed. */
export function percentChange(prev: number | null | undefined, next: number | null | undefined): number | null {
  if (prev == null || next == null || !Number.isFinite(prev) || !Number.isFinite(next) || prev === 0) {
    return null
  }
  return ((next - prev) / Math.abs(prev)) * 100
}

/** 1 / 2 / 2.5 / 5 / 10 × 10^n step that covers `x`. */
export function niceStep(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 1
  const p = 10 ** Math.floor(Math.log10(x))
  const f = x / p
  const m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return m * p
}

export type YScale = {
  min: number
  max: number
  step: number
  ticks: number[]
}

/**
 * Nice y-domain for the given values.
 * `zero` forces the axis to start at 0 (bars); otherwise the domain is padded 8%.
 */
export function buildYScale(values: number[], maxTicks: number, zero: boolean): YScale {
  const finite = values.filter((v) => Number.isFinite(v))
  let lo = finite.length ? Math.min(...finite) : 0
  let hi = finite.length ? Math.max(...finite) : 1
  if (zero) {
    lo = Math.min(0, lo)
  } else {
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1
    lo -= pad
    hi += pad
  }
  if (hi === lo) hi = lo + 1
  const tickCount = Math.max(2, maxTicks)
  const step = niceStep((hi - lo) / tickCount)
  const min = Math.floor(lo / step + 1e-9) * step
  let max = Math.ceil(hi / step - 1e-9) * step
  if (max <= min) max = min + step
  const ticks: number[] = []
  for (let t = min; t <= max + step / 2; t += step) {
    ticks.push(Number(t.toFixed(10)))
  }
  return { min, max, step, ticks }
}

/** Decimal places needed to print a tick step without noise. */
export function tickDecimals(step: number): number {
  if (!(step > 0) || !Number.isFinite(step)) return 0
  // As many as the step itself has (2.5 → 1, 0.25 → 2), so ticks like 12.5 are not rounded to 13.
  let d = 0
  while (d < 4 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-9 * 10 ** d) d++
  return d
}

export type ChartWindow = { start: number; end: number }

/** Last `size` points of `count` (size 0 or ≥ count = everything). */
export function windowFor(count: number, size: number): ChartWindow {
  const start = size > 0 && size < count ? count - size : 0
  return { start, end: count }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Pick which x labels to draw so they never overlap.
 * Walks from the latest point backwards (the latest is always shown).
 */
export function thinLabels(
  xs: number[],
  labels: (string | null)[],
  charWidth = 6.4,
  gap = 10,
): number[] {
  const picked: number[] = []
  let leftEdge = Infinity
  for (let i = xs.length - 1; i >= 0; i--) {
    const label = labels[i]
    if (!label) continue
    const half = Math.max(label.length * charWidth, 16) / 2
    if (xs[i]! + half + gap <= leftEdge) {
      picked.push(i)
      leftEdge = xs[i]! - half
    }
  }
  return picked
}

/** `01.06.2026` → `יוני 2026`; `2025` stays `2025`. */
export function periodLabel(raw: string): string {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw.trim())
  if (m) {
    const month = Number(m[2])
    if (month >= 1 && month <= 12) return `${HEBREW_MONTHS[month - 1]} ${m[3]}`
  }
  const ym = /^(\d{1,2})[./](\d{4})$/.exec(raw.trim())
  if (ym) {
    const month = Number(ym[1])
    if (month >= 1 && month <= 12) return `${HEBREW_MONTHS[month - 1]} ${ym[2]}`
  }
  return raw
}

/** Year part of a label (`01.06.2026` → `2026`), or the label itself. */
export function yearOf(raw: string): string {
  const m = /(\d{4})\s*$/.exec(raw.trim())
  return m ? m[1]! : raw
}

/** True when the labels are sub-yearly (monthly/daily) periods. */
export function isSubYearly(labels: string[]): boolean {
  if (labels.length < 2) return false
  const years = new Set(labels.map(yearOf))
  return years.size < labels.length
}

export type TooltipBox = { x: number; y: number; width: number; height: number }

/**
 * Box for the selected point's tooltip: above the point, or below it when there is no room,
 * and never past the chart's sides. `lines` are the texts inside (about 6.8px per character).
 */
export function tooltipBox(
  px: number,
  py: number,
  lines: readonly string[],
  bounds: { left: number; right: number; bottom: number },
): TooltipBox {
  const longest = lines.reduce((max, line) => Math.max(max, line.length), 0)
  const width = Math.ceil(longest * 6.8 + 18)
  const height = lines.length * 16 + 10
  const x = Math.max(bounds.left, Math.min(px - width / 2, bounds.right - width))
  const above = py - 10 - height
  const y = above >= 0 ? above : Math.min(py + 12, bounds.bottom - height)
  return { x, y, width, height }
}

export type TimeSeriesKind = 'bar' | 'line'

export type ChartInsets = { left: number; right: number; top: number; bottom: number }

/** Plot insets; shared with anything drawn under the chart (e.g. minister band). */
export function chartInsets(width: number, kind: TimeSeriesKind, gutter?: number): ChartInsets {
  const wide = width >= 560
  return {
    left: gutter ?? (wide ? 46 : 36),
    right: kind === 'bar' ? 2 : wide ? 16 : 10,
    top: 22,
    bottom: 24,
  }
}
