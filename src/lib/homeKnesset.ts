/**
 * Homepage Knesset arc helpers (pure, unit-tested).
 * Seats per faction come from the active Knesset's memberships; the coalition
 * comes from `knesset_factions.is_coalition` when any faction has it set,
 * otherwise it is derived from the factions of the active government's ministers.
 */

export type SeatMemberInput = {
  factionId: number | null
  factionName: string | null
  factionColor: string | null
  isCoalition: boolean
}

export type CoalitionSource = 'db' | 'government' | 'none'

export type SeatParty = {
  id: string
  name: string
  seats: number
  color: string
  bloc: 'coal' | 'opp'
}

const FALLBACK_COLOR = '#8a8f98'

export function buildSeatParties(
  members: SeatMemberInput[],
  ministerFactionIds: ReadonlySet<number>,
): { parties: SeatParty[]; source: CoalitionSource } {
  const hasDbCoalition = members.some((m) => m.isCoalition)
  const source: CoalitionSource = hasDbCoalition
    ? 'db'
    : ministerFactionIds.size > 0
      ? 'government'
      : 'none'

  const byFaction = new Map<string, SeatParty & { coalVotes: number }>()
  for (const m of members) {
    const id = m.factionId != null ? String(m.factionId) : `name:${m.factionName ?? '—'}`
    const isCoal =
      source === 'db'
        ? m.isCoalition
        : source === 'government'
          ? m.factionId != null && ministerFactionIds.has(m.factionId)
          : false
    const prev = byFaction.get(id)
    if (prev) {
      prev.seats += 1
      prev.coalVotes += isCoal ? 1 : 0
      continue
    }
    byFaction.set(id, {
      id,
      name: m.factionName?.trim() || 'ללא סיעה',
      seats: 1,
      color: m.factionColor || FALLBACK_COLOR,
      bloc: 'opp',
      coalVotes: isCoal ? 1 : 0,
    })
  }

  const parties: SeatParty[] = [...byFaction.values()].map(({ coalVotes, ...p }) => ({
    ...p,
    bloc: coalVotes * 2 > p.seats ? 'coal' : 'opp',
  }))

  parties.sort((a, b) => {
    if (a.bloc !== b.bloc) return a.bloc === 'coal' ? -1 : 1
    return b.seats - a.seats || a.name.localeCompare(b.name, 'he')
  })

  return { parties, source }
}

export type ArcSeat = { x: number; y: number }

export const ARC_VIEWBOX = { width: 400, height: 208 }
const CX = 200
const CY = 198
const R0 = 102
const R1 = 188
const ROWS = 5

/**
 * Seat centres for a 5-row semicircle (prototype r7), ordered by angle from the
 * right end (θ = 0) to the left, inner row first at equal angles.
 */
export function layoutArcSeats(total: number): ArcSeat[] {
  if (total <= 0) return []
  const radii: number[] = []
  let sum = 0
  for (let k = 0; k < ROWS; k++) {
    const r = R0 + ((R1 - R0) * k) / (ROWS - 1)
    radii.push(r)
    sum += r
  }
  const counts = radii.map((r) => Math.round((total * r) / sum))
  counts[ROWS - 1]! += total - counts.reduce((a, b) => a + b, 0)
  const seats: Array<ArcSeat & { a: number; r: number }> = []
  radii.forEach((r, k) => {
    const c = counts[k]!
    for (let j = 0; j < c; j++) {
      const a = c > 1 ? (Math.PI * j) / (c - 1) : Math.PI / 2
      seats.push({ a, r, x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) })
    }
  })
  seats.sort((p, q) => p.a - q.a || p.r - q.r)
  return seats.map(({ x, y }) => ({ x, y }))
}

export const ARC_CENTER = { x: CX, y: CY }

export type SeatTreemapInput = {
  id: string
  seats: number
}

export type SeatTreemapRect = {
  id: string
  x: number
  y: number
  width: number
  height: number
}

/** How much of the party name fits inside a block. `count` is the seat number only. */
export type SeatTreemapLabel = 'stack' | 'row' | 'count'

export const SEAT_TREEMAP_GAP = 2
export const SEAT_TREEMAP_OFF_FILL = '#eef0f3'
export const SEAT_TREEMAP_OFF_INK = '#4a4f58'
const INK_DARK = '#14171c'
const INK_LIGHT = '#ffffff'
const AA_NORMAL = 4.5

type AreaItem = { id: string; area: number }
type Bounds = { x: number; y: number; width: number; height: number }

