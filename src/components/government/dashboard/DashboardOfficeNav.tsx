'use client'

import { flushSync } from 'react-dom'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { getInitials } from '../../../lib/personDisplay'
import { fullOfficeName, shortOfficeName, type DashboardOffice } from './dashboardModel'
import './office-nav.css'

type Props = {
  offices: DashboardOffice[]
  /** `office.office.id` currently shown. */
  selectedId: number
  onSelect: (officeId: number) => void
}

/** Keeps the selected tab clear of the edge fade when scrolling it into view. */
const EDGE = 28

function countLabel(n: number): string {
  return n === 1 ? 'מדד אחד' : `${n} מדדים`
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function OfficeAvatar({ entry, size }: { entry: DashboardOffice; size: 'lg' | 'sm' }) {
  const [broken, setBroken] = useState(false)
  const { minister, logoUrl, ministerHistory, name } = entry.office
  const color = ministerHistory.at(-1)?.factionColor ?? 'var(--rule)'
  const photo = minister?.imageUrl ?? null
  const src = broken ? null : (photo ?? logoUrl)
  const isLogo = !photo && !!logoUrl

  let className = `gd-onav__av gd-onav__av--${size}`
  if (isLogo && src) className += ' gd-onav__av--logo'

  return (
    <span className={className} style={{ ['--pc' as string]: color } as CSSProperties} aria-hidden="true">
      {src ? (
        <img src={src} alt="" decoding="async" onError={() => setBroken(true)} />
      ) : (
        <span>{getInitials(minister?.fullName ?? shortOfficeName(name))}</span>
      )}
    </span>
  )
}

/** Tab text: the chosen office gets its full name, minister and index count; the rest only a short name. */
function TabText({ entry, on }: { entry: DashboardOffice; on: boolean }) {
  const minister = entry.office.minister
  return (
    <span className="gd-onav__txt">
      <span className="gd-onav__name">
        {on ? fullOfficeName(entry.office.name) : shortOfficeName(entry.office.name)}
      </span>
      {on ? (
        <span className="gd-onav__min">
          {minister ? <>{minister.fullName} · </> : null}
          <span className="gd-onav__sub">{countLabel(entry.indexes.length)}</span>
        </span>
      ) : null}
    </span>
  )
}

function GridIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="3" y="3" width="5.5" height="5.5" rx="1" />
      <rect x="11.5" y="3" width="5.5" height="5.5" rx="1" />
      <rect x="3" y="11.5" width="5.5" height="5.5" rx="1" />
      <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1" />
    </svg>
  )
}

/** Most offices shown in the bar; the rest sit behind "משרדים נוספים". */
const MAX_BAR = 4

/** Bar after picking `id` from the list: it joins at the end and, once the bar is full, the rightmost drops off. */
function shiftIn(bar: number[], id: number): number[] {
  if (bar.includes(id)) return bar
  return [...bar, id].slice(-MAX_BAR)
}

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => void) => unknown }

