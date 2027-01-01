'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { recentYears } from '../../../lib/adminCoverage'
import {
  ADAPTER_FAMILY_HE,
  fetchOfficeKpiCoverage,
  fetchOfficeKpiStatus,
  setOfficeKpiShown,
  TIER_HE,
  type OfficeKpiCoverageOffice,
  type OfficeKpiPipelineRun,
} from '../../../lib/officeKpiPipeline'
import { formatDateTime, timeAgo } from '../adminFormat'
import { AUTOMATION_HE, automationOf, type Automation } from './automation'
import { CoverageMatrix, MatrixLegend } from './CoverageMatrix'
import { IndexPanel } from './IndexPanel'
import { RecentChanges } from './RecentChanges'
import { StorageMeter } from '../StorageMeter'
import { buildRows, isOverdue, matchesFilter, needsAttention, type MatrixFilter } from './model'

const YEARS_SHOWN = 8

const RUN_STATUS_HE: Record<string, string> = {
  success: 'הצליחה',
  warning: 'הצליחה עם אזהרות',
  error: 'נכשלה',
}

const SOURCE_HE: Record<string, string> = {
  'github-actions': 'GitHub Actions',
  cli: 'הרצה ידנית',
  ui: 'מהממשק',
}

function minutesBetween(a: string, b: string): string {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000)
  return m < 1 ? 'פחות מדקה' : m === 1 ? 'דקה' : `${m} דקות`
}

