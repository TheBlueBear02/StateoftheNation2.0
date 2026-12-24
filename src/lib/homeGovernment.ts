/**
 * Homepage government section helpers (pure, unit-tested).
 * Counts come from the active government's current appointments: every person
 * is counted once, by their highest role (a minister who is also a deputy
 * elsewhere counts as a minister).
 */

export type GovRoleKind =
  | 'primeMinister'
  | 'alternatePrimeMinister'
  | 'deputyPrimeMinister'
  | 'minister'
  | 'deputyMinister'

export type GovAppointmentInput = {
  personId: number
  fullName: string
  imageUrl: string | null
  roleTitle: string
  roleKind: GovRoleKind
  factionId: number | null
  factionName: string | null
  factionColor: string | null
}

export type GovMember = {
  personId: number
  fullName: string
  imageUrl: string | null
  roleTitle: string
  roleKind: GovRoleKind
  partyName: string | null
  /** The member's party in `parties`. */
  partyId: string
  /** Same colour as the member's party in `parties`. */
  partyColor: string
}

export type GovParty = {
  id: string
  name: string
  color: string
  count: number
}

export type GovSummary = {
  ministers: number
  deputies: number
  /** Ministers + deputy ministers (unique people). */
  total: number
  /** Women among `total`; null when gender data is missing. */
  women: number | null
  parties: GovParty[]
  /** Card order: prime minister first, then party by party (as in `parties`), by role, by name. */
  members: GovMember[]
}

const ROLE_ORDER: Record<GovRoleKind, number> = {
  primeMinister: 0,
  alternatePrimeMinister: 1,
  deputyPrimeMinister: 2,
  minister: 3,
  deputyMinister: 4,
}

const FALLBACK_COLOR = '#8a8f98'

/** Name key that ignores spacing and the different geresh / quote marks. */
function partyKey(name: string): string {
  return name.replace(/["'״׳`’]/g, '').replace(/\s+/g, ' ').trim()
}

/** `people.gender` per person, from appointments loaded with their gender. */
export function genderByPerson(
  appointments: ReadonlyArray<{ personId: number; gender?: string | null }>,
): ReadonlyMap<number, string | null> {
  return new Map(appointments.map((a) => [a.personId, a.gender ?? null]))
}

export function buildGovSummary(
  appointments: GovAppointmentInput[],
  genderByPerson: ReadonlyMap<number, string | null>,
): GovSummary {
  // Highest role per person.
  const best = new Map<number, GovAppointmentInput>()
  for (const a of appointments) {
    const prev = best.get(a.personId)
    if (!prev || ROLE_ORDER[a.roleKind] < ROLE_ORDER[prev.roleKind]) best.set(a.personId, a)
  }
  const people = [...best.values()]

  const deputies = people.filter((p) => p.roleKind === 'deputyMinister').length
  const ministers = people.length - deputies

  let women: number | null = null
  if (people.some((p) => genderByPerson.get(p.personId))) {
    women = people.filter((p) => genderByPerson.get(p.personId) === 'נקבה').length
  }

  // Group by party name, not faction id: a minister's latest membership can point at the
  // same party's faction record from another Knesset (seen with ישראל ביתנו, Dec 2026).
  // The colour comes from the faction record most of the party's people share.
  const partyId = (name: string) => (name ? `party:${partyKey(name)}` : 'name:—')
  const byParty = new Map<string, GovParty & { colors: Map<string, number> }>()
  for (const p of people) {
    const name = p.factionName?.trim() || ''
    const id = partyId(name)
    const color = p.factionColor || FALLBACK_COLOR
    let party = byParty.get(id)
    if (!party) {
      party = { id, name: name || 'ללא שיוך', color, count: 0, colors: new Map() }
      byParty.set(id, party)
    }
    party.count += 1
    party.colors.set(color, (party.colors.get(color) ?? 0) + 1)
  }
  const parties: GovParty[] = [...byParty.values()].map(({ colors, ...p }) => ({
    ...p,
    color: [...colors.entries()].sort((a, b) => b[1] - a[1])[0]![0],
  }))
  parties.sort(
    (a, b) =>
      b.count - a.count ||
      Number(a.id.startsWith('name:')) - Number(b.id.startsWith('name:')) ||
      a.name.localeCompare(b.name, 'he'),
  )

  const colorById = new Map(parties.map((p) => [p.id, p.color]))
  const partyRank = new Map(parties.map((p, i) => [p.id, i]))
  const rankOf = (p: GovAppointmentInput) => partyRank.get(partyId(p.factionName?.trim() || '')) ?? parties.length
  const members: GovMember[] = people
    .sort(
      (a, b) =>
        Number(b.roleKind === 'primeMinister') - Number(a.roleKind === 'primeMinister') ||
        rankOf(a) - rankOf(b) ||
        ROLE_ORDER[a.roleKind] - ROLE_ORDER[b.roleKind] ||
        a.fullName.localeCompare(b.fullName, 'he'),
    )
    .map((p) => ({
      personId: p.personId,
      fullName: p.fullName,
      imageUrl: p.imageUrl,
      roleTitle: p.roleKind === 'primeMinister' ? 'ראש הממשלה' : p.roleTitle,
      roleKind: p.roleKind,
      partyName: p.factionName?.trim() || null,
      partyId: partyId(p.factionName?.trim() || ''),
      partyColor: colorById.get(partyId(p.factionName?.trim() || '')) ?? FALLBACK_COLOR,
    }))

  return { ministers, deputies, total: people.length, women, parties, members }
}
