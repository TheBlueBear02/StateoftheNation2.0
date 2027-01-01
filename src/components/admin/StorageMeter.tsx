'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchStorageUsage, type StorageUsage } from '../../lib/officeKpiPipeline'
import { formatBytes, formatNumber, timeAgo } from './adminFormat'

const BUCKET_HE: Record<string, string> = {
  'kpi-sources': 'קבצי מקור של מדדי המשרדים',
}

/** Supabase Storage usage across all buckets, against the plan's quota. */
export function StorageMeter() {
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    const res = await fetchStorageUsage()
    setBusy(false)
    if (res.ok) {
      setUsage(res)
      setError(null)
    } else {
      setError(res.error)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const share = usage ? usage.totalBytes / usage.limitBytes : 0
  const level = share >= 0.95 ? 'is-bad' : share >= 0.8 ? 'is-warn' : ''

  return (
    <section className="adm-sec" aria-labelledby="adm-st-h">
      <div className="adm-sec__h">
        <h2 id="adm-st-h">אחסון Supabase</h2>
        {usage ? <span>נבדק {timeAgo(usage.checkedAt)}</span> : null}
        <button type="button" className="adm-more adm-st__re" onClick={load} disabled={busy}>
          {busy ? 'בודק…' : 'בדיקה מחדש'}
        </button>
      </div>

      {error ? (
        <p className="adm-alert" role="alert">
          טעינת נתוני האחסון נכשלה: {error}
        </p>
      ) : null}
      {!usage && !error ? <p className="adm-empty">סופר קבצים…</p> : null}

      {usage ? (
        <div className={`adm-st ${level}`}>
          <div className="adm-st__top">
            <b className="adm-num"><bdi dir="ltr">{formatBytes(usage.totalBytes)}</bdi></b>
            <span>
              מתוך <bdi dir="ltr">{formatBytes(usage.limitBytes)}</bdi>
              {usage.limitFromEnv ? '' : ' (המכסה של התוכנית החינמית)'} · {Math.round(share * 1000) / 10}%
            </span>
          </div>
          <div
            className="adm-st__bar"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={usage.limitBytes}
            aria-valuenow={usage.totalBytes}
            aria-label="שימוש באחסון"
          >
            {usage.buckets
              .filter((b) => b.bytes > 0)
              .map((b, i) => (
                <span
                  key={b.name}
                  style={{ width: `${Math.max(0.4, (b.bytes / usage.limitBytes) * 100)}%`, opacity: 1 - Math.min(i, 4) * 0.18 }}
                  title={`${b.name}: ${formatBytes(b.bytes)}`}
                />
              ))}
          </div>
          {level ? (
            <p className="adm-st__warn">
              {level === 'is-bad'
                ? 'האחסון כמעט מלא. העלאות חדשות ייכשלו כשהמכסה תיגמר.'
                : 'האחסון מעל 80%. כדאי לנקות קבצים ישנים או להגדיל את המכסה.'}
            </p>
          ) : null}
          {usage.buckets.length === 0 ? (
            <p className="adm-empty">אין עדיין buckets באחסון.</p>
          ) : (
            <table className="adm-st__t">
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col">קבצים</th>
                  <th scope="col">נפח</th>
                  <th scope="col">הקובץ הגדול</th>
                </tr>
              </thead>
              <tbody>
                {usage.buckets.map((b) => (
                  <tr key={b.name}>
                    <td>
                      <code>{b.name}</code>
                      {BUCKET_HE[b.name] ? <small>{BUCKET_HE[b.name]}</small> : null}
                    </td>
                    <td className="adm-num">{formatNumber(b.files)}</td>
                    <td className="adm-num"><bdi dir="ltr">{formatBytes(b.bytes)}</bdi></td>
                    <td className="adm-st__big">
                      {b.largest ? (
                        <>
                          <span className="adm-num"><bdi dir="ltr">{formatBytes(b.largest.bytes)}</bdi></span> <code>{b.largest.path}</code>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {usage.truncated ? <p className="adm-up__note">יש יותר מדי קבצים לספירה מלאה, לכן הסכום הוא לפחות הנפח המוצג.</p> : null}
        </div>
      ) : null}
    </section>
  )
}
