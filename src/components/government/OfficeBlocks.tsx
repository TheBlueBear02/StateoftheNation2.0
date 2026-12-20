'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { GovernmentAppointment, GovernmentOfficeGroup } from '../../lib/governmentStructure'
import { getInitials, resolveFactionColor, tintColor } from '../../lib/hemicycle'
import { useReveal } from '../home/useReveal'

const PAGE_SIZE = 9

function officeLead(group: GovernmentOfficeGroup): GovernmentAppointment | null {
  return group.ministers[0] ?? group.deputies[0] ?? null
}

function officeKey(group: GovernmentOfficeGroup): string {
  return `${group.officeId ?? 'none'}-${group.officeName}`
}

type OfficeBlocksProps = {
  officeGroups: GovernmentOfficeGroup[]
  loading: boolean
}

/** Office cards on `/government`: lead minister portrait + office name. */
export function OfficeBlocks({ officeGroups, loading }: OfficeBlocksProps) {
  const reveal = useReveal<HTMLUListElement>()
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const officeSetKey = officeGroups.map(officeKey).join('|')

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [officeSetKey])

  if (!loading && officeGroups.length === 0) return null

  const shown = officeGroups.slice(0, visibleCount)
  const hasMore = visibleCount < officeGroups.length
  const showingAll = officeGroups.length > PAGE_SIZE && !hasMore

  return (
    <section className="hm-gov-offices" aria-labelledby="hm-gov-offices-h">
      <h2 id="hm-gov-offices-h" className="hm-gov-offices__h">
        משרדי הממשלה
      </h2>
      {loading && officeGroups.length === 0 ? (
        <ul className="hm-gov-offices__grid" aria-hidden="true">
          {Array.from({ length: PAGE_SIZE }, (_, i) => (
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
                    {lead ? <small>{lead.fullName}</small> : null}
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
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              הצג עוד
            </button>
          ) : null}
          {showingAll ? (
            <button
              type="button"
              className="hm-gov-offices__more"
              onClick={() => {
                setVisibleCount(PAGE_SIZE)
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
