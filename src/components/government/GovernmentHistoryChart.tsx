'use client'

import { useState } from 'react'
import { formatNumber, windowFor } from '../charts/chartMath'
import { KNESSET_DATA_URL } from '../charts/ChartActions'
import { ChartDataTable } from '../charts/ChartDataTable'
import {
  ChartFrame,
  ChartRangeChips,
  type ChartMode,
  type RangeOption,
} from '../charts/ChartFrame'
import type { GovernmentHistoryPoint } from '../../lib/governmentHistory'
import {
  GovernmentHistoryPlot,
  HISTORY_SERIES,
  type HistorySeriesKey,
} from './GovernmentHistoryPlot'

const HISTORY_TITLE = 'נתוני הממשלות לאורך השנים (בסיום\u00A0כהונתן)'

const RANGE_OPTIONS: RangeOption[] = [
  { size: 10, label: '10 ממשלות' },
  { size: 20, label: '20 ממשלות' },
  { size: 0, label: 'הכל' },
]

type GovernmentHistoryChartProps = {
  points: GovernmentHistoryPoint[]
  loading: boolean
  error: string | null
}

/** One cross-government chart. Buttons choose which of the three indexes is drawn. */
export function GovernmentHistoryChart({
  points,
  loading,
  error,
}: GovernmentHistoryChartProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [range, setRange] = useState(0)
  const [open, setOpen] = useState(false)
  const [series, setSeries] = useState<HistorySeriesKey>('offices')

  const pointsFor = (mode: ChartMode) => {
    const win = mode === 'popup' ? windowFor(points.length, range) : { start: 0, end: points.length }
    return points.slice(win.start, win.end)
  }

  const selectedIn = (list: GovernmentHistoryPoint[]) => {
    const index = list.findIndex((point) => point.governmentId === selectedId)
    return index >= 0 ? index : null
  }

  const selectIn = (list: GovernmentHistoryPoint[], index: number | null) => {
    setSelectedId(index == null ? null : (list[index]?.governmentId ?? null))
  }

  const spec = HISTORY_SERIES.find((item) => item.key === series) ?? HISTORY_SERIES[0]!

  const seriesButtons = (
    <div className="hm-gov-hist__series" role="group" aria-label="מדד בגרף">
      {HISTORY_SERIES.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={series === item.key}
          onClick={() => setSeries(item.key)}
        >
          {item.buttonLabel}
        </button>
      ))}
    </div>
  )

  if (error) {
    return (
      <section className="hm-gov-hist" aria-labelledby="government-history-title">
        <h2 id="government-history-title" className="hm-gov-hist__title">
          {HISTORY_TITLE}
        </h2>
        <p className="hm-gov-hero__error" role="alert">
          לא ניתן לטעון את ההשוואה בין הממשלות
        </p>
      </section>
    )
  }

  if (loading || points.length === 0) {
    return (
      <section className="hm-gov-hist" aria-labelledby="government-history-title">
        <h2 id="government-history-title" className="hm-gov-hist__title">
          {HISTORY_TITLE}
        </h2>
        <div className="hm-gov-hist__skel" aria-hidden="true" />
      </section>
    )
  }

  const chart = (mode: ChartMode) => {
    const list = pointsFor(mode)
    return (
      <GovernmentHistoryPlot
        key={`${mode}-${series}`}
        points={list}
        series={series}
        selected={selectedIn(list)}
        onSelect={(index) => selectIn(list, index)}
        label={`${spec.label} לפי ממשלה`}
        className={mode === 'popup' ? 'ghp--popup' : undefined}
      />
    )
  }

  const tablePoints = pointsFor('popup')
  const rows = []
  for (let i = tablePoints.length - 1; i >= 0; i--) {
    const row = tablePoints[i]!
    rows.push({
      index: i,
      cells: [
        `הממשלה ה־${row.governmentNumber}`,
        formatNumber(row.officeCount),
        formatNumber(row.peopleCount),
        row.womenPct == null ? '—' : `${formatNumber(row.womenPct)}%`,
      ],
    })
  }

  return (
    <section className="hm-gov-hist" aria-labelledby="government-history-title">
      <ChartFrame
        className="hm-gov-hist__frame"
        title={HISTORY_TITLE}
        subtitle={null}
        open={open}
        onOpenChange={setOpen}
        source={KNESSET_DATA_URL}
        header={
          <h2 id="government-history-title" className="hm-gov-hist__title">
            {HISTORY_TITLE}
          </h2>
        }
        toolbar={seriesButtons}
        chart={chart}
        controls={(mode) =>
          mode === 'popup' ? (
            <>
              {seriesButtons}
              <ChartRangeChips options={RANGE_OPTIONS} value={range} onChange={setRange} />
            </>
          ) : null
        }
        table={
          <ChartDataTable
            caption="משרדים, שרים וסגני שרים ואחוז הנשים לפי ממשלה"
            columns={['ממשלה', 'משרדים', 'שרים וסגנים', 'נשים']}
            rows={rows}
            selected={selectedIn(tablePoints)}
            onSelect={(index) => selectIn(tablePoints, index)}
          />
        }
      />
    </section>
  )
}
