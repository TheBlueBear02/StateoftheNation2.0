'use client'

import { useMemo, useState } from 'react'
import {
  CANDIDATE_KIND_HE,
  METHOD_HE,
  type OfficeKpiPipelineRun,
  type OfficeKpiRunChange,
} from '../../../lib/officeKpiPipeline'
import { formatDateTime, formatNumber } from '../adminFormat'

const STATUS_HE: Record<string, string> = {
  auto: 'פורסם אוטומטית',
  pending: 'ממתין לאישור',
  approved: 'אושר',
  edited: 'אושר בעריכה',
  rejected: 'נדחה',
  superseded: 'הוחלף',
}

type Filter = 'all' | 'auto' | 'pending' | 'reviewed'

/** Status now: the review from the candidate row, else the status at run time. */
const statusOf = (c: OfficeKpiRunChange): string => c.review ?? (c.status === 'published' ? 'auto' : c.status)

const REVIEWED = new Set(['approved', 'edited', 'rejected', 'superseded'])

/** Values the last runs staged or published, newest run first (from pipeline_runs.summary.changes). */
export function RecentChanges({
  runs,
  onSelect,
}: {
  runs: OfficeKpiPipelineRun[]
  onSelect: (indexId: number) => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState(false)
  const [depth, setDepth] = useState(1)

  const items = useMemo(
    () =>
      runs.slice(0, depth).flatMap((run) =>
        (run.summary?.changes ?? []).map((c, i) => ({
          ...c,
          st: statusOf(c),
          runId: run.id,
          at: run.finished_at,
          key: `${run.id}-${i}`,
        })),
      ),
    [runs, depth],
  )
  const matches = (st: string, f: Filter) => f === 'all' || (f === 'reviewed' ? REVIEWED.has(st) : st === f)
  const counts = useMemo(
    () => ({
      all: items.length,
      auto: items.filter((c) => matches(c.st, 'auto')).length,
      pending: items.filter((c) => matches(c.st, 'pending')).length,
      reviewed: items.filter((c) => matches(c.st, 'reviewed')).length,
    }),
    [items],
  )
  const visible = items.filter((c) => matches(c.st, filter))

  const segs: { key: Filter; label: string }[] = [
    { key: 'all', label: 'הכל' },
    { key: 'auto', label: 'פורסמו אוטומטית' },
    { key: 'pending', label: 'ממתינים לאישור' },
    { key: 'reviewed', label: 'נבדקו' },
  ]

  const lastCount = runs[0]?.summary?.changes?.length ?? 0
  const depths = [1, 5, 20].filter((d, i) => i === 0 || runs.length > [1, 5, 20][i - 1]!)

  return (
    <section className="ad-sec" aria-labelledby="ad-ch-h">
      <h2 className="ad-sec__h ad-fold" id="ad-ch-h">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="ad-mx__chev" aria-hidden="true" />
          ערכים שנכנסו לאחרונה
        </button>
        <span>
          {runs.length === 0
            ? 'אין ריצות רשומות'
            : lastCount === 0
              ? 'הריצה האחרונה לא הכניסה ערכים'
              : `${lastCount} ערכים בריצה האחרונה`}
        </span>
      </h2>
      {open ? (
        <>
      <div className="ad-filters">
        <div className="ad-seg" role="group" aria-label="כמה ריצות להציג">
          {depths.map((d) => (
            <button key={d} type="button" aria-pressed={depth === d} onClick={() => setDepth(d)}>
              {d === 1 ? 'הריצה האחרונה' : `${Math.min(d, runs.length)} ריצות`}
            </button>
          ))}
        </div>
        <div className="ad-seg" role="group" aria-label="סינון ערכים">
          {segs.map((s) => (
            <button key={s.key} type="button" aria-pressed={filter === s.key} onClick={() => setFilter(s.key)}>
              {s.label}
              <small>{counts[s.key]}</small>
            </button>
          ))}
        </div>
      </div>
      {items.length === 0 ? (
        <p className="ad-empty">{depth === 1 ? 'הריצה האחרונה לא הכניסה ערכים חדשים.' : 'הריצות האלה לא הכניסו ערכים חדשים.'}</p>
      ) : (
      <div className="ad-matrix">
        <table className="ad-ch">
          <thead>
            <tr>
              <th scope="col">מדד</th>
              <th scope="col">תקופה</th>
              <th scope="col" className="ad-ch__n">ערך חדש</th>
              <th scope="col" className="ad-ch__n">קודם</th>
              <th scope="col">סוג</th>
              <th scope="col">מצב</th>
              <th scope="col">ריצה</th>
              <th scope="col">
                <span className="ad-sr">מקור</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.key} onClick={() => onSelect(c.index_id)}>
                <td>
                  <b>{c.name}</b>
                  <small>{c.office}</small>
                </td>
                <td className="ad-num">{c.label}</td>
                <td className="ad-ch__n ad-num">
                  <b>{formatNumber(c.value)}</b>
                </td>
                <td className="ad-ch__n ad-num ad-ch__prev">{formatNumber(c.previous_value)}</td>
                <td>
                  {CANDIDATE_KIND_HE[c.kind] ?? c.kind}
                  <small>{METHOD_HE[c.method] ?? c.method}</small>
                </td>
                <td>
                  <span className={`ad-ch__st ad-ch__st--${c.st}`}>{STATUS_HE[c.st] ?? c.st}</span>
                  {c.st === 'edited' && c.final_value != null ? (
                    <small className="ad-num">פורסם {formatNumber(c.final_value)}</small>
                  ) : null}
                  {REVIEWED.has(c.st) && c.reviewed_at ? (
                    <small className="ad-num">{formatDateTime(c.reviewed_at)}</small>
                  ) : null}
                </td>
                <td className="ad-num ad-ch__at">{formatDateTime(c.at)}</td>
                <td>
                  {c.source_url ? (
                    <a
                      className="ad-link"
                      href={c.source_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      מקור
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
        </>
      ) : null}
    </section>
  )
}
