'use client'

import { useEffect, useState } from 'react'
import { fetchDraftableIndexes, fetchDraftableOffices, type DraftableIndex, type DraftableOffice } from './socialApi'

/**
 * Pick an office, then one of its indexes, to make a draft of the chosen post type. Only the office
 * list loads first; an office's indexes (with their data) load once it is picked.
 */
export function IndexPicker({
  busy,
  typeLabel,
  onPick,
}: {
  busy: boolean
  /** The chosen post type, for the note under the picker. */
  typeLabel: string
  onPick: (indexId: number, officeId: number) => void
}) {
  const [offices, setOffices] = useState<DraftableOffice[] | null>(null)
  const [officeId, setOfficeId] = useState<number | null>(null)
  /** The picked office's indexes; null while they load. */
  const [indexes, setIndexes] = useState<DraftableIndex[] | null>(null)
  const [indexId, setIndexId] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchDraftableOffices().then((result) => {
      if (cancelled) return
      if (result.ok) setOffices(result.data)
      else setLoadError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function pickOffice(id: number | null) {
    setOfficeId(id)
    setIndexes(null)
    setIndexId(null)
    setLoadError(null)
    if (id == null) return
    void fetchDraftableIndexes(id).then((result) => {
      // A later pick wins: drop answers for an office no longer picked.
      setOfficeId((current) => {
        if (current !== id) return current
        if (result.ok) {
          setIndexes(result.data)
          setIndexId(result.data[0]?.id ?? null)
        } else {
          setLoadError(result.error)
        }
        return current
      })
    })
  }

  const index = indexes?.find((i) => i.id === indexId) ?? null

  if (!offices) {
    return loadError ? (
      <p className="adm-alert sc-gap" role="alert">
        {loadError}
      </p>
    ) : (
      <p className="sc-note">טוען משרדים…</p>
    )
  }

  return (
    <div className="sc-form">
      <label>
        <span>משרד</span>
        <select value={officeId ?? ''} onChange={(e) => pickOffice(e.target.value ? Number(e.target.value) : null)}>
          <option value="">בחירת משרד</option>
          {offices.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      {officeId != null ? (
        <label>
          <span>מדד</span>
          {indexes ? (
            <select value={indexId ?? ''} onChange={(e) => setIndexId(Number(e.target.value))}>
              {indexes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} · {i.period}
                </option>
              ))}
            </select>
          ) : loadError ? null : (
            <span className="sc-note">טוען מדדים…</span>
          )}
        </label>
      ) : null}
      {loadError ? (
        <p className="adm-alert" role="alert">
          {loadError}
        </p>
      ) : null}
      {indexes && indexes.length === 0 ? <p className="sc-note">אין למשרד הזה מדדים עם נתונים.</p> : null}
      {index ? (
        <p className="sc-note">
          {index.title}, נתון אחרון באתר: {index.period}. הטיוטה תיבנה מנתוני האתר עם הטקסט והתמונה של
          &quot;{typeLabel}&quot;, ותופיע בלוח ביום הזה.
        </p>
      ) : null}
      <div className="sc-actions">
        <button
          type="button"
          className="adm-btn adm-btn--blue"
          disabled={busy || indexId == null || officeId == null}
          onClick={() => indexId != null && officeId != null && onPick(indexId, officeId)}
        >
          {busy ? 'יוצר טיוטה…' : 'יצירת טיוטה'}
        </button>
      </div>
    </div>
  )
}
