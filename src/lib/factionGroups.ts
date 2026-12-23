/** Groups a Knesset's members by faction, for the faction list and seat charts. */

export type FactionGroupMember = {
  fullName: string
  imageUrl: string | null
  knessetNumber: number | null
  firstElectedYear: number | null
  totalDaysInKnesset: number
  totalYearsInKnesset: number
  additionalRoles: string[]
}

export type FactionMemberInput = FactionGroupMember & {
  factionId: number | null
  factionName: string | null
  factionColor: string | null
  factionLogoUrl: string | null
  isCoalition: boolean
}

export type FactionGroup = {
  factionId: number | null
  factionName: string
  factionColor: string | null
  factionLogoUrl: string | null
  isCoalition: boolean
  members: FactionGroupMember[]
}

export type FactionGroupOptions = {
  /** Coalition factions first, then opposition (each by size). Default true. */
  splitByBloc?: boolean
}

function toGroupMember(member: FactionMemberInput): FactionGroupMember {
  return {
    fullName: member.fullName,
    imageUrl: member.imageUrl,
    knessetNumber: member.knessetNumber,
    firstElectedYear: member.firstElectedYear,
    totalDaysInKnesset: member.totalDaysInKnesset,
    totalYearsInKnesset: member.totalYearsInKnesset,
    additionalRoles: member.additionalRoles,
  }
}

export function buildFactionGroups(
  members: FactionMemberInput[],
  options?: FactionGroupOptions,
): FactionGroup[] {
  const groups = new Map<number | null, FactionGroup>()

  for (const member of members) {
    const existing = groups.get(member.factionId)

    if (existing) {
      existing.members.push(toGroupMember(member))
      continue
    }

    groups.set(member.factionId, {
      factionId: member.factionId,
      factionName: member.factionName ?? 'ללא סיעה',
      factionColor: member.factionColor,
      factionLogoUrl: member.factionLogoUrl,
      isCoalition: member.isCoalition,
      members: [toGroupMember(member)],
    })
  }

  const splitByBloc = options?.splitByBloc ?? true

  return [...groups.values()].sort((left, right) => {
    if (splitByBloc && left.isCoalition !== right.isCoalition) {
      return left.isCoalition ? -1 : 1
    }

    return right.members.length - left.members.length
  })
}
