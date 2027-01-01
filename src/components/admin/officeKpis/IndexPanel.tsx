'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { releaseWindow } from '../../../lib/officeKpiPeriods'
import { keyStart, nextKey, periodKey } from '../../../lib/adminCoverage'
import {
  ADAPTER_FAMILY_HE,
  CANDIDATE_KIND_HE,
  CHECK_STATUS_HE,
  METHOD_HE,
  reviewOfficeKpiCandidate,
  TIER_HE,
  type OfficeKpiCandidate,
} from '../../../lib/officeKpiPipeline'
import { publicLink } from '../../../lib/officeKpiSourceLink'
import { formatDate, formatDateTime, formatNumber, periodWords, timeAgo } from '../adminFormat'
import { AUTOMATION_HE, AUTOMATION_HINT_HE, automationOf } from './automation'
import { bulkApprovable } from './bulkApprove'
import type { MatrixRow } from './model'
import { SourcesSection } from './SourcesSection'

const FLAG_HE: Record<string, string> = {
  jump_3sd: 'קפיצה חריגה מול ההיסטוריה',
  jump: 'קפיצה חריגה',
  revision: 'תיקון לערך קיים',
  bare_digit_quote: 'הציטוט הוא מספר בלבד',
}

function verdict(row: MatrixRow, today: Date): string {
  const reg = row.index.registry
  switch (row.health) {
    case 'unknown':
      return reg ? 'אין עדיין נתונים למדד הזה.' : 'המדד לא רשום בצינור, אז אין לו חלון פרסום.'
    case 'error':
      return 'הבדיקה האחרונה של המקור נכשלה. הפרטים בשגיאה למטה.'
    case 'overdue':
      return row.overdue === 1
        ? 'באיחור: תקופה אחת חסרה אחרי שחלון הפרסום שלה נגמר.'
        : `באיחור: ${row.overdue} תקופות חסרות אחרי שחלון הפרסום שלהן נגמר.`
    case 'pending':
      return row.pending === 1 ? 'ערך אחד ממתין לאישור שלך.' : `${row.pending} ערכים ממתינים לאישור שלך.`
    case 'ok': {
      if (!reg || !row.latest) return 'מעודכן.'
      const next = nextKey(periodKey(row.latest.d, reg.frequency))
      const w = releaseWindow(keyStart(next), reg.frequency, reg.release)
      const words = periodWords(keyStart(next), reg.frequency)
      const open = today.getTime() >= w.start.getTime()
      return open
        ? `מעודכן. ${words} צפוי עד ${formatDate(w.end.toISOString())}, והצינור בודק אותו בלילות.`
        : `מעודכן. ${words} צפוי בין ${formatDate(w.start.toISOString())} ל־${formatDate(w.end.toISOString())}.`
    }
  }
}

/** Last 12 points plus the pending values, as a small line chart. */
function Spark({ row }: { row: MatrixRow }) {
  const freq = row.index.registry?.frequency ?? 'yearly'
  const pts = row.index.points.slice(-12)
  const extra = row.index.candidates
    .filter((c) => !pts.some((p) => p.d === c.recordedAt.slice(0, 10)))
    .map((c) => ({ d: c.recordedAt.slice(0, 10), v: c.value }))
    .sort((a, b) => a.d.localeCompare(b.d))
  if (pts.length + extra.length < 2) return <p className="adm-empty">אין מספיק נקודות לגרף.</p>

  const all = [...pts.map((p) => ({ d: p.d, v: p.v })), ...extra]
  const W = 460
  const H = 120
  const lo = Math.min(...all.map((p) => p.v))
  const hi = Math.max(...all.map((p) => p.v))
  const span = hi - lo || Math.abs(hi) || 1
  const x = (i: number) => 8 + ((W - 16) * i) / Math.max(1, all.length - 1)
  const y = (v: number) => 14 + (H - 40) * (1 - (v - lo) / span)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ')
  const lastI = pts.length - 1

  return (
    <svg className="adm-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="הסדרה האחרונה והערכים הממתינים">
      <line className="adm-spark__grid" x1="0" x2={W} y1={H - 22} y2={H - 22} />
      {extra.length > 0 && lastI >= 0 ? (
        <path
          d={`M${x(lastI)} ${y(pts[lastI]!.v)} ${extra.map((p, i) => `L${x(pts.length + i)} ${y(p.v)}`).join(' ')}`}
          fill="none"
          stroke="#e0a028"
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />
      ) : null}
      <path className="adm-spark__line" d={line} />
      {lastI >= 0 ? <circle className="adm-spark__last" cx={x(lastI)} cy={y(pts[lastI]!.v)} r="3.5" /> : null}
      {extra.map((p, i) => (
        <circle key={`${p.d}-${i}`} className="adm-spark__new" cx={x(pts.length + i)} cy={y(p.v)} r="5" />
      ))}
      <text className="adm-spark__lab" x={x(0)} y={H - 6} textAnchor="start">
        {periodWords(all[0]!.d, freq)}
      </text>
      <text className="adm-spark__lab" x={x(all.length - 1)} y={H - 6} textAnchor="end">
        {periodWords(all.at(-1)!.d, freq)}
      </text>
    </svg>
  )
}