export function DashboardOfficeNav({ offices, selectedId, onSelect }: Props) {
  // The bar holds up to MAX_BAR offices, starting with the featured ones; the rest sit in the list.
  // Picking from the list brings that office into the bar (see `shiftIn`).
  const [bar, setBar] = useState<number[]>(() =>
    shiftIn(
      offices
        .filter((o) => o.featured)
        .map((o) => o.office.id)
        .slice(0, MAX_BAR),
      selectedId,
    ),
  )
  const [sliding, setSliding] = useState(false)
  const byId = new Map(offices.map((o) => [o.office.id, o]))
  const featured = bar.map((id) => byId.get(id)).filter((o): o is DashboardOffice => o != null)
  const others = offices.filter((o) => !bar.includes(o.office.id))

  // A selection made elsewhere (URL, back/forward) also joins the bar, without animation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs the bar to an outside selection
    setBar((prev) => shiftIn(prev, selectedId))
  }, [selectedId])

  const [open, setOpen] = useState(false)
  const [fade, setFade] = useState({ start: false, end: false })
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const firstScroll = useRef(true)
  const popId = useId()

  const updateFade = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    // In RTL, scrollLeft runs from 0 down to -max; abs() also covers the older positive model.
    const pos = Math.abs(el.scrollLeft)
    const start = max > 1 && pos > 1
    const end = max > 1 && pos < max - 1
    setFade((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateFade()
    el.addEventListener('scroll', updateFade, { passive: true })
    const observer = new ResizeObserver(updateFade)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', updateFade)
      observer.disconnect()
    }
  }, [updateFade, offices.length])

  // Bring the selected tab into view inside the row only. scrollIntoView would also
  // scroll the page vertically when the row is partly off screen.
  useEffect(() => {
    const el = scrollerRef.current
    const tab = el?.querySelector<HTMLElement>('[data-on="true"]')
    if (!el || !tab || el.scrollWidth <= el.clientWidth + 1) return
    const box = el.getBoundingClientRect()
    const t = tab.getBoundingClientRect()
    let delta = 0
    if (t.right > box.right - EDGE) delta = t.right - box.right + EDGE
    else if (t.left < box.left + EDGE) delta = t.left - box.left - EDGE
    if (delta !== 0) {
      const smooth = !firstScroll.current && !prefersReducedMotion()
      el.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' })
    }
    firstScroll.current = false
  }, [selectedId])

  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) moreRef.current?.focus({ preventScroll: true })
  }, [])

  // Outside click, focus leaving the switcher, and Escape all close the list.
  useEffect(() => {
    if (!open) return
    const outside = (target: EventTarget | null) =>
      target instanceof Node && !rootRef.current?.contains(target)
    const onPointer = (e: PointerEvent) => {
      if (outside(e.target)) close(false)
    }
    const onFocus = (e: FocusEvent) => {
      if (outside(e.target)) close(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') close(true)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  // On open: focus the current office (or the first) and centre it in the list.
  useEffect(() => {
    if (!open) return
    const list = listRef.current
    if (!list) return
    const target =
      list.querySelector<HTMLElement>('[aria-current="true"]') ?? list.querySelector<HTMLElement>('button')
    if (!target) return
    target.focus({ preventScroll: true })
    list.scrollTop = Math.max(0, target.offsetTop - list.clientHeight / 2 + target.offsetHeight / 2)
  }, [open])

  // The phone bottom sheet locks the page behind it.
  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 640px)').matches) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  const pick = (id: number) => {
    const doc = document as ViewTransitionDoc
    const apply = () => {
      setOpen(false)
      setBar((prev) => shiftIn(prev, id))
      if (id !== selectedId) onSelect(id)
    }
    if (!doc.startViewTransition || prefersReducedMotion()) {
      apply()
      moreRef.current?.focus({ preventScroll: true })
      return
    }
    // The browser animates every tab from its old slot to its new one (see office-nav.css).
    // Width transitions are switched off meanwhile, so the snapshots show the final layout.
    flushSync(() => setSliding(true))
    const transition = doc.startViewTransition(() => flushSync(apply)) as {
      finished: Promise<void>
    }
    transition.finished.finally(() => {
      setSliding(false)
      moreRef.current?.focus({ preventScroll: true })
    })
  }

  const onMoreKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
    }
  }

  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
    if (items.length === 0) return
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    let next = -1
    if (e.key === 'ArrowDown') next = (i + 1) % items.length
    else if (e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    if (next < 0) return
    e.preventDefault()
    items[next]!.focus()
  }

  let rootClass = 'gd-onav'
  if (fade.start) rootClass += ' is-fade-start'
  if (fade.end) rootClass += ' is-fade-end'
  if (open) rootClass += ' is-open'
  if (sliding) rootClass += ' is-sliding'

  return (
    <div ref={rootRef} className={rootClass} role="group" aria-label="בחירת משרד">
      <div ref={scrollerRef} className="gd-onav__scroller">
        {featured.map((entry) => {
          const on = entry.office.id === selectedId
          return (
            <button
              key={entry.office.id}
              type="button"
              className="gd-onav__tab"
              style={{ viewTransitionName: `gd-tab-${entry.office.id}` } as CSSProperties}
              aria-pressed={on}
              data-on={on ? 'true' : undefined}
              title={entry.office.name}
              onClick={() => {
                if (!on) onSelect(entry.office.id)
              }}
            >
              <OfficeAvatar entry={entry} size="lg" />
              <TabText entry={entry} on={on} />
            </button>
          )
        })}

        {others.length > 0 ? (
          <button
            ref={moreRef}
            type="button"
            className="gd-onav__tab gd-onav__more"
            aria-haspopup="true"
            aria-expanded={open}
            aria-controls={open ? popId : undefined}
            style={{ viewTransitionName: 'gd-tab-more' } as CSSProperties}
            onClick={() => setOpen((v) => !v)}
            onKeyDown={onMoreKey}
          >
            <span className="gd-onav__icon" aria-hidden="true">
              <GridIcon />
            </span>
            <span className="gd-onav__txt">
              <span className="gd-onav__name">משרדים נוספים</span>
            </span>
            <i className="gd-onav__chev" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <>
          <div className="gd-onav__backdrop" aria-hidden="true" onClick={() => close(true)} />
          <div id={popId} className="gd-onav__pop" role="group" aria-labelledby={`${popId}-h`}>
            <div className="gd-onav__head">
              <strong id={`${popId}-h`}>משרדים נוספים</strong>
              <span>{others.length} משרדים</span>
              <button
                type="button"
                className="gd-onav__close"
                aria-label="סגירה"
                onClick={() => close(true)}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            </div>
            <ul ref={listRef} className="gd-onav__list" onKeyDown={onListKey}>
              {others.map((entry) => {
                const on = entry.office.id === selectedId
                return (
                  <li key={entry.office.id}>
                    <button
                      type="button"
                      className={on ? 'is-on' : undefined}
                      aria-current={on ? 'true' : undefined}
                      onClick={() => pick(entry.office.id)}
                    >
                      <OfficeAvatar entry={entry} size="sm" />
                      <span className="gd-onav__itxt">
                        <span>{entry.office.name}</span>
                        {entry.office.minister ? <small>{entry.office.minister.fullName}</small> : null}
                      </span>
                      {on ? (
                        <svg className="gd-onav__check" viewBox="0 0 20 20" aria-hidden="true">
                          <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                        </svg>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  )
}
