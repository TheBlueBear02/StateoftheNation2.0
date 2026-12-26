'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type {
  KnessetFactionOption,
  UseKnessetFactionsResult,
} from '../../../hooks/useKnessetFactions'
import { updateKnessetFaction } from '../../../lib/updateKnessetFaction'
import { confirmDiscard, EditPanel, IDLE, type SaveState } from './EditPanel'

type Draft = {
  shortName: string
  color: string
  logoUrl: string
  isCoalition: boolean
}

const HEX = /^#[0-9a-fA-F]{6}$/
const FALLBACK_COLOR = '#4890fd'

function toDraft(faction: KnessetFactionOption): Draft {
  return {
    shortName: faction.shortName ?? '',
    color: faction.color ?? '',
    logoUrl: faction.logoUrl ?? '',
    isCoalition: faction.isCoalition === true,
  }
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.shortName === b.shortName &&
    a.color === b.color &&
    a.logoUrl === b.logoUrl &&
    a.isCoalition === b.isCoalition
  )
}

/** Fields the site needs for an active-term faction that are still empty. */
function missingFields(faction: KnessetFactionOption, isActiveTerm: boolean): string[] {
  if (!isActiveTerm || !faction.isCurrent) return []
  const missing: string[] = []
  if (!faction.color) missing.push('צבע')
  if (faction.isCoalition == null) missing.push('קואליציה')
  if (!faction.shortName) missing.push('שם קצר')
  return missing
}

function formatDate(value: string | null): string {
  if (!value) return 'היום'
  return new Intl.DateTimeFormat('he-IL', { dateStyle: 'medium' }).format(new Date(value))
}

