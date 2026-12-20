'use client'

import { useEffect, useMemo, useState } from 'react'
import { formatNumber, windowFor } from '../charts/chartMath'
import { ChartDataTable } from '../charts/ChartDataTable'
import {
  ChartExpandButton,
  ChartFrame,
  ChartRangeChips,
  ChartReadout,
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

function formatSeries(point: GovernmentHistoryPoint, key: HistorySeriesKey): string {
  const spec = HISTORY_SERIES.find((item) => item.key === key) ?? HISTORY_SERIES[0]!
  const value = spec.value(point)
  if (value == null) return '—'
  return `${formatNumber(value)}${spec.unit}`
}

type GovernmentHistoryChartProps = {
  points: GovernmentHistoryPoint[]
  loading: boolean
  error: string | null
  currentGovernmentNumber: number | null
}

/** One cross-government chart. Buttons choose which of the three indexes is drawn. */
export function GovernmentHistoryChart({
  points,
  loading,
  error,
  currentGovernmentNumber,
}: GovernmentHistoryChartProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [range, setRange] = useState(0)
  const [open, setOpen] = useState(false)
  const [series, setSeries] = useState<HistorySeriesKey>('offices')

  const currentIndex = useMemo(
    () => points.findIndex((point) => point.governmentNumber === currentGovernmentNumber),
    [currentGovernmentNumber, points],
  )

  useEffect(() => {
    if (currentIndex < 0) return
    setSelectedId(points[currentIndex]!.governmentId)
  }, [currentIndex, points])

  const pointsFor = (mode: ChartMode) => {
    const win = mode === 'popup' ? windowFor(points.length, range) : { start: 0, end: points.length }
    return points.slice(win.start, win.end)
  }

  const selectedIn = (list: GovernmentHistoryPoint[]) => {
    const index = list.findIndex((point) => point.governmentId === selectedId)
    return index >= 0 ? index : Math.max(0, list.length - 1)
  }

  const selectIn = (list: GovernmentHistoryPoint[], index: number) => {
    const next = list[index]
    if (next) setSelectedId(next.governmentId)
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

  const readout = (mode: ChartMode) => {
    const list = pointsFor(mode)
    const selected = selectedIn(list)
    const point = list[selected] ?? null
    return (
      <ChartReadout
        onPrev={() => selectIn(list, Math.max(0, selected - 1))}
        onNext={() => selectIn(list, Math.min(list.length - 1, selected + 1))}
        prevDisabled={selected <= 0}
        nextDisabled={selected >= list.length - 1}
        prevLabel="הממשלה הקודמת"
        nextLabel="הממשלה הבאה"
        live={mode === 'popup'}
      >
        {point ? (
          <div className="hm-gov-hist__ro">
            <strong>הממשלה ה־{point.governmentNumber}</strong>
            <span>
              {formatSeries(point, series)} {spec.label}
            </span>
          </div>
        ) : null}
      </ChartReadout>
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
      <h2 id="government-history-title" className="hm-gov-hist__title">
        {HISTORY_TITLE}
      </h2>
      <div className="hm-gov-hist__toolbar">
        {seriesButtons}
        <div className="hm-gov-hist__actions">
          <button
            type="button"
            className="chp-iconbtn"
            aria-label="שיתוף הגרף"
            title="שיתוף"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <path d="M8.59 13.51 15.42 17.49" />
              <path d="M15.41 6.51 8.59 10.49" />
            </svg>
          </button>
          <ChartExpandButton title={HISTORY_TITLE} onClick={() => setOpen(true)} />
        </div>
      </div>
      <ChartFrame
        className="hm-gov-hist__frame"
        title={HISTORY_TITLE}
        subtitle={null}
        open={open}
        onOpenChange={setOpen}
        showExpand={false}
        header={null}
        readout={readout}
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
