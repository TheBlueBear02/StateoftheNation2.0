'use client'

import { useEffect, useRef } from 'react'

export type ChartDataTableRow = {
  /** Point index in the chart's data. */
  index: number
  cells: string[]
}

export type ChartDataTableProps = {
  caption: string
  columns: string[]
  /** Rows in display order (newest first for time series). */
  rows: ChartDataTableRow[]
  selected: number | null
  onSelect: (index: number) => void
}

/**
 * Accessible alternative to the SVG chart. The selected row is highlighted
 * (`aria-current`) and kept in view; tapping a row selects that point.
 */
export function ChartDataTable({ caption, columns, rows, selected, onSelect }: ChartDataTableProps) {
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const row = box.querySelector<HTMLTableRowElement>('tr[aria-current="true"]')
    if (!row || box.scrollHeight <= box.clientHeight + 2) return
    const top = row.offsetTop
    const h = row.offsetHeight
    if (top < box.scrollTop + h * 2 || top > box.scrollTop + box.clientHeight - h * 2) {
      box.scrollTop = Math.max(0, top - h * 2)
    }
  }, [selected])

  return (
    <div className="chp-table">
      <h3>טבלת נתונים</h3>
      <div ref={boxRef} className="chp-table__scroll" tabIndex={0} role="region" aria-label={`טבלת נתונים: ${caption}`}>
        <table>
          <caption className="chp-sr">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const on = row.index === selected
              return (
                <tr
                  key={row.index}
                  aria-current={on ? 'true' : undefined}
                  className={on ? 'is-selected' : undefined}
                  onClick={() => onSelect(row.index)}
                >
                  {row.cells.map((cell, k) => (
                    <td key={k}>{k > 0 ? <bdi dir="ltr">{cell}</bdi> : cell}</td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
