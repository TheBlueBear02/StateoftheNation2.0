'use client'

import { ADAPTER_FAMILY_HE } from '../../../lib/officeKpiPipeline'
import { periodKey } from '../../../lib/adminCoverage'
import { periodWords, timeAgo } from '../adminFormat'
import { CELL_HE, HEALTH_HE, type MatrixRow } from './model'

type Props = {
  rows: MatrixRow[]
  years: number[]
  selected: number | null
  onSelect: (indexId: number) => void
}

function metaLine(row: MatrixRow): string {
  const reg = row.index.registry
  if (!reg) return 'לא רשום בצינור'
  const parts = [reg.frequency === 'monthly' ? 'חודשי' : 'שנתי', ADAPTER_FAMILY_HE[reg.adapterFamily] ?? reg.adapterFamily]
  if (!reg.automated) parts.push('לא אוטומטי')
  return parts.join(' · ')
}

/** Indexes (rows, grouped by office) × years (columns); monthly series split each year into 12 bars. */
export function CoverageMatrix({ rows, years, selected, onSelect }: Props) {
  const groups: { officeId: number; officeName: string; rows: MatrixRow[] }[] = []
  for (const row of rows) {
    const last = groups.at(-1)
    if (last && last.officeId === row.officeId) last.rows.push(row)
    else groups.push({ officeId: row.officeId, officeName: row.officeName, rows: [row] })
  }

  if (rows.length === 0) {
    return <p className="ad-empty">אין מדדים שמתאימים לסינון.</p>
  }

  return (
    <div className="ad-matrix">
      <table className="ad-mx">
        <thead>
          <tr>
            <th scope="col">מדד</th>
            <th scope="col" className="ad-mx__last">
              נקודה אחרונה
            </th>
            {[...years].reverse().map((y) => (
              <th key={y} scope="col" className="ad-mx__yr">
                {y}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => {
          const attention = group.rows.filter((r) => r.health !== 'ok').length
          return (
            <tbody key={group.officeId}>
              <tr className="ad-mx__office">
                <th colSpan={years.length + 2} scope="colgroup">
                  {group.officeName}
                  <small>
                    {group.rows.length} מדדים{attention > 0 ? ` · ${attention} דורשים טיפול` : ''}
                  </small>
                </th>
              </tr>
              {group.rows.map((row) => {
                const freq = row.index.registry?.frequency ?? 'yearly'
                const lastKey = row.latest ? periodKey(row.latest.d, freq) : null
                return (
                  <tr
                    key={row.index.indexId}
                    className={selected === row.index.indexId ? 'ad-mx__row is-on' : 'ad-mx__row'}
                    onClick={() => onSelect(row.index.indexId)}
                  >
                    <td className="ad-mx__name">
                      <button type="button" onClick={(e) => (e.stopPropagation(), onSelect(row.index.indexId))}>
                        <span className={`ad-dot ad-dot--${row.health}`} title={HEALTH_HE[row.health]} />
                        <span className="ad-sr">{HEALTH_HE[row.health]}: </span>
                        <span>
                          <b>{row.index.name}</b>
                          <small>{metaLine(row)}</small>
                        </span>
                      </button>
                    </td>
                    <td className="ad-mx__last">
                      <b className="ad-num">{row.latest ? periodWords(row.latest.d, freq) : '—'}</b>
                      {row.index.check?.lastCheckedAt ? `נבדק ${timeAgo(row.index.check.lastCheckedAt)}` : 'לא נבדק'}
                    </td>
                    {[...row.years].reverse().map(({ year, cells }) => (
                      <td key={year} className="ad-mx__yr">
                        <div
                          className={freq === 'monthly' ? 'ad-cells ad-cells--m' : 'ad-cells'}
                          aria-hidden="true"
                        >
                          {cells.map((c) => (
                            <span
                              key={c.key}
                              className={`ad-c ad-c--${c.state}${c.key === lastKey ? ' is-last' : ''}`}
                              title={`${c.key.length === 4 ? c.key : `${c.key.slice(5)}.${c.key.slice(0, 4)}`}: ${CELL_HE[c.state]}`}
                            />
                          ))}
                        </div>
                      </td>
                    ))}

                  </tr>
                )
              })}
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
    <div className="ad-legend" aria-label="מקרא">
      {items.map((i) => (
        <span key={i.state}>
          <span className={`ad-c ad-c--${i.state}`} />
          {i.label}
        </span>
      ))}
    </div>
  )
}