export function FactionsTab({
  state,
  isActiveTerm,
}: {
  state: UseKnessetFactionsResult
  isActiveTerm: boolean
}) {
  const { factions, loading, error, refetch } = state
  const [openId, setOpenId] = useState<number | null>(null)
  const open = factions.find((f) => f.id === openId) ?? null
  const close = useCallback(() => setOpenId(null), [])

  const coalitionCount = factions.filter((f) => f.isCoalition === true && f.isCurrent).length
  const missingCount = factions.filter((f) => missingFields(f, isActiveTerm).length > 0).length

  return (
    <section className="ad-sec ad-kn" aria-label="סיעות">
      <div className="ad-kn__summary">
        <span>
          <b className="ad-num">{coalitionCount}</b> סיעות בקואליציה
        </span>
        {isActiveTerm ? (
          <span className={missingCount ? 'ad-kn__bad' : undefined}>
            <b className="ad-num">{missingCount}</b> סיעות עם שדות חסרים
          </span>
        ) : null}
        <span className="ad-kn__note">
          שם רשמי ותאריכים מגיעים מהכנסת ולא ניתנים לעריכה כאן.
        </span>
      </div>

      {error ? (
        <p className="ad-alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="ad-matrix">
        <table className="ad-ch ad-kn__table">
          <thead>
            <tr>
              <th>סיעה</th>
              <th>תקופה</th>
              <th>קואליציה</th>
              <th>חסר</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={4}>
                      <span className="ad-skel" style={{ height: 18, width: `${45 + i * 8}%` }} />
                    </td>
                  </tr>
                ))
              : factions.map((faction) => {
                  const missing = missingFields(faction, isActiveTerm)
                  return (
                    <tr
                      key={faction.id}
                      className={faction.id === openId ? 'is-on' : undefined}
                      onClick={() => setOpenId(faction.id)}
                    >
                      <td>
                        <button
                          type="button"
                          className="ad-kn__who"
                          onClick={(event) => {
                            event.stopPropagation()
                            setOpenId(faction.id)
                          }}
                        >
                          <span
                            className="ad-kn__swatch"
                            style={{ background: faction.color || 'transparent' }}
                            aria-hidden="true"
                          />
                          <span>
                            <b>{faction.shortName || faction.name || `סיעה ${faction.id}`}</b>
                            {faction.name && faction.name !== faction.shortName ? (
                              <small>{faction.name}</small>
                            ) : null}
                          </span>
                        </button>
                      </td>
                      <td className="ad-ch__at">
                        {formatDate(faction.startDate)} – {formatDate(faction.endDate)}
                      </td>
                      <td>
                        {faction.isCoalition === true ? (
                          <span className="ad-tag ad-tag--on">קואליציה</span>
                        ) : faction.isCoalition === false ? (
                          <span className="ad-tag">אופוזיציה</span>
                        ) : (
                          <small>לא סומן</small>
                        )}
                      </td>
                      <td>
                        {missing.length ? (
                          <small className="ad-kn__miss">{missing.join(' · ')}</small>
                        ) : (
                          <small>—</small>
                        )}
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {!loading && factions.length === 0 ? (
          <p className="ad-empty">אין סיעות לכנסת הזו.</p>
        ) : null}
      </div>

      {open ? (
        <FactionPanel key={open.id} faction={open} onClose={close} onSaved={refetch} />
      ) : null}
    </section>
  )
}

function FactionPanel({
  faction,
  onClose,
  onSaved,
}: {
  faction: KnessetFactionOption
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const baseline = useMemo(() => toDraft(faction), [faction])
  const [draft, setDraft] = useState<Draft>(baseline)
  const [save, setSave] = useState<SaveState>(IDLE)
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null)

  useEffect(() => {
    setDraft(baseline)
  }, [baseline])

  const dirty = !sameDraft(draft, baseline)
  const colorInvalid = draft.color.trim() !== '' && !HEX.test(draft.color.trim())

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (save.status !== 'idle' && save.status !== 'saving') setSave(IDLE)
  }

  const requestClose = useCallback(() => {
    if (confirmDiscard(dirty)) onClose()
  }, [dirty, onClose])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (save.status === 'saving' || !dirty || colorInvalid) return
    setSave({ status: 'saving', message: null })
    const result = await updateKnessetFaction({
      factionId: faction.id,
      shortName: draft.shortName.trim() || null,
      color: draft.color.trim() || null,
      isCoalition: draft.isCoalition,
      logoUrl: draft.logoUrl.trim() || null,
    })
    if (!result.ok) {
      setSave({ status: 'error', message: result.error })
      return
    }
    setSave({ status: 'success', message: 'נשמר' })
    await onSaved()
  }

  const logo = draft.logoUrl.trim()
  const logoBroken = brokenLogo === logo

  return (
    <EditPanel
      eyebrow="סיעה"
      title={faction.shortName || faction.name || `סיעה ${faction.id}`}
      onClose={requestClose}
    >
      <dl className="ad-facts ad-kn__facts">
        <dt>שם רשמי</dt>
        <dd>{faction.name ?? '—'}</dd>
        <dt>תקופה</dt>
        <dd className="ad-num">
          {formatDate(faction.startDate)} – {formatDate(faction.endDate)}
        </dd>
        <dt>מזהה בכנסת</dt>
        <dd className="ad-num">{faction.knessetFactionId ?? '—'}</dd>
      </dl>

      <form className="ad-form" onSubmit={(event) => void submit(event)}>
        <h3>תצוגה באתר</h3>
        <label>
          <span>שם קצר</span>
          <input value={draft.shortName} onChange={(e) => set('shortName', e.target.value)} />
        </label>
        <label>
          <span>צבע</span>
          <span className="ad-form__color">
            <input
              type="color"
              value={HEX.test(draft.color.trim()) ? draft.color.trim() : FALLBACK_COLOR}
              onChange={(e) => set('color', e.target.value)}
              aria-label="בחירת צבע"
            />
            <input
              dir="ltr"
              value={draft.color}
              placeholder={FALLBACK_COLOR}
              aria-invalid={colorInvalid}
              onChange={(e) => set('color', e.target.value)}
            />
          </span>
          {colorInvalid ? <small className="ad-kn__bad">צבע בפורמט ‎#rrggbb</small> : null}
        </label>
        <div className="ad-form__switch">
          <button
            type="button"
            role="switch"
            className="ad-switch"
            aria-checked={draft.isCoalition}
            aria-labelledby="ad-kn-coal"
            onClick={() => set('isCoalition', !draft.isCoalition)}
          />
          <span id="ad-kn-coal">חלק מהקואליציה</span>
          {faction.isCoalition == null ? <small>(עדיין לא סומן)</small> : null}
        </div>
        <label>
          <span>קישור ללוגו</span>
          <input
            type="url"
            dir="ltr"
            value={draft.logoUrl}
            onChange={(e) => set('logoUrl', e.target.value)}
          />
        </label>
        {logo && !logoBroken ? (
          <img className="ad-kn__logo" src={logo} alt="" onError={() => setBrokenLogo(logo)} />
        ) : logo ? (
          <p className="ad-up__note ad-kn__bad">לא ניתן לטעון את הלוגו מהקישור.</p>
        ) : null}

        <div className="ad-form__actions">
          <button
            type="submit"
            className="ad-btn ad-btn--blue"
            disabled={save.status === 'saving' || !dirty || colorInvalid}
          >
            {save.status === 'saving' ? 'שומר…' : 'שמירה'}
          </button>
          <button
            type="button"
            className="ad-btn ad-btn--quiet"
            disabled={!dirty || save.status === 'saving'}
            onClick={() => {
              setDraft(baseline)
              setSave(IDLE)
            }}
          >
            ביטול שינויים
          </button>
          {save.message ? (
            <span
              className={`ad-review__msg ${save.status === 'error' ? 'is-bad' : 'is-ok'}`}
              role={save.status === 'error' ? 'alert' : 'status'}
            >
              {save.message}
            </span>
          ) : null}
        </div>
      </form>
    </EditPanel>
  )
}
