'use client'

import { useRef, useState } from 'react'
import type { OfficeMinisterSpan } from '../../hooks/useOfficeMinisterTimeline'
import { spansInYear, yearShare } from '../../lib/officeMinisterTimeline'
import { chartInsets } from '../charts/chartMath'
import { useElementSize } from '../charts/useElementSize'
import { MinisterTooltip, ministerHoverProps } from './MinisterTooltip'

type OfficeMinisterStripProps = {
  /** Not empty: the width is measured once, on mount. */
  spans: OfficeMinisterSpan[]
  /** Years of the chart's bars, oldest first. */
  years: number[]
  /** Year pointed at in the chart; null marks nobody. */
  selectedYear: number | null
}

export function spanYears(span: OfficeMinisterSpan): string {
  const from = span.startDate.slice(0, 4)
  if (!span.endDate) return `${from}–היום`
  const to = span.endDate.slice(0, 4)
  return from === to ? from : `${from}–${to}`
}

const spanKey = (span: OfficeMinisterSpan) => `${span.personId}-${span.startDate}`

/** The ministry's heads under the budget chart, each placed under the years they served. */
export function OfficeMinisterStrip({ spans, years, selectedYear }: OfficeMinisterStripProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const { width } = useElementSize(ref)
  const insets = chartInsets(width, 'bar')
  const plot = Math.max(0, width - insets.left - insets.right)
  const placed = spans
    .map((span) => {
      const from = yearShare(years, span.startDate)
      const to = span.endDate ? yearShare(years, span.endDate) : 1
      return { span, left: insets.left + from * plot, px: (to - from) * plot }
    })
    .filter((item) => item.px >= 1)

  const inYear = selectedYear == null ? [] : spansInYear(spans, selectedYear)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const hovered = placed.find((item) => spanKey(item.span) === hoveredKey) ?? null

  return (
    <div className="hm-office-strip">
      <MinisterTooltip
        minister={
          hovered
            ? {
                fullName: hovered.span.fullName,
                imageUrl: hovered.span.imageUrl,
                party: hovered.span.factionName,
                startDate: hovered.span.startDate,
                endDate: hovered.span.endDate,
              }
            : null
        }
        center={hovered ? hovered.left + hovered.px / 2 : 0}
        width={width}
      />
      <div ref={ref} className="hm-office-strip__row" role="list" aria-label="השרים שעמדו בראש המשרד בשנות הגרף">
        {placed.map(({ span, left, px }) => {
          const label = spanYears(span)
          const key = spanKey(span)
          return (
            <div
              key={key}
              className={`hm-band__m${inYear.includes(span) ? ' is-on' : ''}`}
              style={{ left, width: px, ['--pc' as string]: span.factionColor }}
              role="listitem"
              {...ministerHoverProps(key, setHoveredKey)}
            >
              {/* The photo needs about 32px; years only when they fit on one row. */}
              {px >= 32 ? (
                span.imageUrl ? (
                  <img src={span.imageUrl} alt="" width={36} height={36} loading="lazy" />
                ) : (
                  <span className="hm-band__ph" aria-hidden="true" />
                )
              ) : null}
              {px >= label.length * 6.6 + 8 ? <b aria-hidden="true">{label}</b> : null}
              <span className="hm-sr">
                {span.fullName}, {label}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
