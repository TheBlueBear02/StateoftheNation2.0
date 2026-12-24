'use client'

import { useMemo } from 'react'
import type { GovernmentHistoryPoint } from '../../lib/governmentHistory'
import { HistoryLinePlot } from './HistoryLinePlot'

export type HistorySeriesKey = 'offices' | 'people' | 'women'

export const HISTORY_SERIES: {
  key: HistorySeriesKey
  label: string
  buttonLabel: string
  unit: string
  value: (point: GovernmentHistoryPoint) => number | null
}[] = [
  {
    key: 'offices',
    label: 'משרדים',
    buttonLabel: 'מספר משרדים',
    unit: '',
    value: (point) => point.officeCount,
  },
  {
    key: 'people',
    label: 'שרים וסגני שרים',
    buttonLabel: 'מספר שרים וסגני שרים',
    unit: '',
    value: (point) => point.peopleCount,
  },
  {
    key: 'women',
    label: 'אחוז נשים',
    buttonLabel: 'אחוז נשים בממשלה',
    unit: '%',
    value: (point) => point.womenPct,
  },
]

type GovernmentHistoryPlotProps = {
  points: GovernmentHistoryPoint[]
  series: HistorySeriesKey
  selected: number | null
  onSelect: (index: number | null) => void
  label: string
  className?: string
}

/** One government index across terms. */
export function GovernmentHistoryPlot({ points, series, ...rest }: GovernmentHistoryPlotProps) {
  const spec = HISTORY_SERIES.find((item) => item.key === series) ?? HISTORY_SERIES[0]!
  const linePoints = useMemo(
    () => points.map((point) => ({ year: point.year, value: spec.value(point) })),
    [points, spec],
  )
  return <HistoryLinePlot {...rest} points={linePoints} unit={spec.unit} keyTarget="הממשלה הנבחרת" />
}
