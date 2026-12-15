'use client'

import { useRef } from 'react'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import { chartInsets } from '../charts/chartMath'
import type { TimeSeriesKind } from '../charts/TimeSeriesChart'
import { useElementSize } from '../charts/useElementSize'

type Segment = {
  key: string
  fullName: string
  imageUrl: string | null
  days: number
  startYear: number
  endYear: number
}

const DAY = 86_400_000

function toTime(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso)
  return Number.isNaN(t) ? null : t
}

/** Time domain covered by the chart's x axis. */
function chartTimeDomain(
  kind: TimeSeriesKind,
  dates: string[],
  labels: string[],
): [number, number] | null {
  if (dates.length === 0) return null
  if (kind === 'bar') {
    const firstYear = Number(/(\d{4})\s*$/.exec(labels[0] ?? '')?.[1] ?? NaN)
    const lastYear = Number(/(\d{4})\s*$/.exec(labels[labels.length - 1] ?? '')?.[1] ?? NaN)
    if (Number.isFinite(firstYear) && Number.isFinite(lastYear)) {
      return [Date.UTC(firstYear, 0, 1), Date.UTC(lastYear + 1, 0, 1)]
    }
  }
  const first = toTime(dates[0])
  const last = toTime(dates[dates.length - 1])
  if (first == null || last == null || last <= first) return null
  return [first, last]
}

function buildMinisterSegments(
  eras: OfficeDashboardMinisterEra[],
  domain: [number, number],
  now = Date.now(),
): Segment[] {
  const [d0, d1] = domain
  const segments: Segment[] = []
  for (const era of eras) {
    const s = toTime(era.startDate)
    const e = toTime(era.endDate) ?? now
    if (s == null) continue
    const from = Math.max(s, d0)
    const to = Math.min(e, d1)
    if (to - from < DAY * 20) continue
    const prev = segments[segments.length - 1]
    const endYear = new Date(e).getUTCFullYear()
    if (prev && prev.key === String(era.personId)) {
      prev.days += (to - from) / DAY
      prev.endYear = endYear
      continue
    }
    segments.push({
      key: String(era.personId),
      fullName: era.fullName,
      imageUrl: era.imageUrl,
      days: (to - from) / DAY,
      startYear: new Date(s).getUTCFullYear(),
      endYear,
    })
  }
  return segments
}

/**
 * Minister photo timeline under an index chart. Shares the chart's x insets so
 * each minister's column sits under the years they served.
 */
export function MinisterBand({
  eras,
  kind,
  dates,
  labels,
  gutter,
}: {
  eras: OfficeDashboardMinisterEra[]
  kind: TimeSeriesKind
  dates: string[]
  labels: string[]
  gutter?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const { width } = useElementSize(ref)
  const domain = chartTimeDomain(kind, dates, labels)
  const segments = domain ? buildMinisterSegments(eras, domain) : []
  const insets = chartInsets(width, kind, gutter)
  const total = segments.reduce((sum, s) => sum + s.days, 0)
  const plot = Math.max(1, width - insets.left - insets.right)

  return (
    <div
      ref={ref}
      className="hm-band"
      style={{ paddingLeft: insets.left, paddingRight: insets.right }}
      aria-label="השרים שכיהנו במשרד לאורך תקופת הגרף"
      role="list"
    >
      {total > 0 ? (
        <div className="hm-band__row">
          {segments.map((s) => {
            const px = (s.days / total) * plot
            const stacked = px < 64
            const years = s.startYear === s.endYear ? `${s.startYear}` : null
            return (
              <div
                key={`${s.key}-${s.startYear}`}
                className="hm-band__m"
                style={{ flex: s.days }}
                role="listitem"
                title={`${s.fullName} · ${s.startYear}–${s.endYear}`}
              >
                {px >= 24 ? (
                  s.imageUrl ? (
                    <img src={s.imageUrl} alt="" width={30} height={30} loading="lazy" />
                  ) : (
                    <span className="hm-band__ph" aria-hidden="true" />
                  )
                ) : null}
                {px >= 24 ? (
                  <b>
                    {years ? (
                      years
                    ) : stacked ? (
                      <>
                        {s.startYear}
                        <br />
                        {s.endYear}
                      </>
                    ) : (
                      `${s.startYear}–${s.endYear}`
                    )}
                  </b>
                ) : null}
                <span className="hm-sr">{s.fullName}</span>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
