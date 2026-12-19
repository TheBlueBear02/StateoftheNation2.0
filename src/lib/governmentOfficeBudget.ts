import type { IndexDisplay } from '../components/home/homeIndexes'

export type OfficeBudgetSnapshot = {
  officeId: number
  indexId: number
  latestValue: number
  latestLabel: string | null
  period: string
  display: IndexDisplay
  href: string
}

export type OfficeBudgetLabel = {
  value: string
  unit: string
}

/**
 * National Security is the renamed Ministry of Public Security. Government 38
 * still stores appointments under ביטחון פנים, while the KPI office is ביטחון לאומי.
 */
const SECURITY_MATCH_KEYS = [
  'ביטחון לאומי',
  'ביטחון הפנים',
  'ביטחון פנים',
  'בטחון הפנים',
  'בטחון פנים',
  'המשרד לביטחון לאומי',
  'המשרד לביטחון הפנים',
  'המשרד לביטחון פנים',
  'משטרה',
  'משרד המשטרה',
] as const

function normalizeOfficeName(name: string): string {
  return name.replace(/\s+/g, ' ').trim()
}

function isSecurityOfficeName(name: string): boolean {
  return SECURITY_MATCH_KEYS.some((alias) => name.includes(alias))
}

function formatBudgetNumber(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('he-IL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

/** Lookup keys so a government office row can find the KPI תקציב snapshot. */
export function officeBudgetMatchKeys(name: string): string[] {
  const base = normalizeOfficeName(name)
  if (!base) return []
  const keys = new Set<string>([base])
  const stripped = base.replace(/^ה?משרד\s+ל?/, '').trim()
  if (stripped) keys.add(stripped)
  if (isSecurityOfficeName(base) || (stripped && isSecurityOfficeName(stripped))) {
    for (const alias of SECURITY_MATCH_KEYS) keys.add(alias)
  }
  return [...keys]
}

/** Prefer the main ministry budget index when several תקציב* rows exist. */
export function pickBudgetIndexRow<T extends { id: number; name: string }>(rows: T[]): T | null {
  if (rows.length === 0) return null
  const exact = rows.find((r) => r.name === 'תקציב')
  if (exact) return exact
  const sorted = [...rows].sort(
    (a, b) => a.name.length - b.name.length || a.id - b.id,
  )
  return sorted[0] ?? null
}

export function resolveOfficeBudget(
  officeId: number | null,
  officeName: string,
  byOfficeId: ReadonlyMap<number, OfficeBudgetSnapshot>,
  byOfficeName: ReadonlyMap<string, OfficeBudgetSnapshot>,
): OfficeBudgetSnapshot | null {
  if (officeId != null) {
    const direct = byOfficeId.get(officeId)
    if (direct) return direct
  }
  for (const key of officeBudgetMatchKeys(officeName)) {
    const match = byOfficeName.get(key)
    if (match) return match
  }
  return null
}

/** Compact ₪ label for the treemap and detail panel. */
export function formatOfficeBudget(value: number): OfficeBudgetLabel {
  const abs = Math.abs(value)
  if (abs >= 1e12) return { value: formatBudgetNumber(value / 1e12, 2), unit: 'טריליון ₪' }
  if (abs >= 1e9) return { value: formatBudgetNumber(value / 1e9, 1), unit: 'מיליארד ₪' }
  if (abs >= 1e6) return { value: formatBudgetNumber(value / 1e6, 1), unit: 'מיליון ₪' }
  return { value: formatBudgetNumber(value, 0), unit: '₪' }
}

/** Treemap weight: budget offices use value; others get a tiny placeholder until the floor runs. */
export function budgetTreemapWeight(
  budget: OfficeBudgetSnapshot | null,
  minBudget: number,
): number {
  if (budget && budget.latestValue > 0) return budget.latestValue
  if (minBudget > 0) return minBudget * 0.08
  return 1
}

export type OfficeBudgetTreemapItem = {
  id: string
  /** Area weight. Tiny offices may already be raised to the minimum share. */
  weight: number
  /** Budget used for reading order. Missing budgets sort last. */
  order: number
}

export type OfficeBudgetTreemapRect = {
  id: string
  x: number
  y: number
  width: number
  height: number
}

function worstAspect(areas: number[], side: number): number {
  let min = Infinity
  let max = 0
  let sum = 0
  for (const area of areas) {
    sum += area
    if (area < min) min = area
    if (area > max) max = area
  }
  if (sum <= 0 || side <= 0 || min <= 0) return Infinity
  const sum2 = sum * sum
  const side2 = side * side
  return Math.max((side2 * max) / sum2, sum2 / (side2 * min))
}

function insetTreemapGap(rect: OfficeBudgetTreemapRect, gap: number): OfficeBudgetTreemapRect {
  if (gap <= 0) return rect
  const gx = Math.min(gap, Math.max(0, rect.width - 1))
  const gy = Math.min(gap, Math.max(0, rect.height - 1))
  return {
    id: rect.id,
    x: rect.x + gx / 2,
    y: rect.y + gy / 2,
    width: rect.width - gx,
    height: rect.height - gy,
  }
}

/**
 * Budget treemap ordered from the right: largest budget at the top right,
 * then top to bottom, then the next column to the left. A narrow board stacks
 * the same budget order from the top. Area still follows `weight`.
 */
export function layoutOfficeBudgetTreemap(
  items: readonly OfficeBudgetTreemapItem[],
  width: number,
  height: number,
  gap = 2,
  minColumnWidth = 72,
): OfficeBudgetTreemapRect[] {
  if (!(width > 0) || !(height > 0)) return []
  const ranked = items
    .map((item, index) => ({
      id: item.id,
      weight: Number.isFinite(item.weight) ? Math.max(item.weight, 0) : 0,
      order: Number.isFinite(item.order) ? item.order : -1,
      index,
    }))
    .filter((item) => item.weight > 0)
    .sort((a, b) => b.order - a.order || b.weight - a.weight || a.index - b.index)
  if (ranked.length === 0) return []

  const totalWeight = ranked.reduce((sum, item) => sum + item.weight, 0)
  if (width < 560 && height >= width) {
    const minH = Math.min(48, height / ranked.length)
    const extra = Math.max(0, height - minH * ranked.length)
    const placed: OfficeBudgetTreemapRect[] = []
    let y = 0
    for (let i = 0; i < ranked.length; i++) {
      const item = ranked[i]!
      const blockHeight = i === ranked.length - 1
        ? height - y
        : minH + extra * (item.weight / totalWeight)
      placed.push({ id: item.id, x: 0, y, width, height: blockHeight })
      y += blockHeight
    }
    return placed.map((rect) => insetTreemapGap(rect, gap))
  }

  const boardArea = width * height
  const rest = ranked.map((item) => ({
    id: item.id,
    area: (item.weight / totalWeight) * boardArea,
  }))

  const columns: { id: string; area: number }[][] = []
  let remaining = rest
  while (remaining.length > 0) {
    const column = [remaining[0]!]
    let score = worstAspect([remaining[0]!.area], height)
    let taken = 1
    while (taken < remaining.length) {
      const candidate = column.map((item) => item.area).concat(remaining[taken]!.area)
      const next = worstAspect(candidate, height)
      if (next > score) break
      column.push(remaining[taken]!)
      score = next
      taken += 1
    }
    columns.push(column)
    remaining = remaining.slice(taken)
  }

  const minW = Math.min(Math.max(minColumnWidth, 0), width)
  while (columns.length > 1) {
    const last = columns[columns.length - 1]!
    const lastWidth = last.reduce((sum, item) => sum + item.area, 0) / height
    if (lastWidth >= minW) break
    columns[columns.length - 2]!.push(...last)
    columns.pop()
  }

  const rawWidths = columns.map((column) => column.reduce((sum, item) => sum + item.area, 0) / height)
  const rawSum = rawWidths.reduce((sum, value) => sum + value, 0)
  const scale = rawSum > 0 ? width / rawSum : 1

  const placed: OfficeBudgetTreemapRect[] = []
  let right = width
  columns.forEach((column, columnIndex) => {
    const columnArea = column.reduce((sum, item) => sum + item.area, 0)
    const lastColumn = columnIndex === columns.length - 1
    const columnWidth = lastColumn ? right : rawWidths[columnIndex]! * scale
    const x = right - columnWidth
    let y = 0
    for (let i = 0; i < column.length; i++) {
      const item = column[i]!
      const blockHeight = i === column.length - 1 ? height - y : height * (item.area / columnArea)
      placed.push({ id: item.id, x, y, width: columnWidth, height: blockHeight })
      y += blockHeight
    }
    right = x
  })

  widenNarrowColumns(placed, width, 100)

  return placed.map((rect) => insetTreemapGap(rect, gap))
}

/** Raise columns below `minWidth` and take that width from the wider columns. */
function widenNarrowColumns(
  placed: OfficeBudgetTreemapRect[],
  boardWidth: number,
  minWidth: number,
): void {
  const columns = new Map<number, OfficeBudgetTreemapRect[]>()
  for (const rect of placed) {
    const key = Math.round(rect.x * 100)
    columns.set(key, [...(columns.get(key) ?? []), rect])
  }
  const ordered = [...columns.values()].sort((a, b) => b[0]!.x - a[0]!.x)
  if (ordered.length === 0) return

  const floor = Math.min(minWidth, boardWidth / ordered.length)
  const widths = ordered.map((column) => column[0]!.width)
  let deficit = 0
  for (let i = 0; i < widths.length; i++) {
    if (widths[i]! < floor) {
      deficit += floor - widths[i]!
      widths[i] = floor
    }
  }
  if (deficit <= 0) return

  const surplus = widths.map((columnWidth) => Math.max(0, columnWidth - floor))
  const surplusTotal = surplus.reduce((sum, value) => sum + value, 0)
  if (surplusTotal <= 0) return
  const take = Math.min(deficit, surplusTotal)
  for (let i = 0; i < widths.length; i++) {
    if (surplus[i]! <= 0) continue
    widths[i]! -= take * (surplus[i]! / surplusTotal)
  }

  let right = boardWidth
  for (let i = 0; i < ordered.length; i++) {
    const columnWidth = widths[i]!
    const x = right - columnWidth
    for (const rect of ordered[i]!) {
      rect.x = x
      rect.width = columnWidth
    }
    right = x
  }
}

/**
 * Keep every office readable: raise tiny / unknown blocks to `minShare`, then
 * renormalize so areas still sum to 1.
 */
export function floorTreemapWeights(
  items: readonly { id: string; weight: number }[],
  minShare: number,
): { id: string; weight: number }[] {
  if (items.length === 0) return []
  const share = Math.min(Math.max(minShare, 0), 1 / items.length)
  const total = items.reduce((sum, item) => sum + Math.max(item.weight, 0), 0)
  if (!(total > 0) || !(share > 0)) {
    return items.map((item) => ({ id: item.id, weight: 1 }))
  }
  const bumped = items.map((item) => Math.max(Math.max(item.weight, 0) / total, share))
  const bumpedTotal = bumped.reduce((sum, value) => sum + value, 0)
  return items.map((item, i) => ({ id: item.id, weight: bumped[i]! / bumpedTotal }))
}