function worstRatio(areas: number[], side: number): number {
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

/**
 * Squarified treemap (Bruls, Huizing, van Wijk) in an LTR box.
 * The first row lies on the short side, largest item first.
 */
function squarify(items: AreaItem[], bounds: Bounds): SeatTreemapRect[] {
  const out: SeatTreemapRect[] = []
  let rest = items
  let box = bounds

  while (rest.length > 0) {
    if (box.width <= 0 || box.height <= 0) break
    if (rest.length === 1) {
      out.push({
        id: rest[0]!.id,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      })
      break
    }

    const side = Math.min(box.width, box.height)
    const vertical = box.width >= box.height
    const row: AreaItem[] = [rest[0]!]
    let score = worstRatio([rest[0]!.area], side)
    let taken = 1
    while (taken < rest.length) {
      const candidate = row.map((item) => item.area).concat(rest[taken]!.area)
      const next = worstRatio(candidate, side)
      if (next > score) break
      row.push(rest[taken]!)
      score = next
      taken += 1
    }

    const rowArea = row.reduce((sum, item) => sum + item.area, 0)
    const totalArea = rest.reduce((sum, item) => sum + item.area, 0)
    const lastRow = taken === rest.length

    if (vertical) {
      const strip = lastRow ? box.width : box.width * (rowArea / totalArea)
      let y = box.y
      let used = 0
      for (let i = 0; i < row.length; i++) {
        const item = row[i]!
        const height =
          i === row.length - 1 ? box.height - used : box.height * (item.area / rowArea)
        out.push({ id: item.id, x: box.x, y, width: strip, height })
        y += height
        used += height
      }
      box = { x: box.x + strip, y: box.y, width: box.width - strip, height: box.height }
    } else {
      const strip = lastRow ? box.height : box.height * (rowArea / totalArea)
      let x = box.x
      let used = 0
      for (let i = 0; i < row.length; i++) {
        const item = row[i]!
        const width = i === row.length - 1 ? box.width - used : box.width * (item.area / rowArea)
        out.push({ id: item.id, x, y: box.y, width, height: strip })
        x += width
        used += width
      }
      box = { x: box.x, y: box.y + strip, width: box.width, height: box.height - strip }
    }

    rest = rest.slice(taken)
  }

  return out
}

function insetGap(rect: SeatTreemapRect, gap: number): SeatTreemapRect {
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
 * One rectangle per faction, area proportional to seats.
 * Squarified, then mirrored so the largest block is at the top right.
 * `gap` is the white space between blocks (default 2px).
 */
export function layoutSeatTreemap(
  items: readonly SeatTreemapInput[],
  width: number,
  height: number,
  gap = SEAT_TREEMAP_GAP,
): SeatTreemapRect[] {
  if (!(width > 0) || !(height > 0)) return []
  const ranked = items
    .map((item, index) => ({
      id: item.id,
      seats: Number.isFinite(item.seats) ? item.seats : 0,
      index,
    }))
    .filter((item) => item.seats > 0)
    .sort((a, b) => b.seats - a.seats || a.index - b.index)
  if (ranked.length === 0) return []

  const totalSeats = ranked.reduce((sum, item) => sum + item.seats, 0)
  const area = width * height
  const placed = squarify(
    ranked.map((item) => ({ id: item.id, area: (item.seats / totalSeats) * area })),
    { x: 0, y: 0, width, height },
  )
  const rtl = placed.map((rect) => ({ ...rect, x: width - rect.x - rect.width }))
  return rtl.map((rect) => insetGap(rect, gap))
}

/**
 * Name + count when the block can hold them, otherwise the seat count only.
 * Letter widths are the wide end of Heebo 600 (ה, ד, מ): about 7.05px at 13px.
 * Blocks under 80px render the name at 12px, and under 52px at 11px.
 */
export function seatTreemapLabel(width: number, height: number, name: string): SeatTreemapLabel {
  const trimmed = name.trim()
  const words = trimmed.split(/\s+/).filter(Boolean)
  const longest = words.length > 0 ? Math.max(...words.map((word) => word.length)) : 1
  const full = Math.max(1, trimmed.length)
  const fits = (pad: number, char: number) => width - pad >= longest * char + 1
  if (width >= 80 && fits(8, 7.05) && height >= 52) return 'stack'
  if (width >= 52 && fits(2, 6.5) && height >= 52) return 'stack'
  if (width >= 40 && fits(2, 5.5) && height >= 56) return 'stack'
  if (width - 8 >= full * 7.05 + 16 && height >= 24) return 'row'
  return 'count'
}

function channel(value: number): number {
  const srgb = value / 255
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

function luminance(rgb: [number, number, number]): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2])
}

function contrast(a: number, b: number): number {
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return lig - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))
  }
  return [255 * f(0), 255 * f(8), 255 * f(4)]
}

function parseColor(input: string): [number, number, number] | null {
  const value = input.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3,8})$/.exec(value)
  if (hex) {
    let body = hex[1]!
    if (body.length === 3 || body.length === 4) {
      body = [...body].map((char) => char + char).join('')
    }
    if (body.length !== 6 && body.length !== 8) return null
    return [
      Number.parseInt(body.slice(0, 2), 16),
      Number.parseInt(body.slice(2, 4), 16),
      Number.parseInt(body.slice(4, 6), 16),
    ]
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  const hsl = /^hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/.exec(value)
  if (hsl) return hslToRgb(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]))
  return null
}

/**
 * White or `#14171c`, whichever reads on `fill`. Prefers the one that clears
 * WCAG AA for normal text (4.5:1); if both or neither do, the higher contrast.
 * Inactive blocks use the muted ink meant for `#eef0f3`.
 */
export function seatTreemapInk(fill: string, active = true): string {
  if (!active) return SEAT_TREEMAP_OFF_INK
  const rgb = parseColor(fill)
  if (!rgb) return INK_DARK
  const fillL = luminance(rgb)
  const white = contrast(1, fillL)
  const dark = contrast(luminance([0x14, 0x17, 0x1c]), fillL)
  if (white >= AA_NORMAL && dark < AA_NORMAL) return INK_LIGHT
  if (dark >= AA_NORMAL && white < AA_NORMAL) return INK_DARK
  return white >= dark ? INK_LIGHT : INK_DARK
}
