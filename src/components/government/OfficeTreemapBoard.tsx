'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import type { GovernmentAppointment, GovernmentOfficeGroup } from '../../lib/governmentStructure'
import {
  formatOfficeBudget,
  layoutOfficeBudgetTreemap,
  resolveOfficeBudget,
  type OfficeBudgetLabel,
  type OfficeBudgetSnapshot,
} from '../../lib/governmentOfficeBudget'
import { getInitials, resolveFactionColor, tintColor } from '../../lib/hemicycle'
import { useReveal } from '../home/useReveal'

/** Blue stock-board palette. Rank 0 is the largest office, so the scale runs dark → light. */
const BUDGET_PALETTE = [
  '#102850',
  '#163464',
  '#1d4078',
  '#254f8c',
  '#2f5fa0',
  '#3b6fb4',
  '#4a7fc4',
  '#5b8fd4',
] as const

const MAP_GAP = 2
/** Soft floor so name + budget fit; map height scales with office count. */
const MIN_BLOCK_W = 158
const MIN_BLOCK_H = 84
/** Below this width the board is one column, shown a few offices at a time. */
const STACK_WIDTH = 560
const STACK_PAGE_SIZE = 6

function peopleForOffice(group: GovernmentOfficeGroup): GovernmentAppointment[] {
  return [...group.ministers, ...group.deputies]
}

function shadeForRank(rank: number, total: number): string {
  if (total <= 1) return BUDGET_PALETTE[3]!
  const t = rank / (total - 1)
  const i = Math.round(t * (BUDGET_PALETTE.length - 1))
  return BUDGET_PALETTE[i]!
}

function MinisterRow({ person }: { person: GovernmentAppointment }) {
  const color = resolveFactionColor(person.factionId, person.factionColor, person.factionName)
  const party = person.factionName?.trim() || 'ללא שיוך'
  return (
    <li className="hm-gov-of__person">
      {person.imageUrl ? (
        <img
          className="hm-gov-of__img"
          src={person.imageUrl}
          alt=""
          loading="lazy"
          style={{ borderColor: color }}
        />
      ) : (
        <span
          className="hm-gov-of__img hm-gov-of__img--init"
          style={{ borderColor: color, backgroundColor: tintColor(color, 0.18) }}
          aria-hidden="true"
        >
          {getInitials(person.fullName)}
        </span>
      )}
      <span className="hm-gov-of__meta">
        <strong>{person.fullName}</strong>
        <span className="hm-gov-of__role">{person.roleTitle}</span>
        <span className="hm-gov-of__party">
          <i style={{ background: color }} aria-hidden="true" />
          {party}
        </span>
      </span>
    </li>
  )
}

type OfficeItem = {
  id: string
  group: GovernmentOfficeGroup
  budget: OfficeBudgetSnapshot | null
  label: OfficeBudgetLabel | null
  weight: number
  people: GovernmentAppointment[]
  shade: string
}

export type OfficeTreemapBoardProps = {
  officeGroups: GovernmentOfficeGroup[]
  governmentNumber: number | null
  /** The year every budget on the map belongs to; null when the term has none. */
  budgetYear: number | null
  /** Budgets of `budgetYear` only. */
  budgetsByOfficeId: ReadonlyMap<number, OfficeBudgetSnapshot>
  budgetsByOfficeName: ReadonlyMap<string, OfficeBudgetSnapshot>
  loading?: boolean
}

