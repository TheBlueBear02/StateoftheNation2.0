'use client'

import { useCallback, useState } from 'react'
import { formatSigned, windowFor } from '../charts/chartMath'
import {
  ChartFrame,
  ChartRangeChips,
  ChartReadout,
  type ChartMode,
  type RangeOption,
} from '../charts/ChartFrame'
import { ChartDataTable } from '../charts/ChartDataTable'
import { TimeSeriesChart } from '../charts/TimeSeriesChart'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import { MinisterBand } from './MinisterBand'
import { changeAt, formatValue, pointPeriod, type HomeSeries } from './homeIndexes'
import { useMediaQuery } from './useMediaQuery'

export type HeroSlide = {
  series: HomeSeries
  eras: OfficeDashboardMinisterEra[]
}

const SLIDE_MS = 4000

function rangeOptions(series: HomeSeries): RangeOption[] {
  return series.monthly
    ? [
        { size: 60, label: '5 שנים' },
        { size: 120, label: '10 שנים' },
        { size: 0, label: 'הכל' },
      ]
    : [
        { size: 5, label: '5 שנים' },
        { size: 10, label: '10 שנים' },
        { size: 0, label: 'הכל' },
      ]
}

/**
 * Hero "story line" chart: auto-advancing carousel over the hot indexes,
 * built on the shared mechanic-C pieces (scrub, readout, expand popup, table).
 * Auto-advance pauses on hover / focus, while the popup is open, and stops
 * for good once the reader scrubs or steps through the data.
 */
