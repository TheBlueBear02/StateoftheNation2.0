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
  /** Card order: prime minister first, then by role, then by name. */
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

  const byParty = new Map<string, GovParty>()
  for (const p of people) {
    const id = p.factionId != null ? String(p.factionId) : `name:${p.factionName ?? '—'}`
    const prev = byParty.get(id)
    if (prev) {
      prev.count += 1
      continue
    }
    byParty.set(id, {
      id,
      name: p.factionName?.trim() || 'ללא שיוך',
      color: p.factionColor || FALLBACK_COLOR,
      count: 1,
    })
  }
  const parties = [...byParty.values()].sort(
    (a, b) =>
      b.count - a.count ||
      Number(a.id.startsWith('name:')) - Number(b.id.startsWith('name:')) ||
      a.name.localeCompare(b.name, 'he'),
  )

  const members: GovMember[] = people
    .sort(
      (a, b) =>
        ROLE_ORDER[a.roleKind] - ROLE_ORDER[b.roleKind] || a.fullName.localeCompare(b.fullName, 'he'),
    )
    .map((p) => ({
      personId: p.personId,
      fullName: p.fullName,
      imageUrl: p.imageUrl,
      roleTitle: p.roleKind === 'primeMinister' ? 'ראש הממשלה' : p.roleTitle,
      roleKind: p.roleKind,
      partyName: p.factionName?.trim() || null,
    }))

  return { ministers, deputies, total: people.length, women, parties, members }
}
