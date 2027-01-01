'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { OFFICE_KPI_REGISTRY } from '../../../content/officeKpiRegistry'
import {
  DOC_STATUS_HE,
  fetchOfficeKpiDocuments,
  uploadOfficeKpiDocument,
  type OfficeKpiDocument,
} from '../../../lib/officeKpiPipeline'
import { hostOf, sourcesFor, type SourceKind } from '../../../lib/officeKpiSources'
import { publicLink } from '../../../lib/officeKpiSourceLink'
import { formatDate, timeAgo } from '../adminFormat'
import { fileInUse } from './fileInUse'

/**
 * True once the nightly pipeline prefers the newest uploaded file over what it
 * finds online. Until then uploads are stored and listed but not read.
 */
const PIPELINE_READS_UPLOADS = true

const KIND_HE: Record<SourceKind, string> = {
  api: 'API',
  document: 'מסמך',
  manual: 'ידני',
  link: 'קישור',
}

function defaultEdition(frequency: string | null, today: Date): string {
  if (frequency === 'monthly') {
    const d = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }
  return String(today.getFullYear() - 1)
}

function Upload({
  docKey,
  frequency,
  onUploaded,
}: {
  docKey: string
  frequency: string | null
  onUploaded: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [edition, setEdition] = useState(() => defaultEdition(frequency, new Date()))
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const monthly = frequency === 'monthly'
  const editionOk = monthly ? /^20\d{2}-(0[1-9]|1[0-2])$/.test(edition) : /^20\d{2}$/.test(edition)

  const linkOk = !link.trim() || publicLink(link) !== null

  async function send() {
    if (!file || !editionOk || !linkOk) return
    setBusy(true)
    setMsg(null)
    const res = await uploadOfficeKpiDocument({ docKey, edition, file, publicUrl: link.trim() })
    setBusy(false)
    if (!res.ok) {
      setMsg({ ok: false, text: res.error })
      return
    }
    setMsg({ ok: true, text: res.replaced ? 'הקובץ כבר היה ברשימה, עודכן' : 'הועלה' })
    setFile(null)
    setLink('')
    if (fileRef.current) fileRef.current.value = ''
    onUploaded()
  }

  return (
    <div className="adm-up">
      <div className="adm-up__row">
        <label className="adm-up__file">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setMsg(null)
            }}
          />
          <span>{file ? file.name : 'בחירת קובץ'}</span>
        </label>
        <label className="adm-up__ed">
          <span>{monthly ? 'חודש' : 'שנה'}</span>
          <input
            value={edition}
            onChange={(e) => setEdition(e.target.value.trim())}
            placeholder={monthly ? '2026-11' : '2025'}
            inputMode="numeric"
            disabled={busy}
            aria-invalid={!editionOk}
          />
        </label>
        <button type="button" className="adm-btn adm-btn--blue" disabled={!file || !editionOk || !linkOk || busy} onClick={send}>
          {busy ? 'מעלה…' : 'העלאה'}
        </button>
      </div>
      <label className="adm-link-field">
        <span>קישור ציבורי למקור</span>
        <input
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://"
          disabled={busy}
          aria-invalid={!linkOk}
        />
        <small>יוצג באתר אחרי שתאשר ערך חדש מהקובץ. הקובץ עצמו לא ציבורי.</small>
      </label>
      <p className="adm-up__note">
        PDF, Excel או CSV.{' '}
        {PIPELINE_READS_UPLOADS
          ? 'בריצה הלילית הבאה הצינור יקרא את הקובץ האחרון שהועלה, לפני שיחפש באתר.'
          : 'הקובץ נשמר ומופיע ברשימה. הצינור עוד לא קורא קבצים שהועלו.'}
      </p>
      {msg ? <p className={msg.ok ? 'adm-review__msg is-ok' : 'adm-review__msg is-bad'}>{msg.text}</p> : null}
    </div>
  )
}