/** What is typed in each card now, so approve-all publishes corrections and not the original value. */
type Drafts = Map<number, { value: string; link: string }>

function CandidateReview({
  candidate,
  frequency,
  drafts,
  locked,
  onDone,
}: {
  candidate: OfficeKpiCandidate
  frequency: 'yearly' | 'monthly'
  drafts: RefObject<Drafts>
  /** True while approve-all is running. */
  locked: boolean
  onDone: () => void
}) {
  const [value, setValue] = useState(String(candidate.value))
  const [link, setLink] = useState(candidate.publicSourceUrl ?? '')
  const [busy, setBusy] = useState<null | 'approve' | 'reject'>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const quote = typeof candidate.evidence?.quote === 'string' ? candidate.evidence.quote : null
  const page = candidate.evidence?.page
  const changed = Number(value) !== candidate.value
  const off = locked || busy !== null

  useEffect(() => {
    const map = drafts.current
    map.set(candidate.id, { value, link })
    return () => {
      map.delete(candidate.id)
    }
  }, [drafts, candidate.id, value, link])

  async function act(action: 'approve' | 'reject') {
    const n = Number(value)
    if (action === 'approve' && !Number.isFinite(n)) {
      setMsg({ ok: false, text: 'הערך אינו מספר' })
      return
    }
    if (action === 'approve' && link.trim() && !publicLink(link)) {
      setMsg({ ok: false, text: 'קישור המקור צריך להתחיל ב־https://' })
      return
    }
    setBusy(action)
    setMsg(null)
    const res = await reviewOfficeKpiCandidate({
      candidateId: candidate.id,
      action,
      value: action === 'approve' && changed ? n : undefined,
      sourceUrl: action === 'approve' && candidate.canReplaceSource ? link.trim() : undefined,
    })
    setBusy(null)
    if (!res.ok) {
      setMsg({ ok: false, text: res.error })
      return
    }
    if (res.source === 'failed') {
      setMsg({ ok: false, text: 'הערך פורסם, אבל קישור המקור לא עודכן' })
      return
    }
    setMsg({ ok: true, text: action === 'approve' ? 'פורסם באתר' : 'נדחה' })
    onDone()
  }

  return (
    <div className="adm-cand">
      <div className="adm-cand__h">
        <span className="adm-cand__p adm-num">{periodWords(candidate.recordedAt, frequency)}</span>
        <span className="adm-cand__m">
          {METHOD_HE[candidate.method] ?? candidate.method} · {CANDIDATE_KIND_HE[candidate.kind] ?? candidate.kind}
          {candidate.confidence < 1 ? ` · ביטחון ${Math.round(candidate.confidence * 100)}%` : ''} · נכנס{' '}
          {timeAgo(candidate.createdAt)}
        </span>
      </div>
      <div className="adm-cand__vals">
        <div className="is-new">
          <span>ערך חדש</span>
          <b>{formatNumber(candidate.value)}</b>
        </div>
        <div className="is-prev">
          <span>{candidate.kind === 'revision' ? 'הערך שבאתר' : 'נקודה קודמת'}</span>
          <b>{formatNumber(candidate.previousValue)}</b>
        </div>
      </div>
      {candidate.flags.length > 0 ? (
        <ul className="adm-flags">
          {candidate.flags.map((f) => (
            <li key={f}>{FLAG_HE[f] ?? f}</li>
          ))}
        </ul>
      ) : null}
      {quote ? (
        <blockquote className="adm-quote">
          {quote}
          <footer>
            {page != null ? `עמוד ${String(page)}` : 'ציטוט מהמקור'}
            {candidate.rawValue ? ` · כפי שמופיע: ${candidate.rawValue}` : ''}
          </footer>
        </blockquote>
      ) : null}
      {candidate.sourceUrl?.startsWith('upload://') ? (
        <p className="adm-cand__m">מתוך קובץ שהועלה: {candidate.sourceUrl.slice('upload://'.length)}</p>
      ) : candidate.sourceUrl ? (
        <a className="adm-link" href={candidate.sourceUrl} target="_blank" rel="noreferrer">
          פתיחת המקור לבדיקה
        </a>
      ) : null}
      {candidate.canReplaceSource ? (
        <label className="adm-link-field">
          <span>קישור למקור באתר</span>
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://"
            disabled={off}
          />
          <small>
            {link.trim()
              ? 'באישור, הקישור של המדד יתעדכן אם זו הנקודה האחרונה בסדרה.'
              : 'בלי קישור, המקור שמוצג באתר לא ישתנה.'}
          </small>
        </label>
      ) : null}
      <div className="adm-review">
        <label className="adm-sr" htmlFor={`v${candidate.id}`}>
          ערך לפרסום
        </label>
        <input
          id={`v${candidate.id}`}
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={off}
        />
        <button type="button" className="adm-btn adm-btn--blue" disabled={off} onClick={() => act('approve')}>
          {busy === 'approve' ? 'מפרסם…' : changed ? 'פרסום הערך המתוקן' : 'אישור ופרסום'}
        </button>
        <button type="button" className="adm-btn" disabled={off} onClick={() => act('reject')}>
          {busy === 'reject' ? 'דוחה…' : 'דחייה'}
        </button>
        {msg ? <span className={msg.ok ? 'adm-review__msg is-ok' : 'adm-review__msg is-bad'}>{msg.text}</span> : null}
      </div>
    </div>
  )
}

