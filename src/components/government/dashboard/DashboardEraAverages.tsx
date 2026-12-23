'use client'

import { useId, useState, type CSSProperties } from 'react'
import { formatNumber } from '../../charts/chartMath'
import { formatValue } from '../../home/homeIndexes'
import { getInitials, tintColor } from '../../../lib/personDisplay'
import type { DashboardIndex, EraMode } from './dashboardModel'
import { changeTone, type EraAverage } from './dashboardStats'
import './era-averages.css'

const MAX_ROWS = 8
const FALLBACK_COLOR = '#4890fd'

type DashboardEraAveragesProps = {
  item: DashboardIndex
  /** Oldest first, as `eraAverages` returns them. */
  averages: EraAverage[]
  mode: EraMode
}

type Row = {
  era: EraAverage
  /** Change from the era before it in time, in percent; null for the oldest or when not computable. */
  pct: number | null
  hasPrev: boolean
}

function percentFrom(prev: number, next: number): number | null {
  if (!Number.isFinite(prev) || !Number.isFinite(next) || prev === 0) return null
  return ((next - prev) / Math.abs(prev)) * 100
}

/** Same reading as the office page minister list: `2019–2022`, `2025–היום`, or one year. */
function eraYears(era: EraAverage): string {
  const from = era.startDate.slice(0, 4)
  if (!era.endDate) return `${from}–היום`
  const to = era.endDate.slice(0, 4)
  return from === to ? from : `${from}–${to}`
}

function countWords(count: number, monthly: boolean): string {
  if (monthly) return count === 1 ? 'חודש אחד' : count === 2 ? 'חודשיים' : `${count} חודשים`
  return count === 1 ? 'שנה אחת' : count === 2 ? 'שנתיים' : `${count} שנים`
}

function bestIndex(averages: EraAverage[], higherIsBetter: boolean): number {
  let best = 0
  for (let i = 1; i < averages.length; i++) {
    const a = averages[i]!.average
    const b = averages[best]!.average
    // Ties go to the newer era.
    if (higherIsBetter ? a >= b : a <= b) best = i
  }
  return best
}

