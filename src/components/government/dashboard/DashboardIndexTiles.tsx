'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { formatSigned } from '../../charts/chartMath'
import { changeAt, formatValue, pointPeriod, sparkPath } from '../../home/homeIndexes'
import { changeTone } from './dashboardStats'
import type { DashboardIndex, IndexGroup } from './dashboardModel'
import './index-tiles.css'

const GROUPS: { id: IndexGroup; label: string }[] = [
  { id: 'kpi', label: 'מדדי ביצוע' },
  { id: 'policy', label: 'מדדי מדיניות' },
]

/** Keeps the selected tile clear of the edge fade when it is scrolled into view. */
const EDGE_PAD = 36

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Scrolls `tile` into view inside `list` only. Element.scrollIntoView would also scroll the
 * page, which jumps the chart away on mobile. scrollLeft/scrollTop are physical offsets in
 * every current browser, RTL included, so plain rect deltas work.
 */
function revealInList(list: HTMLElement, tile: HTMLElement, smooth: boolean) {
  const box = list.getBoundingClientRect()
  const t = tile.getBoundingClientRect()
  let left = 0
  let top = 0
  if (list.scrollWidth > list.clientWidth + 1) {
    if (t.left < box.left + EDGE_PAD) left = t.left - box.left - EDGE_PAD
    else if (t.right > box.right - EDGE_PAD) left = t.right - box.right + EDGE_PAD
  }
  if (list.scrollHeight > list.clientHeight + 1) {
    if (t.top < box.top + EDGE_PAD) top = t.top - box.top - EDGE_PAD
    else if (t.bottom > box.bottom - EDGE_PAD) top = t.bottom - box.bottom + EDGE_PAD
  }
  if (left === 0 && top === 0) return
  list.scrollBy({ left, top, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' })
}

/** Marks which edges of the list have more content behind them, for the CSS edge fades. */
function useEdgeState(ref: RefObject<HTMLElement | null>, contentKey: unknown) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const update = () => {
      frame = 0
      const maxX = el.scrollWidth - el.clientWidth
      const maxY = el.scrollHeight - el.clientHeight
      // RTL scrollLeft runs from 0 (start, right edge) to negative values.
      const x = Math.abs(el.scrollLeft)
      el.dataset.more = [
        maxX > 1 && x > 1 ? 'start' : '',
        maxX > 1 && x < maxX - 1 ? 'end' : '',
        maxY > 1 && el.scrollTop > 1 ? 'top' : '',
        maxY > 1 && el.scrollTop < maxY - 1 ? 'bottom' : '',
      ]
        .filter(Boolean)
        .join(' ')
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    el.addEventListener('scroll', schedule, { passive: true })
    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', schedule)
      ro.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref, contentKey])
}

/** Space kept free above (once stuck) and below the rail; matches `top` in index-tiles.css. */
const RAIL_GAP = 16

/**
 * Caps the rail at the part of the window it can actually use: from its current top edge
 * (lower down while the page is at the top, RAIL_GAP once it sticks) to the bottom of the
 * window. A fixed `100vh` cap left its last tiles below the fold until the page scrolled.
 */
function useFitToWindow(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const update = () => {
      frame = 0
      const top = Math.max(RAIL_GAP, el.getBoundingClientRect().top)
      el.style.setProperty('--gd-idx-max', `${Math.max(240, window.innerHeight - top - RAIL_GAP)}px`)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref])
}

