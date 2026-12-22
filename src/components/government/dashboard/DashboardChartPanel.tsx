'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { formatNumber, formatSigned, windowFor, yearOf } from '../../charts/chartMath'
import { ChartDataTable, type ChartDataTableRow } from '../../charts/ChartDataTable'
import { ChartFrame, ChartRangeChips, type ChartMode, type RangeOption } from '../../charts/ChartFrame'
import { TimeSeriesChart } from '../../charts/TimeSeriesChart'
import type { OfficeDashboardMinisterEra } from '../../../lib/fetchOfficeDashboard'
import { MinisterBand } from '../../home/MinisterBand'
import { changeAt, formatValue, pointPeriod, type HomeSeries } from '../../home/homeIndexes'
import { useMediaQuery } from '../../home/useMediaQuery'
import type { DashboardIndex, EraMode } from './dashboardModel'
import { changeTone, seriesStats, termChange, type EraAverage } from './dashboardStats'
import './chart-panel.css'

type Tone = ReturnType<typeof changeTone>

export type DashboardChartPanelProps = {
  item: DashboardIndex
  /** Eras for the active mode (office ministers or prime ministers). */
  eras: OfficeDashboardMinisterEra[]
  eraMode: EraMode
  canShowPm: boolean
  onEraModeChange: (mode: EraMode) => void
  /** Per-era averages for `eras`, oldest first (the last one is the latest holder). */
  averages: EraAverage[]
  /** Absolute deep link of this chart; '' until the page has mounted. */
  shareUrl: string
}

const STATUS_MS = 2000

/** Range chips that actually narrow the series, plus "all"; none when there is nothing to narrow. */
function rangeOptions(series: HomeSeries): RangeOption[] {
  const n = series.values.length
  const sized = series.monthly
    ? [
        { size: 60, label: '5 שנים' },
        { size: 120, label: '10 שנים' },
      ]
    : [
        { size: 5, label: '5 שנים' },
        { size: 10, label: '10 שנים' },
      ]
  const useful = sized.filter((o) => o.size < n)
  return useful.length > 0 ? [...useful, { size: 0, label: 'הכל' }] : []
}

/** Y gutter wide enough for the longest tick label, so big numbers are not clipped. */
function gutterFor(values: number[], decimals: number, phone: boolean): number {
  const maxAbs = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const chars = formatNumber(maxAbs, decimals).length
  return Math.min(72, Math.max(phone ? 30 : 42, Math.ceil(chars * 6.8 + 10)))
}

/** `2019-05-14`, `2022-12-29` → `2019–2022` (era dates are ISO, year first). */
function yearsOf(start: string, end: string | null): string {
  const a = start.slice(0, 4)
  const b = end ? end.slice(0, 4) : String(new Date().getFullYear())
  return a === b ? a : `\u2066${a}–${b}\u2069`
}

const TONE_WORD: Record<Tone, string> = { good: 'שיפור', bad: 'הרעה', flat: 'ללא שינוי' }

function Delta({ pct, tone }: { pct: number; tone: Tone }) {
  return (
    <>
      <b className={`gd-chart-delta is-${tone}`} dir="ltr">
        {pct !== 0 ? (
          <svg className="gd-chart-arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d={pct > 0 ? 'M8 13V3M3.5 7.5 8 3l4.5 4.5' : 'M8 3v10M3.5 8.5 8 13l4.5-4.5'} />
          </svg>
        ) : null}
        {formatSigned(pct, 1)}%
      </b>
      <span className="hm-sr"> ({TONE_WORD[tone]})</span>
    </>
  )
}

type FigCell = {
  key: string
  label: ReactNode
  value: ReactNode
  note: ReactNode
  live?: boolean
}

