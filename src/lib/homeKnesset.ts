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
