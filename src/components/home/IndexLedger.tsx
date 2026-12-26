'use client'

import Link from 'next/link'
import { formatSigned } from '../charts/chartMath'
import { changeAt, formatValue, pointPeriod, sparkPath, type HomeSeries } from './homeIndexes'
import { useReveal } from './useReveal'

/** Four government index boxes (latest value, change vs previous period, sparkline) and a link to all indexes. */
export function IndexLedger({ series, active }: { series: HomeSeries[]; active: number }) {
  const reveal = useReveal<HTMLDivElement>()
  if (series.length === 0) return null
  return (
    <div ref={reveal} className="hm-ledger">
      {series.slice(0, 4).map((s, i) => {
        const last = s.values.length - 1
        const change = changeAt(s, last)
        return (
          <Link
            key={s.key}
            className={i === active ? 'hm-cell is-on' : 'hm-cell'}
            href={s.href}
            aria-label={`${s.office}: ${s.name} — ${formatValue(s, s.values[last])} ${s.display.unit}, ${pointPeriod(s, last)}`}
          >
            <span className="hm-cell__o">{s.office}</span>
            <span className="hm-cell__n">{s.name}</span>
            <span className="hm-cell__v">
              <bdi>{formatValue(s, s.values[last])}</bdi>
              <small>{s.display.unit || ' '}</small>
            </span>
            <span className="hm-cell__c">
              {change != null ? (
                <>
                  {change > 0 ? '↑' : change < 0 ? '↓' : ''} <bdi dir="ltr">{formatSigned(change, 1)}%</bdi>
                </>
              ) : null}
            </span>
            <svg className="hm-cell__sp" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
              <path d={sparkPath(s)} vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="hm-cell__y">{pointPeriod(s, last)}</span>
          </Link>
        )
      })}
      <Link className="hm-cell hm-cell--all" href="/government/dashboard">
        <span className="hm-cell__btn">לכל מדדי הממשלה</span>
      </Link>
    </div>
  )
}
