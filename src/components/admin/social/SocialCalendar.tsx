'use client'

import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import {
  PLATFORM_LABELS,
  STATUS_LABELS,
  type PostAction,
  type PostEdit,
  type SocialPost,
  type SocialPostStatus,
} from '@/lib/socialPosts'
import type { SocialPlatform } from '@/lib/socialRedFlags'
import {
  dayKeyOf,
  israelTime,
  monthGrid,
  moveToDay,
  shiftAnchor,
  visibleRange,
  weekDays,
  type DayKey,
} from './calendarMath'
import { PostEditor } from './PostEditor'
import { SocialGate } from './SocialGate'
import { cardForPlatform, useShareChartImage } from '@/components/share/useShareChartImage'
import type { CommitteeCardModel } from '@/components/share/committeeCardModel'
import type { ShareCardModel } from '@/components/share/shareCardModel'
import {
  createPost,
  deleteAllDrafts,
  updateHeadline,
  deletePost,
  draftFromIndex,
  draftFromSession,
  fetchPosts,
  runDrafter,
  updatePost,
  uploadPostImage,
  type DrafterRun,
} from './socialApi'
import './social.css'

type View = 'month' | 'week'
type Selection = { kind: 'post'; id: number } | { kind: 'new'; when: string } | null

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const DRAGGABLE: SocialPostStatus[] = ['draft', 'scheduled', 'failed']
const LEGEND: SocialPostStatus[] = ['draft', 'scheduled', 'published', 'failed', 'rejected']

const monthTitle = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayTitle = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' })

function keyToUtcDate(key: DayKey) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function PostChip({
  post,
  onOpen,
  onDragStart,
}: {
  post: SocialPost
  onOpen: () => void
  onDragStart: (e: DragEvent) => void
}) {
  const draggable = DRAGGABLE.includes(post.status)
  const flagged = post.red_flags && !post.red_flags.ok
  return (
    <button
      type="button"
      className={`sc-chip sc-chip--${post.status}`}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onClick={onOpen}
      title={`${STATUS_LABELS[post.status]} · ${PLATFORM_LABELS[post.platform]}`}
    >
      <span className="sc-chip__meta">
        {post.scheduled_at ? <span className="sc-chip__t ad-num">{israelTime(post.scheduled_at)}</span> : null}
        <span className="sc-chip__p">{PLATFORM_LABELS[post.platform]}</span>
        {flagged ? <span className="sc-chip__flag" aria-label="יש דגלים אדומים">!</span> : null}
      </span>
      <span className="sc-chip__title">{post.title}</span>
    </button>
  )
}