/** Each minister's (or prime minister's) average of the selected index, newest first. */
export function DashboardEraAverages({ item, averages, mode }: DashboardEraAveragesProps) {
  const headingId = useId()
  const [expanded, setExpanded] = useState(false)
  if (averages.length < 2) return null

  const { series } = item
  const higherIsBetter = item.index.higherIsBetter
  const unit = series.display.unit
  const rule = series.monthly
    ? 'ממוצע החודשים שבהם כיהנו'
    : 'ממוצע השנים שבהן כיהנו לפחות חצי שנה'

  const maxAbs = Math.max(...averages.map((era) => Math.abs(era.average)), 0)
  const best = averages.length >= 3 ? averages[bestIndex(averages, higherIsBetter)] : null

  const rows: Row[] = averages
    .map((era, i) => {
      const prev = i > 0 ? averages[i - 1]! : null
      return { era, pct: prev ? percentFrom(prev.average, era.average) : null, hasPrev: prev != null }
    })
    .reverse()
  const shown = expanded ? rows : rows.slice(0, MAX_ROWS)

  return (
    <section className="gd-eras" aria-labelledby={headingId}>
      <header className="gd-eras__head">
        <h2 id={headingId} className="gd-eras__title">
          {mode === 'pm' ? 'ממוצע לפי ראש ממשלה' : 'ממוצע לפי שר'}
        </h2>
        <p className="gd-eras__rule">
          {rule}.{unit ? ` הערכים ב${unit}.` : null}
        </p>
      </header>

      {/* The key replays the bar animation when the index or the mode changes. */}
      <ol className="gd-eras__list" key={`${item.index.id}-${mode}`}>
        {shown.map(({ era, pct, hasPrev }) => {
          const color = era.factionColor ?? FALLBACK_COLOR
          const ratio = maxAbs > 0 ? Math.abs(era.average) / maxAbs : 0
          const tone = changeTone(pct, higherIsBetter)
          const isBest = era === best
          const serving = era.endDate == null
          return (
            <li
              key={`${era.personId}-${era.startDate}`}
              className={isBest ? 'gd-eras__row gd-eras__row--best' : 'gd-eras__row'}
              style={{ ['--pc' as string]: color, ['--r' as string]: ratio } as CSSProperties}
            >
              <div className="gd-eras__who">
                {era.imageUrl ? (
                  <img
                    className="gd-eras__photo"
                    src={era.imageUrl}
                    alt=""
                    width={40}
                    height={40}
                    loading="lazy"
                  />
                ) : (
                  <span
                    className="gd-eras__photo gd-eras__init"
                    style={{ backgroundColor: tintColor(color, 0.16) }}
                    aria-hidden="true"
                  >
                    {getInitials(era.fullName)}
                  </span>
                )}
                <div className="gd-eras__id">
                  <div className="gd-eras__name-line">
                    <strong className="gd-eras__name">{era.fullName}</strong>
                    {serving ? <span className="gd-eras__tag gd-eras__tag--now">בתפקיד</span> : null}
                    {isBest ? <span className="gd-eras__tag gd-eras__tag--best">הטוב ביותר</span> : null}
                  </div>
                  <div className="gd-eras__meta">
                    {era.factionName ? (
                      <>
                        <span className="gd-eras__party">{era.factionName}</span>
                        <span className="gd-eras__dot" aria-hidden="true">
                          ·
                        </span>
                      </>
                    ) : null}
                    <bdi dir="ltr" className="gd-eras__years">
                      {eraYears(era)}
                    </bdi>
                  </div>
                </div>
              </div>

              <p className="gd-eras__value">
                <span className="hm-sr">ממוצע: </span>
                <bdi className="gd-eras__num">{formatValue(series, era.average)}</bdi>
                {unit ? <span className="gd-eras__unit"> {unit}</span> : null}
                <span className="hm-sr"> (על בסיס {countWords(era.count, series.monthly)})</span>
              </p>

              <div className="gd-eras__track" aria-hidden="true">
                <span className="gd-eras__fill" />
              </div>

              <div className="gd-eras__change">
                {hasPrev ? <DeltaChip pct={pct} tone={tone} /> : null}
              </div>
            </li>
          )
        })}
      </ol>

      {rows.length > MAX_ROWS ? (
        <button
          type="button"
          className="gd-eras__more"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? 'הצגת פחות' : `הצגת כל ${rows.length}`}
        </button>
      ) : null}
    </section>
  )
}

function DeltaChip({ pct, tone }: { pct: number | null; tone: 'good' | 'bad' | 'flat' }) {
  if (pct == null) {
    return (
      <span className="gd-eras__chip">
        <span aria-hidden="true">—</span>
        <span className="hm-sr">אין השוואה לתקופה הקודמת</span>
      </span>
    )
  }
  const abs = Math.abs(pct)
  const text = `${formatNumber(abs, abs >= 100 ? 0 : 1)}%`
  if (tone === 'flat') {
    return (
      <span className="gd-eras__chip">
        <span className="hm-sr">ללא שינוי לעומת התקופה הקודמת, </span>
        {text}
      </span>
    )
  }
  const up = pct > 0
  return (
    <span className={`gd-eras__chip gd-eras__chip--${tone}`}>
      <span aria-hidden="true">{up ? '↑' : '↓'}</span>
      <span className="hm-sr">
        {up ? 'עלייה' : 'ירידה'} של{' '}
      </span>
      <bdi>{text}</bdi>
      <span className="hm-sr">
        {' '}
        לעומת התקופה הקודמת ({tone === 'good' ? 'שיפור' : 'הרעה'})
      </span>
    </span>
  )
}
