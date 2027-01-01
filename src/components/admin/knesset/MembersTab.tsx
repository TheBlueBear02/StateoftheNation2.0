'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { KnessetFactionOption } from '../../../hooks/useKnessetFactions'
import type {
  MembershipEdit,
  useKnessetMembershipEdits,
} from '../../../hooks/useKnessetMembershipEdits'
import { MEMBER_EDIT_MIGRATION } from '../../../lib/knessetMemberEdit'
import { updateKnessetMember, uploadKnessetMemberImage } from '../../../lib/updateKnessetMember'
import { confirmDiscard, EditPanel, IDLE, type SaveState } from './EditPanel'

type MembersState = ReturnType<typeof useKnessetMembershipEdits>
type Filter = 'all' | 'no-faction' | 'missing'

type Draft = {
  fullName: string
  gender: string
  birthDate: string
  email: string
  imageUrl: string
  twitterHandle: string
  wikipediaUrl: string
  factionId: string
}

const MANUAL_LABELS: Record<string, string> = {
  full_name: 'שם',
  gender: 'מגדר',
  birth_date: 'תאריך לידה',
  email: 'אימייל',
  image_url: 'תמונה',
  wikipedia_url: 'ויקיפדיה',
  twitter_handle: 'טוויטר',
}

function toDraft(member: MembershipEdit): Draft {
  return {
    fullName: member.fullName,
    gender: member.gender ?? '',
    birthDate: member.birthDate ?? '',
    email: member.email ?? '',
    imageUrl: member.imageUrl ?? '',
    twitterHandle: member.twitterHandle ?? '',
    wikipediaUrl: member.wikipediaUrl ?? '',
    factionId: member.factionId == null ? '' : String(member.factionId),
  }
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (Object.keys(a) as (keyof Draft)[]).every((key) => a[key] === b[key])
}

/** Details the public pages show that this MK has no value for. */
function missingDetails(member: MembershipEdit): string[] {
  const missing: string[] = []
  if (!member.imageUrl) missing.push('תמונה')
  if (!member.gender) missing.push('מגדר')
  if (!member.wikipediaUrl) missing.push('ויקיפדיה')
  return missing
}

function factionLabel(faction: KnessetFactionOption): string {
  return faction.shortName || faction.name || `סיעה ${faction.id}`
}

