'use client'

import { useCallback, useState } from 'react'
import { formatSigned, windowFor } from '../charts/chartMath'
import {
  ChartFrame,
  ChartRangeChips,
  type ChartMode,
  type RangeOption,
} from '../charts/ChartFrame'
import { ChartDataTable } from '../charts/ChartDataTable'
import { TimeSeriesChart } from '../charts/TimeSeriesChart'
import type { OfficeDashboardMinisterEra } from '../../lib/fetchOfficeDashboard'
import { MinisterBand } from './MinisterBand'
import { changeAt, formatValue, frequencyLabel, pointPeriod, type HomeSeries } from './homeIndexes'
import { useMediaQuery } from './useMediaQuery'
import { buildShareCardModel } from '../share/shareCardModel'
import { ShareToast, useShareToast } from '../share/ShareToast'
import { useShareChartImage } from '../share/useShareChartImage'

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

function StoryPauseIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2" y="1.5" width="2.6" height="9" />
      <rect x="7.4" y="1.5" width="2.6" height="9" />
    </svg>
  )
}

function StoryPlayIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.2 1.6v8.8L10.4 6 3.2 1.6z" />
    </svg>
  )
}

/**
 * Hero "story line" chart: auto-advancing carousel over the hot indexes,
 * built on the shared mechanic-C pieces (scrub, expand popup, table).
 * Auto-advance pauses on hover / focus, while the popup is open, and stops
 * for good once the reader scrubs or steps through the data. On phone
 * viewports only the pause toggle (or the open popup) holds it: hover, focus
 * and taps on the chart do not, so the charts keep swapping.
 * A pause/resume toggle on the left of the story lines holds or restarts
 * auto-advance.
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
  const [selection, setSelection] = useState<Record<number, number | null>>({})
  const [ranges, setRanges] = useState<Record<number, number>>({})
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [interacted, setInteracted] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const phone = useMediaQuery('(max-width: 640px)')
  const gutter = phone ? 28 : 34

  const count = slides.length
  const slide = slides[Math.min(active, count - 1)]
  const series = slide?.series
  const n = series?.values.length ?? 0
  const range = series ? (ranges[series.key] ?? 0) : 0
  const win = windowFor(n, range)
  const rawSel = series ? (selection[series.key] ?? null) : null
  const sel = rawSel == null || rawSel < win.start || rawSel >= win.end ? null : rawSel

  const select = useCallback(
    (i: number | null) => {
      if (!series) return
      setSelection((prev) => ({ ...prev, [series.key]: i }))
    },
    [series],
  )
  // On phones a tap on the chart is not a reason to stop: only the toggle pauses.
  const interact = useCallback(() => {
    if (!phone) setInteracted(true)
  }, [phone])
  const { share: shareImage, card: shareCard } = useShareChartImage()
  const { status: shareStatus, flash } = useShareToast()
  // Shares the slide as the share card image: the whole series inline, the chosen range in the popup.
  const share = useCallback(async () => {
    if (!slide) return
    const { series: s, eras } = slide
    flash(
      await shareImage({
        model: buildShareCardModel(s, eras, { start: open ? win.start : 0 }),
        url: new URL(s.href, window.location.origin).toString(),
        filename: `state-of-the-nation-${s.indexId}.png`,
      }),
    )
  }, [slide, open, win.start, shareImage, flash])

  if (!slide || !series) return null

  const stopped = userPaused || interacted
  const held = (!phone && (hover || focusWithin)) || open || stopped
  const autoplay = !reducedMotion && count > 1
  const toggleAutoplay = () => {
    if (stopped) {
      setUserPaused(false)
      setInteracted(false)
    } else {
      setUserPaused(true)
    }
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
      source={series.source}
      decimals={series.display.decimals}
      label={series.title}
      maxTicks={mode === 'inline' ? 3 : undefined}
      gutter={mode === 'inline' ? gutter : undefined}
      valueLabels={mode === 'inline' ? 'all' : 'auto'}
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

  return (
    <section
      className={`hm-chartbox${held ? ' is-held' : ''}`}
      aria-roledescription="carousel"
      aria-label="מדדי הממשלה"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={(event) => {
        const target = event.target as HTMLElement
        setFocusWithin(!target.closest('.hm-prog__toggle'))
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false)
      }}
    >
      {count > 1 ? (
        <div className="hm-prog-row">
          {autoplay ? (
            <button
              type="button"
              className="hm-prog__toggle"
              aria-label={stopped ? 'המשך' : 'השהה'}
              title={stopped ? 'המשך' : 'השהה'}
              onClick={toggleAutoplay}
            >
              {stopped ? <StoryPlayIcon /> : <StoryPauseIcon />}
            </button>
          ) : null}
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
        </div>
      ) : null}

      {shareCard}
      {open ? null : <ShareToast {...shareStatus} />}
      <ChartFrame
        key={series.key}
        className="hm-chf"
        title={series.title}
        subtitle={series.office}
        open={open}
        onOpenChange={setOpen}
        onShare={share}
        header={
          <div className="hm-row1__t">
            <small>
              {series.office} · {frequencyLabel(series)}
            </small>
            <span>{series.title}</span>
          </div>
        }
        source={series.source}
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
          <>
            {slide.eras.length > 0 ? (
              <MinisterBand
                eras={slide.eras}
                kind={series.kind}
                dates={series.dates.slice(win.start)}
                labels={series.labels.slice(win.start)}
              />
            ) : null}
            {/* Inside the dialog while it is open, so the modal does not cover it. */}
            {open ? <ShareToast {...shareStatus} /> : null}
          </>
        }
        controls={(mode) =>
          mode === 'popup' ? (
            <ChartRangeChips
              options={rangeOptions(series)}
              value={range}
              onChange={(size) => {
                setRanges((prev) => ({ ...prev, [series.key]: size }))
                setSelection((prev) => ({ ...prev, [series.key]: null }))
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
