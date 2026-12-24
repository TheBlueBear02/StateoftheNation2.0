'use client'

import { useRef, useState } from 'react'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import { chartInsets } from '../charts/chartMath'
import type { TimeSeriesKind } from '../charts/TimeSeriesChart'
import { useElementSize } from '../charts/useElementSize'
import { MinisterTooltip, ministerHoverProps } from '../government/MinisterTooltip'

type Segment = {
  key: string
  fullName: string
  imageUrl: string | null
  color: string | null
  party: string | null
  days: number
  startYear: number
  endYear: number
  /** Full term dates for the minister card; a merged run keeps its first start and last end. */
  startDate: string
  endDate: string | null
  /** Empty column: nobody headed the ministry then. */
  gap?: boolean
}

const DAY = 86_400_000
const GAP: Omit<Segment, 'key' | 'days'> = {
  fullName: '',
  imageUrl: null,
  color: null,
  party: null,
  startYear: 0,
  endYear: 0,
  startDate: '',
  endDate: null,
  gap: true,
}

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
  // Time no minister headed the ministry stays as an empty column, so later columns
  // keep sitting under their own years.
  let cursor = d0
  const addGap = (until: number) => {
    if (until - cursor >= DAY * 20) segments.push({ ...GAP, key: `gap-${cursor}`, days: (until - cursor) / DAY })
  }
  for (const era of eras) {
    const s = toTime(era.startDate)
    const e = toTime(era.endDate) ?? now
    if (s == null) continue
    const from = Math.max(s, d0, cursor)
    const to = Math.min(e, d1)
    if (to - from < DAY * 20) continue
    addGap(from)
    cursor = to
    const prev = segments[segments.length - 1]
    const endYear = new Date(e).getUTCFullYear()
    if (prev && prev.key === String(era.personId)) {
      prev.days += (to - from) / DAY
      prev.endYear = endYear
      prev.endDate = era.endDate || null
      continue
    }
    segments.push({
      key: String(era.personId),
      fullName: era.fullName,
      imageUrl: era.imageUrl,
      color: era.factionColor,
      party: era.factionName,
      days: (to - from) / DAY,
      startYear: new Date(s).getUTCFullYear(),
      endYear,
      startDate: era.startDate,
      endDate: era.endDate || null,
    })
  }
  addGap(Math.min(d1, now))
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
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)

  // Columns are flex-sized by days; the card needs the hovered column's middle in px.
  const placed: Array<{ s: (typeof segments)[number]; px: number; key: string; center: number }> = []
  let offset = insets.left
  for (const s of segments) {
    const px = total > 0 ? (s.days / total) * plot : 0
    placed.push({ s, px, key: `${s.key}-${s.startYear}`, center: offset + px / 2 })
    offset += px
  }
  const hovered = placed.find((item) => item.key === hoveredKey) ?? null

  return (
    <div
      ref={ref}
      className="hm-band"
      style={{ paddingLeft: insets.left, paddingRight: insets.right }}
      aria-label="השרים שכיהנו במשרד לאורך תקופת הגרף"
      role="list"
    >
      <MinisterTooltip
        minister={
          hovered
            ? {
                fullName: hovered.s.fullName,
                imageUrl: hovered.s.imageUrl,
                party: hovered.s.party,
                startDate: hovered.s.startDate,
                endDate: hovered.s.endDate,
              }
            : null
        }
        center={hovered?.center ?? 0}
        width={width}
      />
      {total > 0 ? (
        <div className="hm-band__row">
          {placed.map(({ s, px, key }) => {
            if (s.gap) return <div key={key} className="hm-band__gap" style={{ flex: s.days }} aria-hidden="true" />
            const years = s.startYear === s.endYear ? `${s.startYear}` : `${s.startYear}–${s.endYear}`
            // Years only when they fit on one row; the photo needs ~32px.
            const showYears = px >= years.length * 6.6 + 8
            const showPhoto = px >= 32
            return (
              <div
                key={key}
                className="hm-band__m"
                style={{ flex: s.days, ['--pc' as string]: s.color ?? 'var(--rule)' }}
                role="listitem"
                {...ministerHoverProps(key, setHoveredKey)}
              >
                {showPhoto ? (
                  s.imageUrl ? (
                    <img src={s.imageUrl} alt="" width={36} height={36} loading="lazy" />
                  ) : (
                    <span className="hm-band__ph" aria-hidden="true" />
                  )
                ) : null}
                {showYears ? <b>{years}</b> : null}
                <span className="hm-sr">{s.fullName}</span>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
