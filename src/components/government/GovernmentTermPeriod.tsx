'use client'

import { formatGovernmentDate } from '../../lib/governmentTermFormat'
import type { GovernmentOption } from '../../lib/supabase'

type GovernmentTermPeriodProps = {
  government: GovernmentOption | null
}

export function GovernmentTermPeriod({ government }: GovernmentTermPeriodProps) {
  if (!government) return null
  const start = formatGovernmentDate(government.startDate)
  const end = government.endDate ? formatGovernmentDate(government.endDate) : 'היום'

  return (
    <p className="hm-gov-hero__period">
      <span className="hm-gov-hero__period-l">תקופת כהונה</span>
      <span className="hm-gov-hero__dates">
        <time dateTime={government.startDate ?? undefined}>{start}</time>
        <span className="hm-gov-hero__dates-sep" aria-hidden="true">
          עד
        </span>
        <time dateTime={government.endDate ?? undefined}>{end}</time>
      </span>
    </p>
  )
}