export function MembersTab({
  state,
  factions,
}: {
  state: MembersState
  factions: KnessetFactionOption[]
}) {
  const { members, loading, error, schemaReady, refetch } = state
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<number | null>(null)

  const noFactionCount = members.filter((m) => m.factionId == null).length
  const missingCount = members.filter((m) => missingDetails(m).length > 0).length

  const visible = useMemo(() => {
    const needle = query.trim()
    return members.filter((member) => {
      if (filter === 'no-faction' && member.factionId != null) return false
      if (filter === 'missing' && missingDetails(member).length === 0) return false
      if (needle && !member.fullName.includes(needle)) return false
      return true
    })
  }, [members, filter, query])

  const open = members.find((m) => m.membershipId === openId) ?? null
  const close = useCallback(() => setOpenId(null), [])

  return (
    <section className="adm-sec adm-kn" aria-label="חברי כנסת">
      <div className="adm-filters">
        <input
          className="adm-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="חיפוש לפי שם"
          aria-label="חיפוש לפי שם"
        />
        <div className="adm-seg" role="group" aria-label="סינון">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            הכול<small>{members.length}</small>
          </button>
          <button
            type="button"
            aria-pressed={filter === 'no-faction'}
            onClick={() => setFilter('no-faction')}
          >
            ללא סיעה<small>{noFactionCount}</small>
          </button>
          <button
            type="button"
            aria-pressed={filter === 'missing'}
            onClick={() => setFilter('missing')}
          >
            חסרים פרטים<small>{missingCount}</small>
          </button>
        </div>
        <span className="adm-kn__count adm-num">
          {loading ? '' : `${visible.length} מתוך ${members.length}`}
        </span>
      </div>

      {!schemaReady ? (
        <p className="adm-alert" role="status">
          {MEMBER_EDIT_MIGRATION}
        </p>
      ) : null}
      {error ? (
        <p className="adm-alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="adm-matrix">
        <table className="adm-ch adm-kn__table">
          <thead>
            <tr>
              <th>שם</th>
              <th>סיעה</th>
              <th>כהונה</th>
              <th>חסר</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={4}>
                      <span className="adm-skel" style={{ height: 18, width: `${40 + i * 7}%` }} />
                    </td>
                  </tr>
                ))
              : visible.map((member) => {
                  const missing = missingDetails(member)
                  return (
                    <tr
                      key={member.membershipId}
                      className={member.membershipId === openId ? 'is-on' : undefined}
                      onClick={() => setOpenId(member.membershipId)}
                    >
                      <td>
                        <button
                          type="button"
                          className="adm-kn__who"
                          onClick={(event) => {
                            event.stopPropagation()
                            setOpenId(member.membershipId)
                          }}
                        >
                          <Avatar src={member.imageUrl} name={member.fullName} />
                          <b>{member.fullName}</b>
                        </button>
                      </td>
                      <td>
                        {member.factionId == null ? (
                          <span className="adm-kn__bad">ללא סיעה</span>
                        ) : (
                          <>
                            {member.factionName}
                            {member.factionProvisional ? (
                              <span className="adm-tag adm-kn__tag">זמני</span>
                            ) : null}
                            {member.factionManual ? (
                              <span className="adm-tag adm-kn__tag">ידני</span>
                            ) : null}
                          </>
                        )}
                      </td>
                      <td className="adm-ch__at">
                        {member.endDate ? `הסתיימה ${formatDate(member.endDate)}` : 'מכהן/ת'}
                      </td>
                      <td>
                        {missing.length ? (
                          <small className="adm-kn__miss">{missing.join(' · ')}</small>
                        ) : (
                          <small>—</small>
                        )}
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {!loading && visible.length === 0 ? (
          <p className="adm-empty">לא נמצאו חברי כנסת תואמים.</p>
        ) : null}
      </div>

      {open ? (
        <MemberPanel
          key={open.membershipId}
          member={open}
          factions={factions}
          onClose={close}
          onSaved={refetch}
        />
      ) : null}
    </section>
  )
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('he-IL', { dateStyle: 'medium' }).format(new Date(value))
}

function Avatar({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken) {
    return (
      <span className="adm-kn__avatar adm-kn__avatar--empty" aria-hidden="true">
        {name.slice(0, 1)}
      </span>
    )
  }
  return (
    <img className="adm-kn__avatar" src={src} alt="" loading="lazy" onError={() => setBroken(true)} />
  )
}

function MemberPanel({
  member,
  factions,
  onClose,
  onSaved,
}: {
  member: MembershipEdit
  factions: KnessetFactionOption[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const baseline = useMemo(() => toDraft(member), [member])
  const [draft, setDraft] = useState<Draft>(baseline)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [save, setSave] = useState<SaveState>(IDLE)

  // After a save the refetched row becomes the new baseline.
  useEffect(() => {
    setDraft(baseline)
  }, [baseline])

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null)
      return
    }
    const url = URL.createObjectURL(photoFile)
    setPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photoFile])

  const choices = useMemo(() => {
    const list = factions.map((f) => ({ id: f.id, label: factionLabel(f) }))
    if (member.factionId != null && !list.some((f) => f.id === member.factionId)) {
      list.unshift({ id: member.factionId, label: member.factionName || `סיעה ${member.factionId}` })
    }
    return list
  }, [factions, member.factionId, member.factionName])

  const dirty = !sameDraft(draft, baseline) || photoFile != null
  const photoSrc = photoPreview || draft.imageUrl.trim() || null

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (save.status !== 'idle' && save.status !== 'saving') setSave(IDLE)
  }

  const requestClose = useCallback(() => {
    if (confirmDiscard(dirty)) onClose()
  }, [dirty, onClose])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (save.status === 'saving' || !dirty) return
    setSave({ status: 'saving', message: null })

    let imageUrl = draft.imageUrl.trim() || null
    if (photoFile) {
      const uploaded = await uploadKnessetMemberImage(member.personId, photoFile)
      if (!uploaded.ok) {
        setSave({ status: 'error', message: uploaded.error })
        return
      }
      imageUrl = uploaded.imageUrl ?? imageUrl
    }

    const result = await updateKnessetMember({
      membershipId: member.membershipId,
      personId: member.personId,
      knessetId: member.knessetId,
      fullName: draft.fullName.trim(),
      gender: draft.gender || null,
      birthDate: draft.birthDate || null,
      email: draft.email.trim() || null,
      imageUrl,
      twitterHandle: draft.twitterHandle.trim() || null,
      wikipediaUrl: draft.wikipediaUrl.trim() || null,
      factionId: draft.factionId ? Number(draft.factionId) : null,
    })
    if (!result.ok) {
      setSave({ status: 'error', message: result.error })
      return
    }
    setPhotoFile(null)
    setSave({ status: 'success', message: 'נשמר' })
    await onSaved()
  }

  return (
    <EditPanel eyebrow="חבר/ת כנסת" title={member.fullName} onClose={requestClose}>
      <div className="adm-kn__photo">
        {photoSrc ? (
          <img src={photoSrc} alt="" />
        ) : (
          <span aria-hidden="true">{member.fullName.slice(0, 1)}</span>
        )}
        <dl className="adm-facts">
          <dt>מזהה אדם</dt>
          <dd className="adm-num">{member.personId}</dd>
          <dt>חברות</dt>
          <dd className="adm-num">
            {member.startDate ? formatDate(member.startDate) : '?'} –{' '}
            {member.endDate ? formatDate(member.endDate) : 'היום'}
          </dd>
          <dt>ערוך ידנית</dt>
          <dd>
            {member.manualFields.length
              ? member.manualFields.map((f) => MANUAL_LABELS[f] ?? f).join(' · ')
              : '—'}
          </dd>
        </dl>
      </div>

      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <h3>פרטים אישיים</h3>
        <label>
          <span>שם מלא</span>
          <input value={draft.fullName} onChange={(e) => set('fullName', e.target.value)} required />
        </label>
        <div className="adm-form__row">
          <label>
            <span>מגדר</span>
            <select value={draft.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="">לא צוין</option>
              <option value="זכר">זכר</option>
              <option value="נקבה">נקבה</option>
            </select>
          </label>
          <label>
            <span>תאריך לידה</span>
            <input
              type="date"
              value={draft.birthDate}
              onChange={(e) => set('birthDate', e.target.value)}
            />
          </label>
        </div>

        <h3>קישורים</h3>
        <label>
          <span>אימייל</span>
          <input
            type="email"
            dir="ltr"
            value={draft.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </label>
        <label>
          <span>טוויטר / X</span>
          <input
            dir="ltr"
            value={draft.twitterHandle}
            placeholder="@handle"
            onChange={(e) => set('twitterHandle', e.target.value)}
          />
        </label>
        <label>
          <span>ויקיפדיה</span>
          <input
            type="url"
            dir="ltr"
            value={draft.wikipediaUrl}
            onChange={(e) => set('wikipediaUrl', e.target.value)}
          />
        </label>

        <h3>תמונה</h3>
        <label>
          <span>קישור לתמונה</span>
          <input
            type="url"
            dir="ltr"
            value={draft.imageUrl}
            onChange={(e) => set('imageUrl', e.target.value)}
          />
        </label>
        <label className="adm-up__file">
          <span>{photoFile ? photoFile.name : 'העלאת קובץ (JPG, PNG, WebP, עד 4MB)'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              setPhotoFile(e.target.files?.[0] ?? null)
              if (save.status !== 'saving') setSave(IDLE)
            }}
          />
        </label>

        <h3>סיעה בכנסת זו</h3>
        <label>
          <span>סיעה</span>
          <select value={draft.factionId} onChange={(e) => set('factionId', e.target.value)}>
            <option value="">ללא סיעה</option>
            {choices.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <p className="adm-up__note">
          סיעה שנבחרת כאן נשמרת עד שהכנסת מפרסמת FactionID רשמי, ואז הערך הרשמי מחליף אותה.
        </p>

        <div className="adm-form__actions">
          <button
            type="submit"
            className="adm-btn adm-btn--blue"
            disabled={save.status === 'saving' || !dirty}
          >
            {save.status === 'saving' ? 'שומר…' : 'שמירה'}
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--quiet"
            disabled={!dirty || save.status === 'saving'}
            onClick={() => {
              setDraft(baseline)
              setPhotoFile(null)
              setSave(IDLE)
            }}
          >
            ביטול שינויים
          </button>
          {save.message ? (
            <span
              className={`adm-review__msg ${save.status === 'error' ? 'is-bad' : 'is-ok'}`}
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