/** Finviz-style office heatmap sized by each office's budget in `budgetYear`. */
export function OfficeTreemapBoard({
  officeGroups,
  governmentNumber,
  budgetYear,
  budgetsByOfficeId,
  budgetsByOfficeName,
  loading = false,
}: OfficeTreemapBoardProps) {
  const mapRef = useRef<HTMLDivElement | null>(null)
  const reveal = useReveal<HTMLDivElement>()
  const detailReveal = useReveal<HTMLElement>()
  const [mapWidth, setMapWidth] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stackCount, setStackCount] = useState(STACK_PAGE_SIZE)

  const setMap = useCallback(
    (el: HTMLDivElement | null) => {
      mapRef.current = el
      reveal(el)
      if (el && el.clientWidth > 0) setMapWidth(el.clientWidth)
    },
    [reveal],
  )

  const items = useMemo((): OfficeItem[] => {
    const raw = officeGroups.flatMap((group) => {
      const budget = resolveOfficeBudget(
        group.officeId,
        group.officeName,
        budgetsByOfficeId,
        budgetsByOfficeName,
      )
      if (!budget || !(budget.latestValue > 0)) return []
      const id = group.officeId != null ? String(group.officeId) : `name:${group.officeName}`
      return [{
        id,
        group,
        budget,
        label: formatOfficeBudget(budget.latestValue),
        weight: Math.sqrt(budget.latestValue),
        people: peopleForOffice(group),
      }]
    })

    const ranked = [...raw].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))
    const rankOf = new Map(ranked.map((item, i) => [item.id, i]))

    return raw.map((item) => ({
      ...item,
      shade: shadeForRank(rankOf.get(item.id) ?? 0, ranked.length),
    }))
  }, [officeGroups, budgetsByOfficeId, budgetsByOfficeName])

  const stacked = mapWidth > 0 && mapWidth < STACK_WIDTH
  // On the stacked board, the largest budgets come first and the rest wait behind הצג עוד.
  const visibleItems = useMemo(
    () =>
      stacked
        ? [...items]
            .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))
            .slice(0, stackCount)
        : items,
    [items, stacked, stackCount],
  )

  const mapHeight = useMemo(() => {
    const w = mapWidth || 800
    const n = Math.max(1, visibleItems.length)
    const fromRatio = Math.round(w * 0.55)
    const fromMinArea = Math.ceil((n * MIN_BLOCK_W * MIN_BLOCK_H) / w)
    // At least as tall as it is wide, so the layout keeps its single column.
    const fromStack = stacked ? Math.max(n * 54, w) : 0
    return Math.min(stacked ? 1600 : 1280, Math.max(400, fromRatio, fromMinArea, fromStack))
  }, [mapWidth, stacked, visibleItems.length])

  useEffect(() => {
    setStackCount(STACK_PAGE_SIZE)
    if (items.length === 0) {
      setSelectedId(null)
      return
    }
    setSelectedId((prev) => (prev && items.some((i) => i.id === prev) ? prev : items[0]!.id))
  }, [items])

  useLayoutEffect(() => {
    const el = mapRef.current
    if (!el || items.length === 0) return
    const measure = () => {
      if (el.clientWidth > 0) setMapWidth(el.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [items.length, loading])

  // Blocks are drawn as percentages of this box, so they fill the map even before a re-measure.
  const layoutWidth = mapWidth || 800
  const layoutHeight = mapHeight

  const blocks = useMemo(
    () =>
      layoutOfficeBudgetTreemap(
        visibleItems.map((item) => ({
          id: item.id,
          weight: item.weight,
          order: item.budget && item.budget.latestValue > 0 ? item.budget.latestValue : -1,
        })),
        layoutWidth,
        layoutHeight,
        MAP_GAP,
      ),
    [visibleItems, layoutWidth, layoutHeight],
  )

  const blockById = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks])
  // A selected office hidden behind הצג עוד gives way to the first card on the board.
  const selected = visibleItems.find((i) => i.id === selectedId) ?? visibleItems[0] ?? null
  const hasMore = stacked && stackCount < items.length
  const showingAll = stacked && items.length > STACK_PAGE_SIZE && !hasMore

  if (loading) {
    return (
      <div className="hm-gov-of hm-gov-of--loading" aria-hidden="true">
        <div className="hm-gov-of__skel" />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <section className="hm-gov-of" aria-labelledby="hm-gov-of-h">
        <h2 id="hm-gov-of-h" className="hm-gov-of__title">
          תקציב משרדי הממשלה
        </h2>
        <p className="hm-gov-of__none" role="status">
          {governmentNumber != null
            ? `אין נתוני תקציב לשנות הכהונה של הממשלה ה־${governmentNumber}`
            : 'אין נתוני תקציב לשנות הכהונה של ממשלה זו'}
        </p>
      </section>
    )
  }

  return (
    <section className="hm-gov-of" aria-labelledby="hm-gov-of-h">
      <h2 id="hm-gov-of-h" className="hm-gov-of__title">
        {budgetYear != null ? `תקציב משרדי הממשלה בשנת ${budgetYear}` : 'תקציב משרדי הממשלה'}
      </h2>

      <div
        ref={setMap}
        className="hm-gov-of__map"
        style={{ height: mapHeight }}
        role="listbox"
        aria-label="משרדי הממשלה לפי תקציב"
        aria-activedescendant={selected ? `hm-gov-of-b-${selected.id}` : undefined}
      >
        {visibleItems.map((item, i) => {
          const rect = blockById.get(item.id)
          if (!rect) return null
          const on = item.id === selected?.id

          return (
            <button
              key={item.id}
              id={`hm-gov-of-b-${item.id}`}
              type="button"
              role="option"
              aria-selected={on}
              className={[
                'hm-gov-of__block',
                on ? 'is-on' : '',
                rect.height < 72 || rect.width < 108 ? 'is-compact' : '',
              ].filter(Boolean).join(' ')}
              title={
                item.label
                  ? `${item.group.officeName}: ${item.label.value} ${item.label.unit}`
                  : item.group.officeName
              }
              style={
                {
                  left: `${(rect.x / layoutWidth) * 100}%`,
                  top: `${(rect.y / layoutHeight) * 100}%`,
                  width: `${(rect.width / layoutWidth) * 100}%`,
                  height: `${(rect.height / layoutHeight) * 100}%`,
                  background: item.shade,
                  ['--i' as string]: i,
                } as CSSProperties
              }
              onClick={() => setSelectedId(item.id)}
            >
              <span className="hm-gov-of__block-name">{item.group.officeName}</span>
              {item.label ? (
                <span className="hm-gov-of__block-budget">
                  <bdi>{item.label.value}</bdi>
                  {rect.height >= 64 ? <small>{item.label.unit}</small> : null}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {hasMore ? (
        <button
          type="button"
          className="hm-gov-offices__more"
          onClick={() => {
            // Keep the office now in the detail panel selected once more cards appear.
            if (selected) setSelectedId(selected.id)
            setStackCount((count) => count + STACK_PAGE_SIZE)
          }}
        >
          הצג עוד
        </button>
      ) : null}
      {showingAll ? (
        <button
          type="button"
          className="hm-gov-offices__more"
          onClick={() => {
            setStackCount(STACK_PAGE_SIZE)
            document.getElementById('hm-gov-of-h')?.scrollIntoView({ block: 'start' })
          }}
        >
          הצג פחות
        </button>
      ) : null}

      {selected ? (
        <aside
          ref={detailReveal}
          className="hm-gov-of__detail"
          aria-live="polite"
          aria-labelledby="hm-gov-of-detail-h"
        >
          <header className="hm-gov-of__detail-head">
            <div>
              <h3 id="hm-gov-of-detail-h" className="hm-gov-of__detail-name">
                {selected.group.officeName}
              </h3>
              <p className="hm-gov-of__detail-budget">
                {selected.label ? (
                  <>
                    <bdi>{selected.label.value}</bdi>
                    <small>{selected.label.unit}</small>
                    <time>{selected.budget!.period}</time>
                  </>
                ) : (
                  <span className="hm-gov-of__detail-ph">אין נתון תקציב</span>
                )}
              </p>
            </div>
          </header>
          {selected.people.length > 0 ? (
            <ul className="hm-gov-of__people">
              {selected.people.map((p) => (
                <MinisterRow key={`${p.personId}-${p.roleTitle}`} person={p} />
              ))}
            </ul>
          ) : (
            <p className="hm-gov-of__detail-empty">אין שרים או סגני שרים רשומים למשרד זה</p>
          )}
        </aside>
      ) : null}
    </section>
  )
}
