'use client'

import Link from 'next/link'
import { formatSigned, yearOf } from '../charts/chartMath'
import { changeAt, formatValue, pointPeriod, type HomeSeries } from './homeIndexes'
import { useReveal } from './useReveal'

const SPARK_YEARS = 5

/** Sparkline path in a 100×30 box: the last 5 calendar years up to the latest point. */
function sparkPath({ values, labels }: HomeSeries): string {
  const lastYear = Number(yearOf(labels[labels.length - 1] ?? ''))
  const v = values.filter((_, i) => Number(yearOf(labels[i]!)) > lastYear - SPARK_YEARS)
  if (v.length < 2) return ''
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const span = hi - lo || 1
  return v
    .map((y, i) => {
      const x = 2 + (96 * i) / (v.length - 1)
      const yy = 26 - (22 * (y - lo)) / span
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${yy.toFixed(1)}`
    })
    .join(' ')
}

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