function RunStrip({ runs }: { runs: OfficeKpiPipelineRun[] }) {
  const run = runs[0]
  if (!run) {
    return (
      <div className="adm-run">
        <p className="adm-empty">
          אין עדיין ריצות רשומות. הצינור רושם ריצה רק כשהמשתנה OFFICE_KPI_LIVE פעיל, אז ריצות ניסיון לא מופיעות כאן.
        </p>
      </div>
    )
  }
  const s = run.summary ?? {}
  const steps: { label: string; value: number; tone?: 'warn' | 'bad' }[] = [
    { label: 'נבדקו', value: s.due ?? 0 },
    { label: 'נמצאו', value: s.found?.length ?? 0 },
    { label: 'פורסמו', value: s.published ?? 0 },
    { label: 'ממתינים לאישור', value: s.pending ?? 0, tone: s.pending ? 'warn' : undefined },
    { label: 'נדחו', value: s.rejected ?? 0, tone: s.rejected ? 'bad' : undefined },
  ]
  const errors = Object.entries(s.errors ?? {})
  const history = [...runs].slice(0, 20).reverse()

  return (
    <div className="adm-run">
      <div>
        <div className="adm-flow" aria-label="הריצה האחרונה">
          {steps.map((step) => (
            <div
              key={step.label}
              className={step.tone === 'warn' ? 'adm-flow__s is-warn' : step.tone === 'bad' ? 'adm-flow__s is-bad' : 'adm-flow__s'}
            >
              <span className="adm-flow__v">{step.value}</span>
              <span className="adm-flow__l">{step.label}</span>
            </div>
          ))}
        </div>
        <p className="adm-run__meta" style={{ margin: '12px 0 0' }}>
          <b>הריצה האחרונה {RUN_STATUS_HE[run.status] ?? run.status}</b> · {formatDateTime(run.finished_at)} ({timeAgo(run.finished_at)}) · נמשכה{' '}
          {minutesBetween(run.started_at, run.finished_at)} · {SOURCE_HE[run.source] ?? run.source}
          {s.overdue ? ` · ${s.overdue} מדדים באיחור בתכנון` : ''}
        </p>
      </div>
      <div className="adm-history-wrap">
        <div className="adm-history" role="img" aria-label={`${history.length} הריצות האחרונות`}>
          {history.map((r) => (
            <span
              key={r.id}
              className={r.status === 'success' ? '' : `is-${r.status}`}
              title={`${formatDateTime(r.finished_at)} · ${RUN_STATUS_HE[r.status] ?? r.status}`}
            />
          ))}
        </div>
        <span>{history.length} הריצות האחרונות, החדשה מימין</span>
      </div>
      {errors.length > 0 ? (
        <ul className="adm-errors">
          {errors.map(([family, message]) => (
            <li key={family}>
              <b>{ADAPTER_FAMILY_HE[family] ?? family}</b>
              <code>{message}</code>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** /admin/pipelines/office-kpis */
export function OfficeKpisDashboard() {
  const [offices, setOffices] = useState<OfficeKpiCoverageOffice[] | null>(null)
  const [runs, setRuns] = useState<OfficeKpiPipelineRun[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<MatrixFilter>('all')
  const [tier, setTier] = useState('all')
  const [automation, setAutomation] = useState<'all' | Automation>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [saving, setSaving] = useState<ReadonlySet<number>>(new Set())
  const [toggleError, setToggleError] = useState<string | null>(null)
  const [loadedAt, setLoadedAt] = useState<string | null>(null)
  const today = useMemo(() => new Date(), [loadedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setLoading(true)
    const [cov, status] = await Promise.all([fetchOfficeKpiCoverage(), fetchOfficeKpiStatus()])
    if (!cov.ok) {
      setError(cov.error)
    } else {
      setError(status.ok ? null : status.error)
      setOffices(cov.offices)
    }
    if (status.ok) setRuns(status.recentRuns)
    setLoadedAt(new Date().toISOString())
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const toggleShown = useCallback(async (indexId: number, shown: boolean) => {
    const apply = (value: boolean) =>
      setOffices(
        (prev) =>
          prev?.map((o) => ({
            ...o,
            indexes: o.indexes.map((i) => (i.indexId === indexId ? { ...i, shown: value } : i)),
          })) ?? null,
      )
    setToggleError(null)
    setSaving((prev) => new Set(prev).add(indexId))
    apply(shown)
    const res = await setOfficeKpiShown(indexId, shown)
    if (res.ok) {
      apply(res.shown)
    } else {
      apply(!shown)
      setToggleError(`השינוי לא נשמר: ${res.error}`)
    }
    setSaving((prev) => {
      const next = new Set(prev)
      next.delete(indexId)
      return next
    })
  }, [])

  const years = useMemo(() => recentYears(today, YEARS_SHOWN), [today])
  const rows = useMemo(() => (offices ? buildRows(offices, today) : []), [offices, today])

  const counts = useMemo(() => {
    const c = { all: rows.length, attention: 0, pending: 0, overdue: 0, error: 0, ok: 0, hidden: 0, pendingValues: 0 }
    for (const r of rows) {
      if (needsAttention(r)) c.attention += 1
      if (r.pending > 0) c.pending += 1
      if (isOverdue(r)) c.overdue += 1
      if (r.health === 'error') c.error += 1
      if (r.health === 'ok') c.ok += 1
      if (!r.index.shown) c.hidden += 1
      c.pendingValues += r.pending
    }
    return c
  }, [rows])

  const automationCounts = useMemo(() => {
    const c: Record<Automation, number> = { auto: 0, review: 0, manual: 0 }
    for (const r of rows) c[automationOf(r.index.registry)] += 1
    return c
  }, [rows])

  const lastErrors = Object.keys(runs[0]?.summary?.errors ?? {})
  const failing = counts.error + lastErrors.length

  const visible = useMemo(() => {
    const q = query.trim()
    return rows.filter(
      (r) =>
        matchesFilter(r, filter) &&
        (tier === 'all' || r.index.registry?.tier === tier) &&
        (automation === 'all' || automationOf(r.index.registry) === automation) &&
        (!q || r.index.name.includes(q) || r.officeName.includes(q)),
    )
  }, [rows, filter, tier, automation, query])

  const selectedRow = rows.find((r) => r.index.indexId === selected) ?? null

  const tile = (key: MatrixFilter, className: string) => ({
    className: `adm-tile${filter === key ? ' is-on' : ''}${className ? ` ${className}` : ''}`,
    onClick: () => setFilter(filter === key ? 'all' : key),
    'aria-pressed': filter === key,
  })

  const segs: { key: MatrixFilter; label: string; n: number }[] = [
    { key: 'all', label: 'הכל', n: counts.all },
    { key: 'attention', label: 'דורש טיפול', n: counts.attention },
    { key: 'pending', label: 'ממתין לאישור', n: counts.pending },
    { key: 'overdue', label: 'באיחור', n: counts.overdue },
    { key: 'hidden', label: 'מוסתרים מהאתר', n: counts.hidden },
  ]

  return (
    <>
      <nav className="adm-crumbs" aria-label="פירורי לחם">
        <Link href="/admin/pipelines">צינורות נתונים</Link>
        <span aria-hidden="true">/</span>
        <span>מדדי משרדים</span>
      </nav>
      <div className="adm-title">
        <div>
          <h1>מדדי משרדים</h1>
          <p>
            הצינור הלילי שמעדכן את מדדי הממשלה באתר. למעלה מה שדורש אותך, למטה כל המדדים לפי שנה. לחיצה על מדד פותחת את
            הפרטים שלו.
          </p>
        </div>
        <div className="adm-title__side">
          {loadedAt ? <span>נטען {formatDateTime(loadedAt)}</span> : null}
          <button type="button" className="adm-btn" onClick={() => void load()} disabled={loading}>
            {loading ? 'טוען…' : 'רענון'}
          </button>
        </div>
      </div>

      {error ? (
        <p className="adm-alert adm-sec" role="alert">
          {error}
        </p>
      ) : null}

      <section className="adm-sec" aria-label="מה דורש טיפול">
        <div className="adm-ledger">
          <button type="button" {...tile('pending', counts.pendingValues ? 'is-warn' : '')}>
            <span className="adm-tile__l">ממתינים לאישור</span>
            <span className="adm-tile__v">{offices ? counts.pendingValues : '–'}</span>
            <span className="adm-tile__s">{counts.pending ? `ב־${counts.pending} מדדים` : 'אין ערכים בתור'}</span>
          </button>
          <button type="button" {...tile('overdue', counts.overdue ? 'is-alert' : '')}>
            <span className="adm-tile__l">מדדים באיחור</span>
            <span className="adm-tile__v">{offices ? counts.overdue : '–'}</span>
            <span className="adm-tile__s">חלון הפרסום נגמר בלי נתון</span>
          </button>
          <button type="button" {...tile('error', failing ? 'is-alert' : '')}>
            <span className="adm-tile__l">מקורות שנכשלו</span>
            <span className="adm-tile__v">{offices ? failing : '–'}</span>
            <span className="adm-tile__s">
              {lastErrors.length
                ? lastErrors.map((f) => ADAPTER_FAMILY_HE[f] ?? f).join(', ')
                : counts.error
                  ? `${counts.error} מדדים עם שגיאת בדיקה`
                  : 'בריצה האחרונה'}
            </span>
          </button>
          <div className="adm-tile adm-tile--static">
            <span className="adm-tile__l">מעודכנים</span>
            <span className="adm-tile__v">
              {offices ? counts.ok : '–'}
              <small>/ {counts.all}</small>
            </span>
            <span className="adm-tile__s">לפי חלון הפרסום של כל מדד</span>
          </div>
        </div>
        <RunStrip runs={runs} />
      </section>

      <RecentChanges runs={runs} onSelect={setSelected} />

      <section className="adm-sec" aria-labelledby="adm-cov-h">
        <div className="adm-sec__h">
          <h2 id="adm-cov-h">כיסוי לפי שנה</h2>
          <span>
            הזמן זורם משמאל לימין · Shift וגלגלת על מדד מגלגלים אותו אחורה עד הנקודה הראשונה
          </span>
        </div>
        <div className="adm-filters">
          <div className="adm-seg" role="group" aria-label="סינון לפי מצב">
            {segs.map((s) => (
              <button key={s.key} type="button" aria-pressed={filter === s.key} onClick={() => setFilter(s.key)}>
                {s.label}
                <small>{s.n}</small>
              </button>
            ))}
          </div>
          <select className="adm-select" value={tier} onChange={(e) => setTier(e.target.value)} aria-label="סוג מקור">
            <option value="all">כל סוגי המקורות</option>
            {Object.entries(TIER_HE).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="adm-select"
            value={automation}
            onChange={(e) => setAutomation(e.target.value as 'all' | Automation)}
            aria-label="אופן העדכון"
          >
            <option value="all">כל אופני העדכון</option>
            {(Object.keys(AUTOMATION_HE) as Automation[]).map((k) => (
              <option key={k} value={k}>
                {AUTOMATION_HE[k]} ({automationCounts[k]})
              </option>
            ))}
          </select>
          <input
            className="adm-search"
            type="search"
            placeholder="חיפוש מדד או משרד"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="חיפוש"
          />
          <MatrixLegend />
        </div>
        {toggleError ? (
          <p className="adm-alert" role="alert">
            {toggleError}
          </p>
        ) : null}
        {offices ? (
          <CoverageMatrix
            rows={visible}
            years={years}
            selected={selected}
            onSelect={setSelected}
            saving={saving}
            onToggleShown={(id, shown) => void toggleShown(id, shown)}
          />
        ) : loading ? (
          <div aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="adm-skel" style={{ height: 22, margin: '18px 0' }} />
            ))}
          </div>
        ) : null}
      </section>

      <StorageMeter />

      {selectedRow ? (
        <IndexPanel
          row={selectedRow}
          today={today}
          onClose={() => setSelected(null)}
          onReviewed={() => void load()}
        />
      ) : null}
    </>
  )
}
