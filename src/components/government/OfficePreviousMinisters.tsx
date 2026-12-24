'use client'

import type { OfficeMinisterSpan } from '../../hooks/useOfficeMinisterTimeline'
import { getInitials, tintColor } from '../../lib/personDisplay'
import { spanYears } from './OfficeMinisterStrip'

/** Who headed the ministry before the minister in the portrait, newest first. */
export function OfficePreviousMinisters({ spans }: { spans: OfficeMinisterSpan[] }) {
  if (spans.length === 0) return null
  return (
    <section className="hm-office-prev" aria-labelledby="hm-office-prev-h">
      <h2 id="hm-office-prev-h">השרים הקודמים</h2>
      <ol>
        {spans.map((span) => (
          <li key={`${span.personId}-${span.startDate}`}>
            {span.imageUrl ? (
              <img src={span.imageUrl} alt="" width={36} height={36} loading="lazy" />
            ) : (
              <span
                className="hm-office-prev__init"
                style={{ backgroundColor: tintColor(span.factionColor, 0.16) }}
                aria-hidden="true"
              >
                {getInitials(span.fullName)}
              </span>
            )}
            <strong>{span.fullName}</strong>
            <bdi dir="ltr" className="hm-office-prev__y">{spanYears(span)}</bdi>
          </li>
        ))}
      </ol>
    </section>
  )
}
