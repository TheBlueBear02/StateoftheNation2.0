'use client'

import type { OfficePerson } from '../../hooks/useOfficeTermPeople'
import { formatGovernmentDate } from '../../lib/governmentTermFormat'
import { getInitials, resolveFactionColor, tintColor } from '../../lib/personDisplay'

function PersonCard({ person }: { person: OfficePerson }) {
  const color = resolveFactionColor(person.factionId, person.factionColor, person.factionName)
  return (
    <li className="hm-gov-office hm-office-person">
      <span className="hm-gov-office__pic">
        {person.imageUrl ? (
          <img src={person.imageUrl} alt="" loading="lazy" />
        ) : (
          <span
            className="hm-gov-office__init"
            style={{ backgroundColor: tintColor(color, 0.16), color }}
            aria-hidden="true"
          >
            {getInitials(person.fullName)}
          </span>
        )}
      </span>
      <span className="hm-gov-office__text">
        <strong>{person.fullName}</strong>
        <span className="hm-gov-of__party">
          <i style={{ background: color }} aria-hidden="true" />
          {person.factionName?.trim() || 'ללא שיוך'}
        </span>
        {person.roles.map((role) => (
          <span key={`${role.title}-${role.startDate}`} className="hm-gov-office__person">
            {/* With no role on record, the title falls back to the office name. */}
            {role.title !== person.officeName ? <b>{role.title}</b> : null}
            <small>
              {formatGovernmentDate(role.startDate)} עד{' '}
              {role.endDate ? formatGovernmentDate(role.endDate) : 'היום'}
            </small>
          </span>
        ))}
      </span>
    </li>
  )
}

function PeopleSection({ id, title, people }: { id: string; title: string; people: OfficePerson[] }) {
  if (people.length === 0) return null
  return (
    <section className="hm-office-people" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="hm-gov-offices__grid">
        {people.map((person) => (
          <PersonCard key={person.key} person={person} />
        ))}
      </ul>
    </section>
  )
}

type OfficePeopleProps = {
  people: OfficePerson[]
  /** Keys of the people in the end-of-term snapshot, in display order. */
  currentKeys: string[]
}

/** Ministers and then deputies, followed by whoever left the office before the government ended. */
export function OfficePeople({ people, currentKeys }: OfficePeopleProps) {
  const current = currentKeys
    .map((key) => people.find((person) => person.key === key))
    .filter((person): person is OfficePerson => person != null)
  const left = people.filter((person) => !currentKeys.includes(person.key))

  return (
    <>
      <PeopleSection
        id="hm-office-ministers"
        title={current.some((person) => person.kind === 'deputy') ? 'שרים וסגני שרים' : 'שרים'}
        people={current}
      />
      <PeopleSection id="hm-office-left" title="סיימו את תפקידם במהלך הכהונה" people={left} />
    </>
  )
}
