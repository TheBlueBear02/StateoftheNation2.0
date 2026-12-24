'use client'

import Link from 'next/link'
import type { OfficeIndicator } from '../../hooks/useOfficeIndicators'
import { formatValue, pointPeriod, sparkPath } from '../home/homeIndexes'

type OfficeIndicatorsProps = {
  indicators: OfficeIndicator[]
  dashboardHref: string
}

/** A few main indicators of the office, each opening its dashboard chart. */
export function OfficeIndicators({ indicators, dashboardHref }: OfficeIndicatorsProps) {
  if (indicators.length === 0) return null
  return (
    <section className="hm-office-inds" aria-labelledby="hm-office-inds-h">
      <header className="hm-office-inds__head">
        <h2 id="hm-office-inds-h">מדדי המשרד</h2>
        <Link href={dashboardHref} className="hm-gov-offices__more hm-office-inds__all">
          לכל מדדי המשרד
        </Link>
      </header>
      <ul>
        {indicators.map(({ series, info }) => {
          const last = series.values.length - 1
          const spark = sparkPath(series)
          return (
            <li key={series.key}>
              <Link href={series.href} className="hm-office-ind">
                <strong>{series.name}</strong>
                <span className="hm-office-ind__v">
                  <bdi>{formatValue(series, series.values[last])}</bdi>
                  {series.display.unit ? <small>{series.display.unit}</small> : null}
                </span>
                <time>{pointPeriod(series, last)}</time>
                {spark ? (
                  <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
                    <path d={spark} vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
                {info ? <span className="hm-office-ind__i">{info}</span> : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
