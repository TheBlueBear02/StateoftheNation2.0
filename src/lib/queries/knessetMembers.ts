import type {
  KnessetMembershipRow,
  KnessetMembershipTenureRow,
  KnessetOption,
  MinisterAppointmentRow,
} from '../dbTypes'
import { computeMemberTenureStats, type MemberTenureStats } from '../knessetTenure'
import { buildMinisterRolesMap, mergeAdditionalRoles } from '../memberRoles'
import { resolveFactionColor } from '../personDisplay'
import { db, throwIfError, unwrapRelation } from './db'

export type KnessetMember = {
  id: number
  factionId: number | null
  fullName: string
  imageUrl: string | null
  factionName: string | null
  factionColor: string | null
  factionLogoUrl: string | null
  isCoalition: boolean
  knessetNumber: number | null
  firstElectedYear: number | null
  totalDaysInKnesset: number
  totalYearsInKnesset: number
  additionalRoles: string[]
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function dedupeByPerson(rows: KnessetMembershipRow[]): KnessetMembershipRow[] {
  const byPerson = new Map<number, KnessetMembershipRow>()

  for (const row of rows) {
    const existing = byPerson.get(row.person_id)

    if (!existing) {
      byPerson.set(row.person_id, row)
      continue
    }

    const existingStart = existing.start_date ?? ''
    const rowStart = row.start_date ?? ''

    if (rowStart > existingStart) {
      byPerson.set(row.person_id, row)
    }
  }

  return [...byPerson.values()]
}

function buildTenureMap(
  tenureRows: KnessetMembershipTenureRow[],
  currentKnessetByPerson: Map<number, number | null>,
): Map<number, MemberTenureStats> {
  const membershipsByPerson = new Map<number, KnessetMembershipTenureRow[]>()

  for (const row of tenureRows) {
    const existing = membershipsByPerson.get(row.person_id) ?? []
    existing.push(row)
    membershipsByPerson.set(row.person_id, existing)
  }

  const tenureMap = new Map<number, MemberTenureStats>()

  for (const [personId, memberships] of membershipsByPerson) {
    tenureMap.set(
      personId,
      computeMemberTenureStats(
        memberships.map((membership) => ({
          startDate: membership.start_date ?? '',
          endDate: membership.end_date,
        })),
        currentKnessetByPerson.get(personId) ?? null,
      ),
    )
  }

  return tenureMap
}

function normalizeMembers(
  rows: KnessetMembershipRow[],
  tenureMap: Map<number, MemberTenureStats>,
  ministerRolesMap: Map<number, string[]>,
): KnessetMember[] {
  return rows.map((row) => {
    const person = unwrapRelation(row.person)
    const faction = unwrapRelation(row.faction)
    const knesset = unwrapRelation(row.knesset)
    const factionName = faction?.short_name ?? faction?.name ?? null
    const tenure = tenureMap.get(row.person_id) ?? {
      knessetNumber: knesset?.knesset_number ?? null,
      firstElectedYear: null,
      totalDaysInKnesset: 0,
      totalYearsInKnesset: 0,
    }

    return {
      id: row.id,
      factionId: row.faction_id,
      fullName: person?.full_name ?? 'חבר/ת כנסת',
      imageUrl: person?.image_url ?? null,
      factionName,
      factionColor: resolveFactionColor(
        row.faction_id,
        faction?.color,
        factionName,
      ),
      factionLogoUrl: faction?.logo_url ?? null,
      isCoalition: faction?.is_coalition ?? false,
      knessetNumber: tenure.knessetNumber ?? knesset?.knesset_number ?? null,
      firstElectedYear: tenure.firstElectedYear,
      totalDaysInKnesset: tenure.totalDaysInKnesset,
      totalYearsInKnesset: tenure.totalYearsInKnesset,
      additionalRoles: mergeAdditionalRoles(
        row.duty_desc,
        ministerRolesMap.get(row.person_id) ?? [],
      ),
    }
  })
}

export function knessetMembersKey(term: Pick<KnessetOption, 'id' | 'endDate'>): string {
  return `knesset-members:${term.id}:${term.endDate ?? 'now'}`
}

/**
 * Members of a Knesset term as of its last day (today for the current term), with tenure
 * across all terms and any minister roles held on that day.
 */
export async function fetchKnessetMembers(
  term: Pick<KnessetOption, 'id' | 'endDate'>,
): Promise<KnessetMember[]> {
  const client = db()
  const refDate = term.endDate?.slice(0, 10) ?? toDateString(new Date())

  const { data, error } = await client
    .from('knesset_memberships')
    .select(
      'id, person_id, faction_id, start_date, duty_desc, person:people(full_name, image_url), faction:knesset_factions(name, short_name, logo_url, color, is_coalition), knesset:knessets(knesset_number, start_date, end_date)',
    )
    .eq('knesset_id', term.id)
    .lte('start_date', refDate)
    .or(`end_date.is.null,end_date.gte.${refDate}`)
    .order('faction_id')
  throwIfError(error)

  const snapshotRows = dedupeByPerson((data ?? []) as unknown as KnessetMembershipRow[])
  const personIds = [...new Set(snapshotRows.map((row) => row.person_id).filter(Boolean))]
  if (personIds.length === 0) return []

  const [tenureResult, rolesResult] = await Promise.all([
    client
      .from('knesset_memberships')
      .select('person_id, start_date, end_date, knesset:knessets(knesset_number)')
      .in('person_id', personIds),
    client
      .from('minister_appointments')
      // `*` so the page still loads where position_type_id has not been added yet.
      .select('*, office:offices(name, knesset_category_name)')
      .in('person_id', personIds)
      .lte('start_date', refDate)
      .or(`end_date.is.null,end_date.gte.${refDate}`),
  ])
  throwIfError(tenureResult.error)
  throwIfError(rolesResult.error)

  const currentKnessetByPerson = new Map<number, number | null>(
    snapshotRows.map((row) => [row.person_id, unwrapRelation(row.knesset)?.knesset_number ?? null]),
  )
  const tenureMap = buildTenureMap(
    (tenureResult.data ?? []) as unknown as KnessetMembershipTenureRow[],
    currentKnessetByPerson,
  )
  const ministerRolesMap = buildMinisterRolesMap(
    (rolesResult.data ?? []) as unknown as MinisterAppointmentRow[],
  )
  return normalizeMembers(snapshotRows, tenureMap, ministerRolesMap)
}
