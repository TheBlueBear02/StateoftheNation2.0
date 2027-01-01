'use client'

import { useEffect, useState } from 'react'
import { fetchCommitteeSessions, fetchDraftableCommittees, type DraftableCommittee, type DraftableSession } from './socialApi'

/**
 * Pick a committee of the current Knesset, then one of its sessions with a ready protocol, to make
 * a committee summary draft. Only the committee list loads first; its sessions load once picked.
 */
export function SessionPicker({ busy, onPick }: { busy: boolean; onPick: (sessionId: number) => void }) {
  const [committees, setCommittees] = useState<DraftableCommittee[] | null>(null)
  const [committeeId, setCommitteeId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<DraftableSession[] | null>(null)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchDraftableCommittees().then((result) => {
      if (cancelled) return
      if (result.ok) setCommittees(result.data)
      else setLoadError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function pickCommittee(id: number | null) {
    setCommitteeId(id)
    setSessions(null)
    setSessionId(null)
    setLoadError(null)
    if (id == null) return
    void fetchCommitteeSessions(id).then((result) => {
      // A later pick wins: drop answers for a committee no longer picked.
      setCommitteeId((current) => {
        if (current !== id) return current
        if (result.ok) {
          setSessions(result.data)
          setSessionId(result.data[0]?.id ?? null)
        } else {
          setLoadError(result.error)
        }
        return current
      })
    })
  }

  const session = sessions?.find((s) => s.id === sessionId) ?? null

  if (!committees) {
    return loadError ? (
      <p className="adm-alert sc-gap" role="alert">
        {loadError}
      </p>
    ) : (
      <p className="sc-note">טוען ועדות…</p>
    )
  }

  return (
    <div className="sc-form">
      <label>
        <span>ועדה</span>
        <select value={committeeId ?? ''} onChange={(e) => pickCommittee(e.target.value ? Number(e.target.value) : null)}>
          <option value="">בחירת ועדה</option>
          {committees.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.sessions})
            </option>
          ))}
        </select>
      </label>
      {committeeId != null ? (
        <label>
          <span>ישיבה</span>
          {sessions ? (
            <select value={sessionId ?? ''} onChange={(e) => setSessionId(Number(e.target.value))}>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.date} · {s.title}
                </option>
              ))}
            </select>
          ) : loadError ? null : (
            <span className="sc-note">טוען ישיבות…</span>
          )}
        </label>
      ) : null}
      {loadError ? (
        <p className="adm-alert" role="alert">
          {loadError}
        </p>
      ) : null}
      {sessions && sessions.length === 0 ? <p className="sc-note">לוועדה הזו אין ישיבות עם פרוטוקול מוכן.</p> : null}
      {session ? (
        <p className="sc-note">
          {session.title}, {session.date}. הטיוטה תיבנה מהפרוטוקול: נוכחות, סדר היום, הצבעות ומוזמנים, עם תמונת שולחן
          הוועדה, ותופיע בלוח ביום הזה.
        </p>
      ) : null}
      <div className="sc-actions">
        <button
          type="button"
          className="adm-btn adm-btn--blue"
          disabled={busy || sessionId == null}
          onClick={() => sessionId != null && onPick(sessionId)}
        >
          {busy ? 'יוצר טיוטה…' : 'יצירת טיוטה'}
        </button>
      </div>
    </div>
  )
}