function Files({ docKey, frequency }: { docKey: string; frequency: string | null }) {
  const [docs, setDocs] = useState<OfficeKpiDocument[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  const load = useCallback(async () => {
    const res = await fetchOfficeKpiDocuments(docKey)
    if (res.ok) {
      setDocs(res.documents)
      setError(null)
    } else {
      setError(res.error)
    }
  }, [docKey])

  useEffect(() => {
    setDocs(null)
    setAll(false)
    void load()
  }, [load])

  const inUse = docs ? fileInUse(docs, frequency, PIPELINE_READS_UPLOADS) : null
  const shown = docs ? (all ? docs : docs.slice(0, 5)) : []

  return (
    <>
      <Upload docKey={docKey} frequency={frequency} onUploaded={load} />
      {error ? <p className="adm-review__msg is-bad">{error}</p> : null}
      {docs === null && !error ? <p className="adm-empty">טוען קבצים…</p> : null}
      {docs && docs.length === 0 ? <p className="adm-empty">עוד אין קבצים. הצינור שומר כאן כל מהדורה שהוא מוריד.</p> : null}
      {shown.length > 0 ? (
        <ol className="adm-files">
          {shown.map((d) => {
            const name = d.uploaded ? d.filename : d.url ? hostOf(d.url) : d.sha256.slice(0, 10)
            const href = d.fileUrl ?? d.url
            return (
              <li key={d.id} className={d.id === inUse ? 'is-on' : undefined}>
                <div className="adm-files__h">
                  <b className="adm-num">{d.edition ?? 'מהדורה לא ידועה'}</b>
                  {d.id === inUse ? <span className="adm-tag adm-tag--on">{PIPELINE_READS_UPLOADS ? 'בשימוש' : 'האחרון'}</span> : null}
                  <span className="adm-files__m">
                    {d.uploaded ? 'הועלה' : 'הורד ע״י הצינור'} {timeAgo(d.fetchedAt)} · {DOC_STATUS_HE[d.parseStatus] ?? d.parseStatus}
                  </span>
                </div>
                {href ? (
                  <a className="adm-files__n" href={href} target="_blank" rel="noreferrer" title={formatDate(d.fetchedAt)}>
                    {name}
                  </a>
                ) : (
                  <span className="adm-files__n">{name}</span>
                )}
                {d.publicUrl ? (
                  <a className="adm-files__n" href={d.publicUrl} target="_blank" rel="noreferrer">
                    קישור ציבורי: {hostOf(d.publicUrl)}
                  </a>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : null}
      {docs && docs.length > 5 ? (
        <button type="button" className="adm-more" onClick={() => setAll((v) => !v)}>
          {all ? 'פחות' : `כל ${docs.length} הקבצים`}
        </button>
      ) : null}
    </>
  )
}

/** Every source of one index, the active one marked, plus the document's files and upload. */
export function SourcesSection({
  registryKey,
  dbSource,
  frequency,
  indexName,
}: {
  registryKey: number | null
  dbSource: string | null
  frequency: string | null
  indexName: string
}) {
  const { items, document, source } = sourcesFor(registryKey, dbSource)
  const siblings = document
    ? document.indexes
        .filter((k) => k !== registryKey)
        .map((k) => OFFICE_KPI_REGISTRY.find((r) => r.key === k)?.name)
        .filter((n): n is string => Boolean(n) && n !== indexName)
    : []

  return (
    <>
      <h3>מקורות</h3>
      {items.length === 0 ? (
        <p className="adm-empty">אין מקור רשום למדד הזה.</p>
      ) : (
        <ul className="adm-src">
          {items.map((it, i) => (
            <li key={`${it.kind}-${it.url ?? i}`} className={it.active ? 'is-on' : undefined}>
              <span className={`adm-tag${it.active ? ' adm-tag--on' : ''}`}>{it.active ? 'פעיל' : KIND_HE[it.kind]}</span>
              <div>
                {it.url ? (
                  <a href={it.url} target="_blank" rel="noreferrer" className="adm-src__t">
                    {it.title}
                  </a>
                ) : (
                  <span className="adm-src__t">{it.title}</span>
                )}
                {it.active ? <span className="adm-src__k"> · {KIND_HE[it.kind]}</span> : null}
                {it.detail ? <p>{it.detail}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {document ? (
        <>
          <h3>
            קבצים <span className="adm-h3__s">{document.title}</span>
          </h3>
          {siblings.length > 0 ? <p className="adm-up__note">אותו מסמך מזין גם את: {siblings.join(', ')}.</p> : null}
          <Files docKey={document.docKey} frequency={frequency} />
        </>
      ) : source && source.family !== 'document' ? (
        <p className="adm-up__note">העלאת קבצים זמינה למדדים שהצינור קורא ממסמך. המדד הזה נקרא ממקור אחר.</p>
      ) : null}
    </>
  )
}