function PanelFigures({
  series,
  higherIsBetter,
  selected,
  averages,
  eraMode,
}: {
  series: HomeSeries
  higherIsBetter: boolean
  selected: number | null
  averages: EraAverage[]
  eraMode: EraMode
}) {
  const { values, labels } = series
  const n = values.length
  const stats = useMemo(() => seriesStats(values, labels), [values, labels])
  const unit = series.display.unit
  const cells: FigCell[] = []

  // (a) + (b) follow the scrubbed point, so the numbers above the chart track the pointer.
  const live = selected != null
  const shown = selected ?? n - 1
  cells.push({
    key: 'value',
    live,
    label: live ? 'בנקודה שנבחרה' : 'הנתון האחרון',
    value: (
      <>
        <b>{formatValue(series, values[shown])}</b>
        {unit ? <span>{unit}</span> : null}
      </>
    ),
    note: pointPeriod(series, shown),
  })

  if (stats.changePct != null || live) {
    const pct = changeAt(series, shown)
    cells.push({
      key: 'change',
      live,
      label: 'שינוי',
      value: pct == null ? <b>—</b> : <Delta pct={pct} tone={changeTone(pct, higherIsBetter)} />,
      note: pct == null ? 'אין נקודה קודמת' : `לעומת ${pointPeriod(series, shown - 1)}`,
    })
  }

  // (c) change during the latest holder's term.
  const era = averages.at(-1)
  const term = era ? termChange(era, values, labels) : null
  if (era && term && term.pct != null) {
    const role = eraMode === 'pm' ? 'ראש הממשלה ' : ''
    const label =
      era.endDate == null
        ? `מאז כניסת ${role}${era.fullName}`
        : `בתקופת ${role}${era.fullName} (${yearsOf(era.startDate, era.endDate)})`
    cells.push({
      key: 'term',
      label: (
        <>
          {era.imageUrl ? (
            <img
              className="gd-chart-face"
              src={era.imageUrl}
              alt=""
              width={22}
              height={22}
              style={{ ['--pc' as string]: era.factionColor ?? 'var(--rule)' }}
            />
          ) : null}
          {label}
        </>
      ),
      value: <Delta pct={term.pct} tone={changeTone(term.pct, higherIsBetter)} />,
      note: `מ־${pointPeriod(series, term.from.index)} עד ${pointPeriod(series, term.to.index)}`,
    })
  }

  // (d) the best value on record (lowest when lower is better).
  const best = higherIsBetter ? stats.high : stats.low
  if (best && n >= 3) {
    cells.push({
      key: 'record',
      label: higherIsBetter ? 'הערך הגבוה ביותר' : 'הערך הנמוך ביותר',
      value: (
        <>
          <b>{formatValue(series, best.value)}</b>
          {unit ? <span>{unit}</span> : null}
          {best.index === n - 1 ? <em className="gd-chart-badge">שיא</em> : null}
        </>
      ),
      note: pointPeriod(series, best.index),
    })
  }

  return (
    <dl className="gd-chart-figs" data-count={cells.length} aria-label="נתונים עיקריים">
      {cells.map((cell) => (
        <div key={cell.key} className={cell.live ? 'is-live' : undefined}>
          <dt>{cell.label}</dt>
          <dd className="gd-chart-v">{cell.value}</dd>
          <dd className="gd-chart-note">{cell.note}</dd>
        </div>
      ))}
    </dl>
  )
}

function EraModeToggle({ mode, onChange }: { mode: EraMode; onChange: (mode: EraMode) => void }) {
  return (
    <div className="gd-chart-seg" role="group" aria-label="מי מוצג מתחת לגרף">
      <button type="button" aria-pressed={mode === 'minister'} onClick={() => onChange('minister')}>
        שרים
      </button>
      <button type="button" aria-pressed={mode === 'pm'} onClick={() => onChange('pm')}>
        ראשי ממשלה
      </button>
    </div>
  )
}

/** Copy through the old textarea route where the async clipboard is missing (plain http, old browsers). */
function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}

/** Share sheet on touch devices, copy-to-clipboard elsewhere; returns the status to show, if any. */
async function shareChart(title: string, url: string): Promise<string | null> {
  const coarse = window.matchMedia('(pointer: coarse)').matches
  if (coarse && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: `${title} — מאתר מצב האומה`, url })
      return null
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      // Any other failure (e.g. not allowed): fall back to copying.
    }
  }
  try {
    if (!navigator.clipboard) throw new Error('no clipboard')
    await navigator.clipboard.writeText(url)
    return 'הקישור הועתק'
  } catch {
    return legacyCopy(url) ? 'הקישור הועתק' : 'לא ניתן להעתיק את הקישור'
  }
}

