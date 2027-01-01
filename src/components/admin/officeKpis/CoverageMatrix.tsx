'use client'

import { useEffect, useRef, useState, useLayoutEffect } from 'react'
import { periodKey } from '../../../lib/adminCoverage'
import { ADAPTER_FAMILY_HE } from '../../../lib/officeKpiPipeline'
import { periodWords, timeAgo } from '../adminFormat'
import { AUTOMATION_HE, AUTOMATION_HINT_HE, AUTOMATION_ROW_HE, automationOf, type Automation } from './automation'
import { CELL_HE, HEALTH_HE, maxShift, needsAttention, yearCells, type MatrixRow } from './model'

type Props = {
  rows: MatrixRow[]
  years: number[]
  selected: number | null
  onSelect: (indexId: number) => void
  /** Indexes whose show/hide change is being saved. */
  saving: ReadonlySet<number>
  onToggleShown: (indexId: number, shown: boolean) => void
}

/** Wheel distance (px) that moves a row by one year. */
const WHEEL_STEP = 60

function metaLine(row: MatrixRow): string {
  const reg = row.index.registry
  if (!reg) return 'לא רשום בצינור'
  return `${reg.frequency === 'monthly' ? 'חודשי' : 'שנתי'} · ${ADAPTER_FAMILY_HE[reg.adapterFamily] ?? reg.adapterFamily}`
}

function cellTitle(key: string, state: keyof typeof CELL_HE): string {
  const words = key.length === 4 ? key : `${key.slice(5)}.${key.slice(0, 4)}`
  return `${words}: ${CELL_HE[state]}`
}

/**
 * Indexes (rows, grouped by office) × years (columns); monthly series split each year into 12 bars.
 * Shift + wheel over a row moves only that row back in time, down to its first point.
 * Clicking an office name folds its rows.
 */
