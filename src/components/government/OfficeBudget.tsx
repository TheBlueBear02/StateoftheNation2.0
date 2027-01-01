'use client'

import { useMemo, useState } from 'react'
import { formatNumber, formatSigned } from '../charts/chartMath'
import { ChartDataTable } from '../charts/ChartDataTable'
import { TimeSeriesChart } from '../charts/TimeSeriesChart'
import { ChartFrame } from '../charts/ChartFrame'
import {
  budgetScale,
  budgetYearChange,
  formatOfficeBudget,
  type OfficeBudgetSnapshot,
} from '../../lib/governmentOfficeBudget'
import type { OfficeMinisterSpan } from '../../hooks/useOfficeMinisterTimeline'
import { OfficeMinisterStrip } from './OfficeMinisterStrip'

type OfficeFiguresProps = {
  /** Snapshot already set to the shown year. */
  budget: OfficeBudgetSnapshot
  year: number
  rank: { rank: number; of: number } | null
  /** The year is older than the government, which has no budget data of its own yet. */
  beforeTerm: boolean
}

/** Budget of the shown year, change from the year before, and place among the offices. */
export function OfficeFigures({ budget, year, rank, beforeTerm }: OfficeFiguresProps) {
  const label = formatOfficeBudget(budget.latestValue)
  const change = budgetYearChange(budget, year)
  return (
    <dl className="hm-office-figs">
      <div>
        <dt>תקציב {year}</dt>
        <dd>
          <b>{label.value}</b> <span>{label.unit}</span>
        </dd>
        <dd className="hm-office-figs__note">
          {beforeTerm ? 'ביצוע בפועל. השנה האחרונה שיש לה נתונים, לפני כהונת הממשלה' : 'ביצוע בפועל'}
        </dd>
      </div>
      {change != null ? (
        <div>
          <dt>שינוי לעומת {year - 1}</dt>
          <dd>
            <b dir="ltr">{formatSigned(change, 1)}%</b>
          </dd>
          <dd className="hm-office-figs__note">ללא התאמה לאינפלציה</dd>
        </div>
      ) : null}
      {rank ? (
        <div>
          <dt>דירוג לפי גודל התקציב</dt>
          <dd>
            <b>{rank.rank}</b> <span>מתוך {rank.of}</span>
          </dd>
          <dd className="hm-office-figs__note">משרדי הממשלה שיש להם נתוני תקציב</dd>
        </div>
      ) : null}
    </dl>
  )
}

type OfficeBudgetChartProps = {
  budget: OfficeBudgetSnapshot
  /** First and last calendar year of the government; `end` is null while it serves. */
  term: { start: number; end: number | null }
  governmentNumber: number
  /** Heads of the ministry across governments, drawn under the chart. */
  ministers: OfficeMinisterSpan[]
}

const TITLE = 'תקציב המשרד לאורך השנים'

/** Every budget year on record, with the government's own years shaded. */
export function OfficeBudgetChart({ budget, term, governmentNumber, ministers }: OfficeBudgetChartProps) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const years = useMemo(() => budget.years.filter((item) => item.value > 0), [budget.years])
  const scale = useMemo(() => budgetScale(years.map((item) => item.value)), [years])
  const points = useMemo(
    () => years.map((item) => ({ year: item.year, value: item.value / scale.divisor, sourceUrl: item.sourceUrl })),
    [scale.divisor, years],
  )
  if (points.length < 2) return null

  const inTerm = (value: number) => value >= term.start && value <= (term.end ?? Infinity)
  const from = points.findIndex((point) => inTerm(point.year))
  const to = points.findLastIndex((point) => inTerm(point.year))
  const band = from >= 0 ? { from, to } : null

  const wanted = points.findIndex((point) => point.year === picked)
  const selected = wanted >= 0 ? wanted : null
  const select = (index: number | null) => setPicked(index == null ? null : (points[index]?.year ?? null))

  const strip =
    ministers.length > 0 ? (
      <OfficeMinisterStrip
        spans={ministers}
        years={points.map((point) => point.year)}
        selectedYear={picked}
      />
    ) : null

  return (
    <section className="hm-office-chart" aria-labelledby="hm-office-budget-h">
      <ChartFrame
        title={TITLE}
        subtitle={`${scale.unit}, ביצוע בפועל, ללא התאמה לאינפלציה`}
        source={budget.source}
        open={open}
        onOpenChange={setOpen}
        header={
          <div>
            <h2 id="hm-office-budget-h">{TITLE}</h2>
            <p>{scale.unit}, ביצוע בפועל, ללא התאמה לאינפלציה</p>
          </div>
        }
        chart={(mode) => (
          <TimeSeriesChart
            key={mode}
            kind="bar"
            points={points.map((point) => ({
              axisLabel: String(point.year),
              value: point.value,
              period: String(point.year),
              sourceUrl: point.sourceUrl,
            }))}
            source={budget.source}
            decimals={1}
            selected={selected}
            onSelect={select}
            band={band}
            valueLabels="spaced"
            label={`${TITLE}, ${scale.unit}`}
          />
        )}
        footer={strip}
        popupFooter={strip}
        table={
          <ChartDataTable
            caption={TITLE}
            columns={['שנה', scale.unit]}
            rows={points
              .map((point, index) => ({ index, cells: [String(point.year), formatNumber(point.value, 1)] }))
              .reverse()}
            selected={selected}
            onSelect={select}
          />
        }
      />
      {band ? (
        <p className="hm-office-chart__foot">
          <span>
            <i aria-hidden="true" />
            שנות הממשלה ה־{governmentNumber}
          </span>
        </p>
      ) : null}
    </section>
  )
}