/** Main chart of the government dashboard: header, key figures, chart, minister band, popup with table. */
export function DashboardChartPanel({
  item,
  eras,
  eraMode,
  canShowPm,
  onEraModeChange,
  averages,
  shareUrl,
}: DashboardChartPanelProps) {
  const { series, index } = item
  const headingId = useId()
  const phone = useMediaQuery('(max-width: 640px)')
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState(0)
  const [rawSel, setRawSel] = useState<number | null>(null)
  const [status, setStatus] = useState<{ text: string; on: boolean }>({ text: '', on: false })
  const timers = useRef<number[]>([])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const n = series.values.length
  const win = windowFor(n, range)
  const sel = rawSel == null || rawSel < win.start || rawSel >= win.end ? null : rawSel
  const options = rangeOptions(series)
  const visibleValues = useMemo(() => series.values.slice(win.start), [series.values, win.start])
  const gutter = gutterFor(visibleValues, series.display.decimals, phone)
  const dates = useMemo(() => series.dates.slice(win.start), [series.dates, win.start])
  const labels = useMemo(() => series.labels.slice(win.start), [series.labels, win.start])

  const select = useCallback((i: number | null) => setRawSel(i), [])

  const share = useCallback(async () => {
    const message = await shareChart(series.title, shareUrl || window.location.href)
    if (!message) return
    timers.current.forEach((t) => window.clearTimeout(t))
    setStatus({ text: message, on: true })
    timers.current = [
      window.setTimeout(() => setStatus((s) => ({ ...s, on: false })), STATUS_MS),
      // Text stays through the fade-out, then clears so the live region can announce the next copy.
      window.setTimeout(() => setStatus({ text: '', on: false }), STATUS_MS + 300),
    ]
  }, [series.title, shareUrl])

  const showTitle = series.title !== series.name
  const firstYear = yearOf(series.labels[0] ?? '')
  const lastYear = yearOf(series.labels[n - 1] ?? '')
  const span = firstYear === lastYear ? firstYear : `\u2066${firstYear}–${lastYear}\u2069`
  const unitLine = [series.display.unit, series.monthly ? 'נתון חודשי' : 'נתון שנתי', span]
    .filter(Boolean)
    .join(' · ')

  const chart = (mode: ChartMode) => (
    <TimeSeriesChart
      key={mode}
      kind={series.kind}
      points={series.points}
      start={win.start}
      selected={sel}
      onSelect={select}
      decimals={series.display.decimals}
      label={series.title}
      maxTicks={mode === 'inline' && phone ? 3 : undefined}
      gutter={gutter}
      valueLabels={mode === 'inline' && series.kind === 'bar' ? 'spaced' : 'auto'}
      area={series.kind === 'line'}
      className={mode === 'inline' ? 'gd-chart-plot' : undefined}
    />
  )

  const showEras = eras.length > 0 || canShowPm
  const eraBlock = showEras ? (
    <div className="gd-chart-eras">
      <div className="gd-chart-eras__head">
        <p className="gd-chart-eras__cap">
          {eraMode === 'pm' ? 'ראשי הממשלה בתקופת הגרף' : 'השרים שכיהנו במשרד בתקופת הגרף'}
        </p>
        {canShowPm ? <EraModeToggle mode={eraMode} onChange={onEraModeChange} /> : null}
      </div>
      {eras.length > 0 ? (
        <MinisterBand eras={eras} kind={series.kind} dates={dates} labels={labels} gutter={gutter} />
      ) : (
        <p className="gd-chart-eras__empty">אין נתוני כהונה לתקופה הזאת</p>
      )}
    </div>
  ) : null

  const rows = useMemo(() => {
    const out: ChartDataTableRow[] = []
    for (let i = win.end - 1; i >= win.start; i--) {
      const change = changeAt(series, i)
      out.push({
        index: i,
        cells: [
          pointPeriod(series, i),
          formatValue(series, series.values[i]),
          change == null ? '—' : `${formatSigned(change, 1)}%`,
        ],
      })
    }
    return out
  }, [series, win.end, win.start])

  const statusClass = status.on ? ' is-on' : ''

  return (
    <section className="gd-chart" aria-labelledby={headingId}>
      <ChartFrame
        className="gd-chart-frame"
        title={series.title}
        subtitle={showTitle ? series.name : unitLine}
        source={series.source}
        open={open}
        onOpenChange={setOpen}
        onShare={share}
        header={
          <div className="gd-chart-head">
            {showTitle || index.alert ? (
              <p className="gd-chart-kicker">
                {showTitle ? <span>{series.name}</span> : null}
                {index.alert ? <span className="gd-chart-alert">מדד התראה</span> : null}
              </p>
            ) : null}
            <h2 id={headingId} className="gd-chart-title">
              {series.title}
            </h2>
            <p className="gd-chart-unit">{unitLine}</p>
            <p className={`gd-chart-status${statusClass}`} role="status">
              {status.text}
            </p>
          </div>
        }
        toolbar={
          <PanelFigures
            series={series}
            higherIsBetter={index.higherIsBetter}
            selected={sel}
            averages={averages}
            eraMode={eraMode}
          />
        }
        chart={chart}
        footer={eraBlock}
        popupFooter={
          <>
            {eraBlock}
            {/* Inside the dialog, so it is not made inert with the page behind it. */}
            <p className={`gd-chart-toast${statusClass}`} role="status">
              {status.text}
            </p>
          </>
        }
        controls={
          options.length > 0
            ? () => (
                <div className="gd-chart-range">
                  <ChartRangeChips
                    options={options}
                    value={range}
                    onChange={(size) => {
                      setRange(size)
                      setRawSel(null)
                    }}
                  />
                </div>
              )
            : undefined
        }
        table={
          <ChartDataTable
            caption={series.title}
            columns={[series.monthly ? 'חודש' : 'שנה', series.display.unit || 'ערך', 'שינוי']}
            rows={rows}
            selected={sel}
            onSelect={select}
          />
        }
      />
    </section>
  )
}