/** Publishes every pending value of the index, oldest first, after a second click. */
function ApproveAll({
  candidates,
  frequency,
  drafts,
  busy,
  setBusy,
  onDone,
}: {
  candidates: OfficeKpiCandidate[]
  frequency: 'yearly' | 'monthly'
  drafts: RefObject<Drafts>
  busy: boolean
  setBusy: (busy: boolean) => void
  onDone: () => void
}) {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const { list, skipped } = bulkApprovable(candidates)
  const flagged = list.filter((c) => c.flags.length > 0).length

  async function run() {
    const items = list.map((c) => {
      const draft = drafts.current.get(c.id)
      return { c, value: draft ? draft.value.trim() : String(c.value), link: draft?.link.trim() ?? c.publicSourceUrl ?? '' }
    })
    const bad = items.find(
      (i) => !i.value || !Number.isFinite(Number(i.value)) || (i.c.canReplaceSource && i.link && !publicLink(i.link)),
    )
    setError(null)
    setAsking(false)
    if (bad) {
      setError(`הערך או הקישור של ${periodWords(bad.c.recordedAt, frequency)} לא תקינים. שום ערך לא פורסם.`)
      return
    }
    setBusy(true)
    setDone(0)
    let published = 0
    let linkFailed = false
    for (const { c, value, link } of items) {
      const res = await reviewOfficeKpiCandidate({
        candidateId: c.id,
        action: 'approve',
        value: Number(value) !== c.value ? Number(value) : undefined,
        sourceUrl: c.canReplaceSource ? link : undefined,
        announce: published === 0,
      })
      if (!res.ok) {
        setError(`פורסמו ${published} מתוך ${items.length}. נעצר ב־${periodWords(c.recordedAt, frequency)}: ${res.error}`)
        break
      }
      linkFailed ||= res.source === 'failed'
      published += 1
      setDone(published)
    }
    if (published === items.length && linkFailed) setError('הערכים פורסמו, אבל קישור המקור לא עודכן')
    setBusy(false)
    if (published > 0) onDone()
  }

  if (list.length < 2 && !busy && !error) return null
  return (
    <div className="adm-bulk">
      {busy ? (
        <button type="button" className="adm-btn adm-btn--blue" disabled>
          <span role="status">{`מפרסם ${done} מתוך ${list.length}…`}</span>
        </button>
      ) : asking ? (
        <>
          <p>
            {`לפרסם באתר ${list.length} ערכים?`}
            {flagged > 0 ? ` ${flagged === 1 ? 'אחד מהם מסומן' : `${flagged} מהם מסומנים`} כחריג.` : ''}
          </p>
          <button type="button" className="adm-btn adm-btn--blue" onClick={run}>
            כן, לפרסם הכול
          </button>
          <button type="button" className="adm-btn" onClick={() => setAsking(false)}>
            ביטול
          </button>
        </>
      ) : list.length >= 2 ? (
        <button type="button" className="adm-btn adm-btn--blue" onClick={() => setAsking(true)}>
          {`אישור הכול (${list.length})`}
        </button>
      ) : null}
      {skipped > 0 && !busy ? (
        <small>{`${skipped} ערכים לא נכללים, כי יש כמה ערכים לאותה תקופה. צריך לבחור ביניהם ידנית.`}</small>
      ) : null}
      {error ? (
        <p className="is-bad" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Side panel for one index: verdict, pending values to review, chart, and the pipeline facts. */
export function IndexPanel({
  row,
  today,
  onClose,
  onReviewed,
}: {
  row: MatrixRow
  today: Date
  onClose: () => void
  onReviewed: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const drafts = useRef<Drafts>(new Map())
  const [bulkBusy, setBulkBusy] = useState(false)
  const reg = row.index.registry
  const check = row.index.check
  const freq = reg?.frequency ?? 'yearly'

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, row.index.indexId])

  return (
    <>
      <div className="adm-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="adm-panel" role="dialog" aria-modal="true" aria-labelledby="adm-panel-title">
        <div className="adm-panel__in">
          <div className="adm-panel__top">
            <div>
              <small>{row.officeName}</small>
              <h2 id="adm-panel-title">{row.index.name}</h2>
            </div>
            <button ref={closeRef} type="button" className="adm-x" aria-label="סגירה" onClick={onClose}>
              ×
            </button>
          </div>

          <p className="adm-verdict">
            <span className={`adm-dot adm-dot--${row.health}`} aria-hidden="true" />
            <span>{verdict(row, today)}</span>
          </p>

          {row.index.candidates.length > 0 ? (
            <>
              <h3>לאישור</h3>
              <ApproveAll
                candidates={row.index.candidates}
                frequency={freq}
                drafts={drafts}
                busy={bulkBusy}
                setBusy={setBulkBusy}
                onDone={onReviewed}
              />
              {row.index.candidates.map((c) => (
                <CandidateReview
                  key={c.id}
                  candidate={c}
                  frequency={freq}
                  drafts={drafts}
                  locked={bulkBusy}
                  onDone={onReviewed}
                />
              ))}
            </>
          ) : null}

          <h3>הסדרה באתר</h3>
          <Spark row={row} />

          <SourcesSection
            registryKey={reg?.key ?? null}
            dbSource={row.index.source}
            frequency={reg?.frequency ?? null}
            indexName={row.index.name}
          />

          <h3>בצינור</h3>
          <dl className="adm-facts">
            <dt>מקור</dt>
            <dd>
              {reg ? `${ADAPTER_FAMILY_HE[reg.adapterFamily] ?? reg.adapterFamily} (${TIER_HE[reg.tier] ?? reg.tier})` : 'לא רשום'}
            </dd>
            <dt>עדכון</dt>
            <dd>
              {AUTOMATION_HE[automationOf(reg)]}. {AUTOMATION_HINT_HE[automationOf(reg)]}.
            </dd>
            <dt>תדירות</dt>
            <dd>{freq === 'monthly' ? 'חודשית' : 'שנתית'}</dd>
            <dt>נקודה אחרונה</dt>
            <dd className="adm-num">
              {row.latest ? `${periodWords(row.latest.d, freq)} · ${formatNumber(row.latest.v)}` : '—'}
            </dd>
            {check ? (
              <>
                <dt>מחפש עכשיו</dt>
                <dd className="adm-num">
                  {periodWords(check.targetPeriod, freq)} · {CHECK_STATUS_HE[check.status] ?? check.status}
                </dd>
                <dt>חלון פרסום</dt>
                <dd className="adm-num">
                  {check.windowStart || check.windowEnd
                    ? `${formatDate(check.windowStart)} עד ${formatDate(check.windowEnd)}`
                    : '—'}
                </dd>
                <dt>בדיקה אחרונה</dt>
                <dd>
                  {check.lastCheckedAt ? `${timeAgo(check.lastCheckedAt)} (${formatDateTime(check.lastCheckedAt)})` : 'עוד לא נבדק'}
                </dd>
                <dt>ניסיונות</dt>
                <dd className="adm-num">{check.attempts}</dd>
                {check.lastError ? (
                  <>
                    <dt>שגיאה אחרונה</dt>
                    <dd className="is-bad">
                      <code>{check.lastError}</code>
                    </dd>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <dt>בדיקה אחרונה</dt>
                <dd>אין רישום בדיקה</dd>
              </>
            )}
            {reg ? (
              <>
                <dt>מפתח ברישום</dt>
                <dd className="adm-num">{reg.key}</dd>
              </>
            ) : null}
          </dl>

          <div className="adm-review" style={{ marginTop: 20 }}>
            <Link
              className="adm-btn adm-btn--quiet"
              href={`/government/dashboard?office=${row.officeId}&index=${row.index.indexId}`}
              target="_blank"
            >
              הגרף באתר
            </Link>
          </div>
        </div>
      </aside>
    </>
  )
}
