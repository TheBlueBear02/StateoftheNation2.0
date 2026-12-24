import {
  classifyGovernmentRole,
  formatGovernmentRoleTitle,
  type GovernmentAppointment,
} from '../governmentStructure'
import { buildSnapshotRows, compositionSnapshotDate } from '../governmentSnapshot'
import { resolveFactionColor } from '../personDisplay'
import type {
  GovernmentAppointmentRow,
  GovernmentMembershipFactionRow,
  GovernmentOption,
  KnessetFaction,
  KnessetPerson,
  OfficeRow,
} from '../dbTypes'
import { db, throwIfError, unwrapRelation } from './db'

type FactionSnapshot = {
  factionId: number | null
  factionName: string | null
  factionColor: string | null
}

export function buildFactionMap(
  rows: GovernmentMembershipFactionRow[],
): Map<number, FactionSnapshot> {
  const byPerson = new Map<number, GovernmentMembershipFactionRow>()

  for (const row of rows) {
    const existing = byPerson.get(row.person_id)
    const rowHasFaction = row.faction_id !== null
    const existingHasFaction = existing ? existing.faction_id !== null : false

    if (
      !existing ||
      (rowHasFaction !== existingHasFaction && rowHasFaction) ||
      (rowHasFaction === existingHasFaction &&
        (row.start_date ?? '') > (existing.start_date ?? ''))
    ) {
      byPerson.set(row.person_id, row)
    }
  }

  const result = new Map<number, FactionSnapshot>()

  for (const [personId, row] of byPerson) {
    const faction = unwrapRelation<KnessetFaction>(row.faction)
    const factionName = faction?.short_name ?? faction?.name ?? null

    result.set(personId, {
      factionId: row.faction_id,
      factionName,
      factionColor: resolveFactionColor(row.faction_id, faction?.color, factionName),
    })
  }

  return result
}

export function normalizeAppointments(
  rows: GovernmentAppointmentRow[],
  factionMap: Map<number, FactionSnapshot>,
): GovernmentAppointment[] {
  return rows.map((row) => {
    const person = unwrapRelation<KnessetPerson>(row.person)
    const office = unwrapRelation<OfficeRow>(row.office)
    const officeName =
      office?.knesset_category_name?.trim() || office?.name?.trim() || 'משרד ללא שם'
    const roleTitle = formatGovernmentRoleTitle({
      dutyDesc: row.duty_desc,
      officeName,
      isActing: row.is_acting,
      positionTypeId: row.position_type_id,
    })
    const faction = factionMap.get(row.person_id)

    return {
      id: row.id,
      personId: row.person_id,
      officeId: row.office_id,
      fullName: person?.full_name ?? 'שר/ה',
      imageUrl: person?.image_url ?? null,
      officeName,
      roleTitle,
      roleKind: classifyGovernmentRole(row.duty_desc, officeName, row.position_type_id),
      isActing: row.is_acting,
      factionId: faction?.factionId ?? null,
      factionName: faction?.factionName ?? null,
      factionColor: faction?.factionColor ?? null,
      gender: person?.gender ?? null,
      additionalRoles: [roleTitle],
    }
  })
}

export function governmentMinistersKey(
  government: Pick<GovernmentOption, 'id' | 'endDate'>,
  nextStartDate: string | null = null,
): string {
  return `government-ministers:${government.id}:${government.endDate ?? 'now'}:${nextStartDate ?? ''}`
}

/** The government's composition at its snapshot date, with each person's faction then. */
export async function fetchGovernmentMinisters(
  government: Pick<GovernmentOption, 'id' | 'endDate'>,
  nextStartDate: string | null = null,
): Promise<GovernmentAppointment[]> {
  const client = db()
  const preferredRefDate = compositionSnapshotDate(government.endDate, nextStartDate)

  const { data, error } = await client
    .from('minister_appointments')
    // `*` so the page still loads where position_type_id has not been added yet.
    .select(
      '*, person:people(full_name, image_url, gender), office:offices(name, knesset_category_name)',
    )
    .eq('government_id', government.id)
    .order('office_id')
  throwIfError(error)

  const { rows: snapshotRows, refDate } = buildSnapshotRows(
    (data ?? []) as unknown as GovernmentAppointmentRow[],
    preferredRefDate,
  )
  const personIds = [...new Set(snapshotRows.map((row) => row.person_id).filter(Boolean))]
  if (personIds.length === 0) return []

  const { data: factionData, error: factionError } = await client
    .from('knesset_memberships')
    .select(
      'person_id, faction_id, start_date, end_date, faction:knesset_factions(name, short_name, logo_url, color, is_coalition)',
    )
    .in('person_id', personIds)
    .lte('start_date', refDate)
    .order('start_date', { ascending: false })
  throwIfError(factionError)

  const factionRows = (factionData ?? []) as unknown as GovernmentMembershipFactionRow[]
  return normalizeAppointments(snapshotRows, buildFactionMap(factionRows))
}