function Calendar() {
  const today = dayKeyOf(new Date())
  const [view, setView] = useState<View>('month')
  const [anchor, setAnchor] = useState<DayKey>(today)
  const [posts, setPosts] = useState<SocialPost[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selection, setSelection] = useState<Selection>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [dropDay, setDropDay] = useState<DayKey | 'tray' | null>(null)

  const weeks = useMemo(() => (view === 'month' ? monthGrid(anchor) : [weekDays(anchor)]), [view, anchor])
  const days = useMemo(() => weeks.flat(), [weeks])
  const range = useMemo(() => visibleRange(days), [days])

  const load = useCallback(async () => {
    setLoading(true)
    const result = await fetchPosts(range.from, range.to)
    setLoading(false)
    if (!result.ok) {
      setLoadError(result.error)
      return
    }
    setLoadError(null)
    setPosts(result.data)
  }, [range.from, range.to])

  useEffect(() => {
    void load()
  }, [load])

  const byDay = useMemo(() => {
    const map = new Map<DayKey, SocialPost[]>()
    for (const post of posts) {
      if (!post.scheduled_at) continue
      const key = dayKeyOf(new Date(post.scheduled_at))
      map.set(key, [...(map.get(key) ?? []), post])
    }
    for (const list of map.values()) list.sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''))
    return map
  }, [posts])
  const tray = posts.filter((p) => !p.scheduled_at)

  const [drafting, setDrafting] = useState(false)
  const [drafterRun, setDrafterRun] = useState<DrafterRun | null>(null)
  const [imageNote, setImageNote] = useState<string | null>(null)
  const [deleteNote, setDeleteNote] = useState<string | null>(null)
  const [imageBusy, setImageBusy] = useState<number | null>(null)
  const { render, card } = useShareChartImage()

  /** Draws the card stored with the post, saves it as the post's image; null when it worked. */
  async function makeImage(post: SocialPost): Promise<string | null> {
    const stored = post.visual?.card as ShareCardModel | CommitteeCardModel | undefined
    if (!stored) return 'אין לפוסט נתוני כרטיס'
    setImageBusy(post.id)
    try {
      const png = await render(cardForPlatform(stored, post.platform))
      const result = await uploadPostImage(post.id, png)
      if (!result.ok) return result.error
      // Only the image changes, so an open editor keeps what is being typed.
      setPosts((list) =>
        list.map((p) =>
          p.id === post.id ? { ...p, image_paths: result.data.image_paths, image_urls: result.data.image_urls } : p,
        ),
      )
      return null
    } catch (error) {
      console.error('[social] card image failed', error)
      return 'לא ניתן ליצור את התמונה'
    } finally {
      setImageBusy(null)
    }
  }

  /** "דחייה": deletes the post and its image for good, after a confirm. */
  async function remove(post: SocialPost) {
    const again = post.created_by === 'auto' ? ' הטיוטה גם לא תיווצר שוב אוטומטית.' : ''
    if (!window.confirm(`למחוק את "${post.title}"? הפוסט והתמונה שלו יימחקו ולא ניתן יהיה לשחזר אותם.${again}`)) return
    setBusy(true)
    setActionError(null)
    const result = await deletePost(post.id)
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    setPosts((list) => list.filter((p) => p.id !== post.id))
    setSelection(null)
  }

  /** A committee draft's new image headline: checked again on the server, then the image redrawn. */
  async function saveHeadline(post: SocialPost, headline: string) {
    setBusy(true)
    setActionError(null)
    const result = await updateHeadline(post.id, headline)
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    const next = result.data
    setPosts((list) => list.map((p) => (p.id === next.id ? next : p)))
    const error = await makeImage(next)
    if (error) setActionError(`הכותרת נשמרה, אבל התמונה לא נוצרה מחדש: ${error}`)
  }

  /** Every draft not approved, in all months: deleted with its images, after a confirmation. */
  async function removeAllDrafts() {
    const shown = posts.filter((p) => p.status === 'draft').length
    const note = shown > 0 ? ` (${shown} בחודש המוצג)` : ''
    if (
      !window.confirm(
        `למחוק את כל הטיוטות שלא אושרו, בכל החודשים${note}? הטיוטות והתמונות שלהן יימחקו ולא ניתן יהיה לשחזר אותן. פוסטים מתוזמנים ופוסטים שפורסמו לא יימחקו.`,
      )
    )
      return
    setBusy(true)
    setActionError(null)
    setDeleteNote(null)
    const result = await deleteAllDrafts()
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    const gone = new Set(result.data.deleted)
    setPosts((list) => list.filter((p) => !gone.has(p.id)))
    setSelection((current) => (current?.kind === 'post' && gone.has(current.id) ? null : current))
    setDeleteNote(gone.size > 0 ? `נמחקו ${gone.size} טיוטות.` : 'לא היו טיוטות למחיקה.')
  }

  /** New post from an index or a committee session: the draft opens in the editor while its image is saved. */
  async function createDraft(request: () => ReturnType<typeof draftFromIndex>) {
    setBusy(true)
    setActionError(null)
    const result = await request()
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    const post = result.data
    setPosts((list) => [post, ...list.filter((p) => p.id !== post.id)])
    setSelection({ kind: 'post', id: post.id })
    const error = await makeImage(post)
    if (error) setActionError(`הטיוטה נוצרה, אבל התמונה לא נשמרה: ${error}`)
  }

  async function draftFromUpdates() {
    setDrafting(true)
    setActionError(null)
    setImageNote(null)
    const result = await runDrafter()
    if (!result.ok) {
      setDrafting(false)
      setDrafterRun(null)
      setActionError(result.error)
      return
    }
    setDrafterRun(result.data)
    const fresh = result.data.posts ?? []
    if (fresh.length > 0) {
      setPosts((list) => [...fresh, ...list.filter((p) => !fresh.some((f) => f.id === p.id))])
      // Each new draft gets its card image now, one at a time.
      let failed = 0
      let lastError = ''
      for (const post of fresh) {
        setImageNote(`יוצר תמונות: ${fresh.indexOf(post) + 1} מתוך ${fresh.length}`)
        const error = await makeImage(post)
        if (error) {
          failed++
          lastError = error
        }
      }
      setImageNote(failed ? `${failed} תמונות לא נשמרו: ${lastError}` : null)
    }
    setDrafting(false)
  }

  const replace = (saved: SocialPost) =>
    setPosts((list) => (list.some((p) => p.id === saved.id) ? list.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...list]))

  async function run(id: number, action: PostAction, edit: PostEdit, closeOnDone: boolean) {
    setBusy(true)
    setActionError(null)
    const result = await updatePost(id, action, edit)
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return false
    }
    const before = posts.find((p) => p.id === id)
    replace(result.data)
    if (closeOnDone) setSelection(null)
    // Each platform has its own image size, so a saved image is drawn again for the new one.
    const saved = result.data
    if (before && before.platform !== saved.platform && saved.status !== 'published' && saved.visual?.card && saved.image_paths.length) {
      const error = await makeImage(saved)
      if (error) setActionError(`הפוסט נשמר, אבל התמונה לא נוצרה מחדש: ${error}`)
    }
    return true
  }

  async function create(input: { title: string; body: string; platform: SocialPlatform; scheduled_at: string | null }) {
    setBusy(true)
    setActionError(null)
    const result = await createPost(input)
    setBusy(false)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    replace(result.data)
    setSelection({ kind: 'post', id: result.data.id })
  }

  function startDrag(e: DragEvent, post: SocialPost) {
    e.dataTransfer.setData('text/plain', String(post.id))
    e.dataTransfer.effectAllowed = 'move'
  }

  async function drop(e: DragEvent, target: DayKey | 'tray') {
    e.preventDefault()
    setDropDay(null)
    const post = posts.find((p) => p.id === Number(e.dataTransfer.getData('text/plain')))
    if (!post) return
    if (target === 'tray') {
      if (!post.scheduled_at) return
      await run(post.id, post.status === 'scheduled' ? 'unschedule' : 'save', { scheduled_at: null }, false)
    } else {
      const at = moveToDay(post.scheduled_at, target)
      if (!at || at === post.scheduled_at) return
      await run(post.id, 'save', { scheduled_at: at }, false)
    }
  }

  const dropProps = (target: DayKey | 'tray') => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      if (dropDay !== target) setDropDay(target)
    },
    onDragLeave: () => setDropDay((d) => (d === target ? null : d)),
    onDrop: (e: DragEvent) => void drop(e, target),
  })

  const selectedPost = selection?.kind === 'post' ? posts.find((p) => p.id === selection.id) ?? null : null
  const heading =
    view === 'month'
      ? monthTitle.format(keyToUtcDate(anchor))
      : `${dayTitle.format(keyToUtcDate(days[0]))} – ${dayTitle.format(keyToUtcDate(days[6]))}`

  return (
    <div className="sc">
      <div className="ad-title">
        <div>
          <h1>רשתות חברתיות</h1>
        </div>
        <div className="ad-title__side">
          <button type="button" className="ad-btn" disabled={busy} onClick={() => void removeAllDrafts()}>
            מחיקת כל הטיוטות
          </button>
          <button type="button" className="ad-btn" disabled={drafting} onClick={() => void draftFromUpdates()}>
            {drafting ? 'בודק עדכונים…' : 'טיוטות מעדכוני האתר'}
          </button>
          <button
            type="button"
            className="ad-btn ad-btn--blue"
            onClick={() => {
              setActionError(null)
              setSelection({ kind: 'new', when: '' })
            }}
          >
            פוסט חדש
          </button>
        </div>
      </div>

      {deleteNote ? (
        <div className="sc-run" role="status">
          {deleteNote}
        </div>
      ) : null}
      {drafterRun ? (
        <div className="sc-run" role="status">
          {drafterRun.created > 0
            ? `נוספו ${drafterRun.created} טיוטות חדשות ללוח, ביום שבו נוצרו: ${drafterRun.titles.join(' · ')}`
            : drafterRun.updates === 0
              ? 'אין עדכוני מדדים חדשים בשבוע האחרון.'
              : 'אין טיוטות חדשות.'}
          {drafterRun.existing > 0 ? ` ${drafterRun.existing} כבר היו בלוח.` : ''}
          {drafterRun.dismissed > 0 ? ` ${drafterRun.dismissed} נמחקו בעבר ולא נוצרו שוב.` : ''}
          {imageNote ? <span className="sc-run__images"> {imageNote}</span> : null}
          {drafterRun.skipped.length > 0 ? (
            <details>
              <summary>{drafterRun.skipped.length} מדדים מהעדכונים בלי טיוטה חדשה</summary>
              <ul>
                {drafterRun.skipped.map((s) => (
                  <li key={s.name}>
                    {s.name}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
      {loadError ? (
        <p className="ad-alert sc-gap" role="alert">
          {loadError}
        </p>
      ) : null}
      {actionError && !selection ? (
        <p className="ad-alert sc-gap" role="alert">
          {actionError}
        </p>
      ) : null}

      <div className="sc-bar">
        <div className="ad-seg" role="group" aria-label="תצוגה">
          {(['month', 'week'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === 'month' ? 'חודש' : 'שבוע'}
            </button>
          ))}
        </div>
        <div className="sc-month">
          <button
            type="button"
            className="sc-arrow sc-arrow--prev"
            onClick={() => setAnchor(shiftAnchor(anchor, view, -1))}
            aria-label={view === 'month' ? 'החודש הקודם' : 'השבוע הקודם'}
          >
            <i aria-hidden="true" />
          </button>
          <h2 className="sc-heading">{heading}</h2>
          <button
            type="button"
            className="sc-arrow sc-arrow--next"
            onClick={() => setAnchor(shiftAnchor(anchor, view, 1))}
            aria-label={view === 'month' ? 'החודש הבא' : 'השבוע הבא'}
          >
            <i aria-hidden="true" />
          </button>
        </div>
        <ul className="ad-legend sc-legend">
          {LEGEND.map((s) => (
            <li key={s}>
              <span className={`sc-swatch sc-chip--${s}`} aria-hidden="true" />
              {STATUS_LABELS[s]}
            </li>
          ))}
        </ul>
      </div>

      <div className="sc-layout">
        <div className={`sc-cal sc-cal--${view}`} aria-busy={loading}>
          <div className="sc-week sc-week--head">
            {WEEKDAYS.map((d) => (
              <div key={d} className="sc-wd">
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week[0]} className="sc-week">
              {week.map((day) => {
                const list = byDay.get(day) ?? []
                const outside = view === 'month' && day.slice(0, 7) !== anchor.slice(0, 7)
                const classes = ['sc-day']
                if (outside) classes.push('is-outside')
                if (day === today) classes.push('is-today')
                if (day < today) classes.push('is-past')
                if (dropDay === day) classes.push('is-drop')
                return (
                  <div key={day} className={classes.join(' ')} {...dropProps(day)}>
                    <button
                      type="button"
                      className="sc-day__n ad-num"
                      title="פוסט חדש ביום הזה"
                      onClick={() => {
                        setActionError(null)
                        setSelection({ kind: 'new', when: `${day}T09:00` })
                      }}
                    >
                      {view === 'week' ? dayTitle.format(keyToUtcDate(day)) : Number(day.slice(8))}
                    </button>
                    <div className="sc-day__posts">
                      {list.map((post) => (
                        <PostChip
                          key={post.id}
                          post={post}
                          onDragStart={(e) => startDrag(e, post)}
                          onOpen={() => {
                            setActionError(null)
                            setSelection({ kind: 'post', id: post.id })
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        <aside className={`sc-tray${dropDay === 'tray' ? ' is-drop' : ''}`} {...dropProps('tray')} aria-label="טיוטות ללא מועד">
          <h3>
            טיוטות ללא מועד <span className="ad-num">{tray.length}</span>
          </h3>
          <p className="sc-tray__hint">גררו טיוטה ליום בלוח כדי לקבוע לה מועד. היא תפורסם רק אחרי אישור ותזמון.</p>
          {tray.length === 0 && !loading ? <p className="ad-empty">אין טיוטות ממתינות</p> : null}
          <div className="sc-tray__list">
            {tray.map((post) => (
              <PostChip
                key={post.id}
                post={post}
                onDragStart={(e) => startDrag(e, post)}
                onOpen={() => {
                  setActionError(null)
                  setSelection({ kind: 'post', id: post.id })
                }}
              />
            ))}
          </div>
        </aside>
      </div>

      {selection ? (
        <PostEditor
          key={selection.kind === 'post' ? `p${selection.id}:${selectedPost?.updated_at}` : `new:${selection.when}`}
          post={selectedPost}
          initialWhen={selection.kind === 'new' ? selection.when : undefined}
          busy={busy}
          error={actionError}
          onClose={() => {
            setSelection(null)
            setActionError(null)
          }}
          onAction={(action, edit) => {
            if (!selectedPost) return
            if (action === 'reject') void remove(selectedPost)
            else void run(selectedPost.id, action, edit, action !== 'save')
          }}
          onCreate={(input) => void create(input)}
          onCreateFromIndex={(indexId, type, officeId) => void createDraft(() => draftFromIndex(indexId, type, officeId))}
          onCreateFromSession={(sessionId) => void createDraft(() => draftFromSession(sessionId))}
          imageBusy={selectedPost != null && imageBusy === selectedPost.id}
          onMakeImage={
            selectedPost
              ? () =>
                  void makeImage(selectedPost).then((error) => {
                    if (error) setActionError(error)
                  })
              : undefined
          }
          onHeadline={selectedPost ? (headline) => void saveHeadline(selectedPost, headline) : undefined}
        />
      ) : null}
      {card}
    </div>
  )
}

/** /admin/social: posts calendar, drafts tray and post editor (Layer 3). */
export function SocialCalendar() {
  return (
    <SocialGate>
      <Calendar />
    </SocialGate>
  )
}
