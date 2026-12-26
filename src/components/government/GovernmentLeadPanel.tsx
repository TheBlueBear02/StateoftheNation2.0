'use client'

import { useEffect, type CSSProperties } from 'react'
import type { GovMember } from '../../lib/homeGovernment'
import { getInitials, tintColor } from '../../lib/personDisplay'

import { useReveal } from '../home/useReveal'

type GovernmentLeadPanelProps = {
  member: GovMember | null
  loading?: boolean
}

/** Portrait panel for the selected government member (defaults to PM; strip picks others). */
export function GovernmentLeadPanel({ member, loading = false }: GovernmentLeadPanelProps) {
  const reveal = useReveal<HTMLElement>()

  useEffect(() => {
    if (!member?.imageUrl) return
    const img = new Image()
    img.src = member.imageUrl
  }, [member?.imageUrl])

  if (loading && !member) {
    return (
      <aside className="hm-gov-lead hm-gov-lead--skel" aria-hidden="true">
        <div className="hm-gov-lead__card hm-gov-lead__bone hm-gov-lead__bone--card" />
      </aside>
    )
  }

  if (!member) return null

  return (
    <aside className="hm-gov-lead" aria-label={member.roleTitle}>
      <figure
        ref={reveal}
        className="hm-gov-lead__card"
        style={{ ['--c' as string]: member.partyColor } as CSSProperties}
      >
        <div className="hm-gov-lead__photo">
          {member.imageUrl ? (
            <img key={member.personId} src={member.imageUrl} alt="" />
          ) : (
            <span
              className="hm-gov-lead__init"
              style={{ backgroundColor: tintColor(member.partyColor, 0.16) }}
              aria-hidden="true"
            >
              {getInitials(member.fullName)}
            </span>
          )}
        </div>
        <figcaption className="hm-gov-lead__cap" aria-live="polite">
          <div className="hm-gov-lead__row">
            <strong title={member.fullName}>{member.fullName}</strong>
            <span className="hm-gov-lead__party" title={member.partyName ?? 'ללא שיוך'}>
              {member.partyName ?? 'ללא שיוך'}
            </span>
          </div>
          <span className="hm-gov-lead__role">{member.roleTitle}</span>
        </figcaption>
      </figure>
    </aside>
  )
}