/** Index picker for one office: a sticky list beside the chart on desktop, a swipe row on mobile. */
export function DashboardIndexTiles({
  items,
  selectedId,
  onSelect,
}: {
  items: DashboardIndex[]
  selectedId: number
  onSelect: (indexId: number) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useFitToWindow(rootRef)
  const shownItems = useRef<DashboardIndex[] | null>(null)
  useEdgeState(listRef, items)

  // A new office starts the list from the top; the selection is then revealed instantly
  // (first paint, selection from the URL) or smoothly (a tile picked in the same office).
  useIsoLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const freshList = shownItems.current !== items
    if (freshList && shownItems.current) list.scrollTo({ left: 0, top: 0, behavior: 'auto' })
    shownItems.current = items
    const tile = list.querySelector<HTMLElement>(`[data-index-id="${selectedId}"]`)
    if (tile) revealInList(list, tile, !freshList)
  }, [items, selectedId])

  // Arrow keys move focus between tiles; Enter / Space selects (native button behaviour).
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    const tiles = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('.gd-idx__tile') ?? [],
    )
    const at = tiles.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return
    // RTL: the next tile sits to the left.
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tiles.length - 1
          : event.key === 'ArrowDown' || event.key === 'ArrowLeft'
            ? Math.min(at + 1, tiles.length - 1)
            : Math.max(at - 1, 0)
    event.preventDefault()
    const tile = tiles[next]
    if (!tile) return
    tile.focus({ preventScroll: true })
    if (listRef.current) revealInList(listRef.current, tile, true)
  }, [])

  const groups = GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.id) })).filter(
    (g) => g.items.length > 0,
  )

  return (
    <div ref={rootRef} className="gd-idx">
      <div ref={listRef} className="gd-idx__scroll" onKeyDown={onKeyDown}>
        {groups.map((group) => (
          <div
            key={group.id}
            className="gd-idx__group"
            role="group"
            aria-labelledby={`gd-idx-h-${group.id}`}
          >
            <h3 id={`gd-idx-h-${group.id}`} className="gd-idx__head">
              <span>{group.label}</span>
              <small aria-hidden="true">{group.items.length}</small>
            </h3>
            <ul className="gd-idx__list">
              {group.items.map((item) => (
                <li key={item.index.id}>
                  <IndexTile
                    item={item}
                    selected={item.index.id === selectedId}
                    onSelect={onSelect}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function IndexTile({
  item,
  selected,
  onSelect,
}: {
  item: DashboardIndex
  selected: boolean
  onSelect: (indexId: number) => void
}) {
  const { index, series } = item
  const last = series.values.length - 1
  const value = formatValue(series, series.values[last])
  const unit = series.display.unit
  const period = last >= 0 ? pointPeriod(series, last) : ''
  const change = last >= 0 ? changeAt(series, last) : null
  const tone = changeTone(change, index.higherIsBetter)
  const spark = sparkPath(series)

  const label = [
    index.name,
    `${value}${unit ? ` ${unit}` : ''}`,
    period,
    change != null ? `שינוי ${formatSigned(change, 1)}%` : '',
    index.alert ? 'מדד אזהרה' : '',
  ]
    .filter(Boolean)
    .join(', ')

  const classes = ['gd-idx__tile']
  if (selected) classes.push('is-on')
  if (index.alert) classes.push('is-alert')

  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-pressed={selected}
      aria-label={label}
      data-index-id={index.id}
      onClick={() => onSelect(index.id)}
    >
      <span className="gd-idx__icon" aria-hidden="true">
        {index.icon ? <img src={index.icon} alt="" width={18} height={18} loading="lazy" /> : null}
      </span>
      <span className="gd-idx__name">{index.name}</span>
      <span className="gd-idx__value">
        <bdi>{value}</bdi>
        {unit ? <small>{unit}</small> : null}
      </span>
      <span className="gd-idx__meta">
        {change != null ? (
          <span className={`gd-idx__chg gd-idx__chg--${tone}`}>
            {change > 0 ? '↑' : change < 0 ? '↓' : ''}
            <bdi dir="ltr">{formatSigned(change, 1)}%</bdi>
          </span>
        ) : null}
        {period ? <span className="gd-idx__period">{period}</span> : null}
      </span>
      {spark ? (
        <svg className="gd-idx__spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
          <path d={spark} vectorEffect="non-scaling-stroke" />
        </svg>
      ) : (
        <span className="gd-idx__spark" aria-hidden="true" />
      )}
    </button>
  )
}
