/**
 * Everyone who served in one office during one government, with their dates.
 * The government page shows only the end-of-term snapshot; the office page also
 * lists people who left before the end.
 */

export type OfficePersonKind = 'minister' | 'deputy'

export type OfficeStintInput = {
  personId: number
  kind: OfficePersonKind
  title: string
  startDate: string | null
  /** null = still in the role. */
  endDate: string | null
}

export type OfficeRole = {
  title: string
  startDate: string | null
  endDate: string | null
}

export type OfficeTermPerson = {
  personId: number
  kind: OfficePersonKind
  roles: OfficeRole[]
}

export function officePersonKey(personId: number, kind: OfficePersonKind): string {
  return `${personId}-${kind}`
}

function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

function laterEnd(a: string | null, b: string | null): string | null {
  if (a == null || b == null) return null
  return a > b ? a : b
}

/**
 * One entry per person and kind. Rows with the same title that touch or overlap become
 * one role (the source starts a new row at every election). `termEnd` caps end dates
 * when the government is over; null means it still serves.
 */
export function buildOfficeTermPeople(
  stints: readonly OfficeStintInput[],
  termEnd: string | null,
): OfficeTermPerson[] {
  const ordered = [...stints].sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
  const people = new Map<string, OfficeTermPerson>()

  for (const stint of ordered) {
    const key = officePersonKey(stint.personId, stint.kind)
    const person = people.get(key) ?? { personId: stint.personId, kind: stint.kind, roles: [] }
    people.set(key, person)

    const start = stint.startDate?.slice(0, 10) ?? null
    let end = stint.endDate?.slice(0, 10) ?? null
    if (termEnd && (end == null || end > termEnd)) end = termEnd

    const same = person.roles.findLast((role) => role.title === stint.title)
    if (same && (same.endDate == null || (start ?? '') <= nextDay(same.endDate))) {
      same.endDate = laterEnd(same.endDate, end)
      continue
    }
    person.roles.push({ title: stint.title, startDate: start, endDate: end })
  }

  return [...people.values()]
}
