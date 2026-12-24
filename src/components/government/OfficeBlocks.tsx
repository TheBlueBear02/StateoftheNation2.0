'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { GovernmentAppointment, GovernmentOfficeGroup } from '../../lib/governmentStructure'
import { getInitials, resolveFactionColor, tintColor } from '../../lib/personDisplay'

import { useMediaQuery } from '../home/useMediaQuery'
import { useReveal } from '../home/useReveal'

const PAGE_SIZE = 9
const PHONE_PAGE_SIZE = 6
/** More than this makes cards uneven; the office page lists everyone. */
const MAX_PEOPLE = 2

function officeLead(group: GovernmentOfficeGroup): GovernmentAppointment | null {
  return group.ministers[0] ?? group.deputies[0] ?? null
}

function officeSize(group: GovernmentOfficeGroup): number {
  return group.ministers.length + group.deputies.length
}

function officeKey(group: GovernmentOfficeGroup): string {
  return `${group.officeId ?? 'none'}-${group.officeName}`
}

type OfficeBlocksProps = {
  officeGroups: GovernmentOfficeGroup[]
  loading: boolean
}

/** Office cards on `/government`: lead minister portrait, office name, and its first people with their roles. */
export function OfficeBlocks({ officeGroups, loading }: OfficeBlocksProps) {
  const reveal = useReveal<HTMLUListElement>()
  // Same breakpoint as the one-column grid in government-home.css.
  const pageSize = useMediaQuery('(max-width: 640px)') ? PHONE_PAGE_SIZE : PAGE_SIZE
  const [pages, setPages] = useState(1)
  const visibleCount = pages * pageSize
  const officeSetKey = officeGroups.map(officeKey).join('|')

  useEffect(() => {
    setPages(1)
  }, [officeSetKey])

  if (!loading && officeGroups.length === 0) return null

  // Most ministers and deputies first; ties keep the incoming order.
  const shown = [...officeGroups]
    .sort((a, b) => officeSize(b) - officeSize(a))
    .slice(0, visibleCount)
  const hasMore = visibleCount < officeGroups.length
  const showingAll = officeGroups.length > pageSize && !hasMore

  return (
    <section className="hm-gov-offices" aria-labelledby="hm-gov-offices-h">
      <h2 id="hm-gov-offices-h" className="hm-gov-offices__h">
        משרדי הממשלה
      </h2>
      {loading && officeGroups.length === 0 ? (
        <ul className="hm-gov-offices__grid" aria-hidden="true">
          {Array.from({ length: pageSize }, (_, i) => (
            <li key={i} className="hm-gov-office hm-gov-office--skel" />
          ))}
        </ul>
      ) : (
        <>
          <ul ref={reveal} className="hm-gov-offices__grid">
            {shown.map((group) => {
              const lead = officeLead(group)
              const color = lead
                ? resolveFactionColor(lead.factionId, lead.factionColor, lead.factionName)
                : '#c5c9cf'
              const people = [...group.ministers, ...group.deputies].slice(0, MAX_PEOPLE)
              const body = (
                <>
                  <span className="hm-gov-office__pic">
                    {lead?.imageUrl ? (
                      <img src={lead.imageUrl} alt="" loading="lazy" />
                    ) : (
                      <span
                        className="hm-gov-office__init"
                        style={{ backgroundColor: tintColor(color, 0.16), color }}
                        aria-hidden="true"
                      >
                        {lead ? getInitials(lead.fullName) : '—'}
                      </span>
                    )}
                  </span>
                  <span className="hm-gov-office__text">
                    <strong>{group.officeName}</strong>
                    {people.map((person) => (
                      <span key={person.id} className="hm-gov-office__person">
                        <b>{person.fullName}</b>
                        {/* With no role on record, roleTitle falls back to the office name. */}
                        {person.roleTitle !== person.officeName ? (
                          <small>{person.roleTitle}</small>
                        ) : null}
                      </span>
                    ))}
                  </span>
                </>
              )
              return (
                <li key={officeKey(group)}>
                  {group.officeId != null ? (
                    <Link className="hm-gov-office" href={`/government/${group.officeId}`}>
                      {body}
                    </Link>
                  ) : (
                    <article className="hm-gov-office">{body}</article>
                  )}
                </li>
              )
            })}
          </ul>
          {hasMore ? (
            <button
              type="button"
              className="hm-gov-offices__more"
              onClick={() => setPages((count) => count + 1)}
            >
              הצג עוד
            </button>
          ) : null}
          {showingAll ? (
            <button
              type="button"
              className="hm-gov-offices__more"
              onClick={() => {
                setPages(1)
                document.getElementById('hm-gov-offices-h')?.scrollIntoView({ block: 'start' })
              }}
            >
              הצג פחות
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