export function HeroIndexChart({
  slides,
  active,
  onActiveChange,
}: {
  slides: HeroSlide[]
  active: number
  onActiveChange: (index: number) => void
}) {
  const [selection, setSelection] = useState<Record<number, number>>({})
  const [ranges, setRanges] = useState<Record<number, number>>({})
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [interacted, setInteracted] = useState(false)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const phone = useMediaQuery('(max-width: 640px)')
  const gutter = phone ? 28 : 34

  const count = slides.length
  const slide = slides[Math.min(active, count - 1)]
  const series = slide?.series
  const n = series?.values.length ?? 0
  const range = series ? (ranges[series.key] ?? 0) : 0
  const win = windowFor(n, range)
  const rawSel = series ? (selection[series.key] ?? n - 1) : 0
  const sel = rawSel < win.start || rawSel >= win.end ? n - 1 : rawSel

  const select = useCallback(
    (i: number) => {
      if (!series) return
      setSelection((prev) => ({ ...prev, [series.key]: i }))
    },
    [series],
  )
  const interact = useCallback(() => setInteracted(true), [])

  if (!slide || !series) return null

  const held = hover || focusWithin || open || interacted
  const autoplay = !reducedMotion && count > 1

  const readout = (mode: ChartMode) => {
    const floor = mode === 'popup' ? win.start : 0
    const change = changeAt(series, sel, floor)
    const prevPeriod = sel > 0 ? pointPeriod(series, sel - 1) : ''
    const start = mode === 'popup' ? win.start : 0
    return (
      <ChartReadout
        live={interacted || mode === 'popup'}
        onPrev={() => {
          interact()
          select(Math.max(start, sel - 1))
        }}
        onNext={() => {
          interact()
          select(Math.min(n - 1, sel + 1))
        }}
        prevDisabled={sel <= start}
        nextDisabled={sel >= n - 1}
      >
        <div className="hm-ro">
          <span className="hm-ro__v">
            <bdi>{formatValue(series, series.values[sel])}</bdi>
            {series.display.unit ? <small>{series.display.unit}</small> : null}
          </span>
          <span className="hm-ro__p">
            <b>{pointPeriod(series, sel)}</b>
            {change != null ? (
              <>
                {' '}
                <span className="hm-ro__c" dir="ltr">
                  {formatSigned(change, 1)}%
                </span>{' '}
                לעומת {prevPeriod}
              </>
            ) : null}
          </span>
        </div>
      </ChartReadout>
    )
  }

  const chart = (mode: ChartMode) => (
    <TimeSeriesChart
      key={`${series.key}-${mode}`}
      kind={series.kind}
      points={series.points}
      start={mode === 'popup' ? win.start : 0}
      selected={sel}
      onSelect={select}
      onInteract={interact}
      decimals={series.display.decimals}
      label={series.title}
      maxTicks={mode === 'inline' ? 3 : undefined}
      gutter={mode === 'inline' ? gutter : undefined}
      valueLabels={mode === 'inline' ? 'sparse' : 'auto'}
      area
      className={mode === 'inline' ? 'hm-chart' : undefined}
    />
  )

  const rows = []
  for (let i = win.end - 1; i >= win.start; i--) {
    const change = changeAt(series, i, win.start)
    rows.push({
      index: i,
      cells: [
        pointPeriod(series, i),
        formatValue(series, series.values[i]),
        change == null ? '—' : `${formatSigned(change, 1)}%`,
      ],
    })
  }

  const sourceLink = series.source ? (
    <a className="hm-src" href={series.source} target="_blank" rel="noopener noreferrer">
      מקור
    </a>
  ) : null

  return (
    <section
      className={`hm-chartbox${held ? ' is-held' : ''}`}
      aria-roledescription="carousel"
      aria-label="מדדי הממשלה"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false)
      }}
    >
      {count > 1 ? (
        <div className="hm-prog" role="tablist" aria-label="בחירת גרף">
          {slides.map((s, i) => (
            <button
              key={`${s.series.key}-${i === active ? 'on' : 'off'}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`${s.series.office}: ${s.series.title}`}
              className={
                i < active ? 'is-done' : i === active ? (autoplay ? 'is-active' : 'is-done') : undefined
              }
              style={{ ['--slide-ms' as string]: `${SLIDE_MS}ms` }}
              onClick={() => {
                setInteracted(false)
                onActiveChange(i)
              }}
              onAnimationEnd={() => {
                if (i === active) onActiveChange((active + 1) % count)
              }}
            />
          ))}
        </div>
      ) : null}

      <ChartFrame
        key={series.key}
        className="hm-chf"
        inlineReadout={false}
        subtleExpand
        title={series.title}
        subtitle={series.office}
        open={open}
        onOpenChange={setOpen}
        header={
          <div className="hm-row1">
            <div className="hm-row1__t">
              <small>{series.office}</small>
              <span>{series.title}</span>
            </div>
            {sourceLink}
          </div>
        }
        popupActions={sourceLink}
        readout={readout}
        chart={chart}
        footer={
          slide.eras.length > 0 ? (
            <MinisterBand
              eras={slide.eras}
              kind={series.kind}
              dates={series.dates}
              labels={series.labels}
              gutter={gutter}
            />
          ) : null
        }
        popupFooter={
          slide.eras.length > 0 ? (
            <MinisterBand
              eras={slide.eras}
              kind={series.kind}
              dates={series.dates.slice(win.start)}
              labels={series.labels.slice(win.start)}
            />
          ) : null
        }
        controls={(mode) =>
          mode === 'popup' ? (
            <ChartRangeChips
              options={rangeOptions(series)}
              value={range}
              onChange={(size) => {
                setRanges((prev) => ({ ...prev, [series.key]: size }))
                setSelection((prev) => ({ ...prev, [series.key]: n - 1 }))
              }}
            />
          ) : null
        }
        table={
          <ChartDataTable
            caption={series.title}
            columns={[
              series.monthly ? 'חודש' : 'שנה',
              series.display.unit || 'ערך',
              'שינוי',
            ]}
            rows={rows}
            selected={sel}
            onSelect={(i) => {
              interact()
              select(i)
            }}
          />
        }
      />
    </section>
  )
}