export function CoverageMatrix({ rows, years, selected, onSelect, saving, onToggleShown }: Props) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const [shift, setShift] = useState<Record<number, number>>({})
  const [hovered, setHovered] = useState<number | null>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const wheelAcc = useRef(0)
  const rowsRef = useRef(rows)
  useLayoutEffect(() => {
    rowsRef.current = rows
  })

  // React registers wheel listeners as passive, so preventDefault needs a native listener.
  useEffect(() => {
    const table = tableRef.current
    if (!table) return
    const onWheel = (e: WheelEvent) => {
      if (!e.shiftKey) return
      const tr = (e.target as HTMLElement).closest<HTMLTableRowElement>('tr[data-index]')
      if (!tr) return
      const id = Number(tr.dataset.index)
      const row = rowsRef.current.find((r) => r.index.indexId === id)
      if (!row) return
      const limit = maxShift(row, years)
      if (limit === 0) return
      e.preventDefault()
      // Browsers turn shift+wheel into deltaX; some keep deltaY.
      wheelAcc.current += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      const steps = Math.trunc(wheelAcc.current / WHEEL_STEP)
      if (steps === 0) return
      wheelAcc.current -= steps * WHEEL_STEP
      setShift((prev) => {
        const next = Math.min(limit, Math.max(0, (prev[id] ?? 0) + steps))
        if (next === (prev[id] ?? 0)) return prev
        return { ...prev, [id]: next }
      })
    }
    table.addEventListener('wheel', onWheel, { passive: false })
    return () => table.removeEventListener('wheel', onWheel)
  }, [years])

  const yearsFor = (id: number | null) => {
    const k = id == null ? 0 : (shift[id] ?? 0)
    return years.map((y) => y - k)
  }

  const groups: { officeId: number; officeName: string; rows: MatrixRow[] }[] = []
  for (const row of rows) {
    const last = groups.at(-1)
    if (last && last.officeId === row.officeId) last.rows.push(row)
    else groups.push({ officeId: row.officeId, officeName: row.officeName, rows: [row] })
  }

  if (rows.length === 0) {
    return <p className="adm-empty">אין מדדים שמתאימים לסינון.</p>
  }

  const headYears = yearsFor(hovered)
  const headShifted = hovered != null && (shift[hovered] ?? 0) > 0

  const toggle = (officeId: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(officeId)) next.delete(officeId)
      else next.add(officeId)
      return next
    })

  return (
    <div className="adm-matrix">
      <table className="adm-mx" ref={tableRef} onMouseLeave={() => setHovered(null)}>
        <thead>
          <tr>
            <th scope="col">מדד</th>
            <th scope="col" className="adm-mx__auto">
              עדכון
            </th>
            <th scope="col" className="adm-mx__show">
              מוצג באתר
            </th>
            <th scope="col" className="adm-mx__last">
              נקודה אחרונה
            </th>
            {[...headYears].reverse().map((y) => (
              <th key={y} scope="col" className={headShifted ? 'adm-mx__yr is-shifted' : 'adm-mx__yr'}>
                {y}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => {
          const attention = group.rows.filter(needsAttention).length
          const open = !collapsed.has(group.officeId)
          return (
            <tbody key={group.officeId}>
              <tr className="adm-mx__office">
                <th colSpan={years.length + 4} scope="colgroup">
                  <button
                    type="button"
                    className="adm-mx__toggle"
                    aria-expanded={open}
                    onClick={() => toggle(group.officeId)}
                  >
                    <span className="adm-mx__chev" aria-hidden="true" />
                    {group.officeName}
                    <small>
                      {group.rows.length} מדדים{attention > 0 ? ` · ${attention} דורשים טיפול` : ''}
                    </small>
                  </button>
                </th>
              </tr>
              {open
                ? group.rows.map((row) => {
                    const id = row.index.indexId
                    const freq = row.index.registry?.frequency ?? 'yearly'
                    const lastKey = row.latest ? periodKey(row.latest.d, freq) : null
                    const rowYears = yearsFor(id)
                    const automation = automationOf(row.index.registry)
                    const shifted = (shift[id] ?? 0) > 0
                    const cls = ['adm-mx__row', selected === id ? 'is-on' : '', shifted ? 'is-shifted' : '', row.index.shown ? '' : 'is-hidden']
                      .filter(Boolean)
                      .join(' ')
                    return (
                      <tr
                        key={id}
                        data-index={id}
                        className={cls}
                        onClick={() => onSelect(id)}
                        onMouseEnter={() => setHovered(id)}
                      >
                        <td className="adm-mx__name">
                          <button type="button" onClick={(e) => (e.stopPropagation(), onSelect(id))}>
                            <span className={`adm-dot adm-dot--${row.health}`} title={HEALTH_HE[row.health]} />
                            <span className="adm-sr">{HEALTH_HE[row.health]}: </span>
                            <span>
                              <b>{row.index.name}</b>
                              <small>{metaLine(row)}</small>
                            </span>
                          </button>
                        </td>
                        <td className="adm-mx__auto">
                          <span className={`adm-auto adm-auto--${automation}`} title={AUTOMATION_HINT_HE[automation]}>
                            {AUTOMATION_ROW_HE[automation]}
                            {automation === 'review' ? <span className="adm-sr">, באישור</span> : null}
                          </span>
                        </td>
                        <td className="adm-mx__show" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            role="switch"
                            className="adm-switch"
                            aria-checked={row.index.shown}
                            aria-label={`הצגת ${row.index.name} באתר`}
                            title={row.index.shown ? 'מוצג באתר. לחיצה תסתיר אותו' : 'מוסתר מהאתר. לחיצה תציג אותו'}
                            disabled={saving.has(id)}
                            onClick={() => onToggleShown(id, !row.index.shown)}
                          />
                        </td>
                        <td className="adm-mx__last">
                          <b className="adm-num">{row.latest ? periodWords(row.latest.d, freq) : '—'}</b>
                          {shifted ? (
                            <span className="adm-mx__shift adm-num">
                              מציג {rowYears[0]}–{rowYears.at(-1)}
                            </span>
                          ) : row.index.check?.lastCheckedAt ? (
                            `נבדק ${timeAgo(row.index.check.lastCheckedAt)}`
                          ) : (
                            'לא נבדק'
                          )}
                        </td>
                        {[...rowYears].reverse().map((year) => (
                          <td key={year} className="adm-mx__yr">
                            <div
                              className={freq === 'monthly' ? 'adm-cells adm-cells--m' : 'adm-cells'}
                              aria-hidden="true"
                            >
                              {yearCells(row, year).map((c) => (
                                <span
                                  key={c.key}
                                  className={`adm-c adm-c--${c.state}${c.key === lastKey ? ' is-last' : ''}`}
                                  title={cellTitle(c.key, c.state)}
                                />
                              ))}
                            </div>
                          </td>
                        ))}
                      </tr>
                    )
                  })
                : null}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

export function MatrixLegend() {
  const items: { state: keyof typeof CELL_HE; label: string }[] = [
    { state: 'data', label: 'באתר' },
    { state: 'pending', label: 'ממתין לאישור' },
    { state: 'overdue', label: 'באיחור' },
    { state: 'expected', label: 'צפוי עכשיו' },
    { state: 'gap', label: 'חסר בהיסטוריה' },
    { state: 'future', label: 'עוד לא צפוי' },
  ]
  return (
    <div className="adm-legend" aria-label="מקרא">
      {(Object.keys(AUTOMATION_HE) as Automation[]).map((k) => (
        <span key={k} className={`adm-auto adm-auto--${k}`} title={AUTOMATION_HINT_HE[k]}>
          {AUTOMATION_HE[k]}
        </span>
      ))}
      {items.map((i) => (
        <span key={i.state}>
          <span className={`adm-c adm-c--${i.state}`} />
          {i.label}
        </span>
      ))}
    </div>
  )
}
