'use client'

import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import type { GovernmentOfficeGroup } from '../../lib/governmentStructure'
import {
  formatOfficeBudget,
  layoutOfficeBudgetTreemap,
  resolveOfficeBudget,
  type OfficeBudgetLabel,
  type OfficeBudgetSnapshot,
} from '../../lib/governmentOfficeBudget'
import { BUDGET_KEY_URL, ChartActions } from '../charts/ChartActions'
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

function shadeForRank(rank: number, total: number): string {
  if (total <= 1) return BUDGET_PALETTE[3]!
  const t = rank / (total - 1)
  const i = Math.round(t * (BUDGET_PALETTE.length - 1))
  return BUDGET_PALETTE[i]!
}

type OfficeItem = {
  id: string
  group: GovernmentOfficeGroup
  budget: OfficeBudgetSnapshot | null
  label: OfficeBudgetLabel | null
  weight: number
  shade: string
}

function OfficeBlockBody({ item, showUnit }: { item: OfficeItem; showUnit: boolean }) {
  return (
    <>
      <span className="hm-gov-of__block-name">{item.group.officeName}</span>
      {item.label ? (
        <span className="hm-gov-of__block-budget">
          <bdi>{item.label.value}</bdi>
          {showUnit ? <small>{item.label.unit}</small> : null}
        </span>
      ) : null}
    </>
  )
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
  const [mapWidth, setMapWidth] = useState(0)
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
      <div className="chf-head hm-gov-of__head">
        <h2 id="hm-gov-of-h" className="hm-gov-of__title">
          {budgetYear != null ? `תקציב משרדי הממשלה בשנת ${budgetYear}` : 'תקציב משרדי הממשלה'}
        </h2>
        <ChartActions title="תקציב משרדי הממשלה" source={BUDGET_KEY_URL} />
      </div>

      <div
        ref={setMap}
        className="hm-gov-of__map"
        style={{ height: mapHeight }}
        aria-label="משרדי הממשלה לפי תקציב"
      >
        {visibleItems.map((item, i) => {
          const rect = blockById.get(item.id)
          if (!rect) return null
          const officeId = item.group.officeId
          const className = [
            'hm-gov-of__block',
            rect.height < 72 || rect.width < 108 ? 'is-compact' : '',
          ].filter(Boolean).join(' ')
          const title = item.label
            ? `${item.group.officeName}: ${item.label.value} ${item.label.unit}`
            : item.group.officeName
          const style = {
            left: `${(rect.x / layoutWidth) * 100}%`,
            top: `${(rect.y / layoutHeight) * 100}%`,
            width: `${(rect.width / layoutWidth) * 100}%`,
            height: `${(rect.height / layoutHeight) * 100}%`,
            background: item.shade,
            ['--i' as string]: i,
          } as CSSProperties
          const body: ReactNode = <OfficeBlockBody item={item} showUnit={rect.height >= 64} />

          return officeId != null ? (
            <Link
              key={item.id}
              id={`hm-gov-of-b-${item.id}`}
              href={`/government/${officeId}`}
              className={className}
              title={title}
              style={style}
            >
              {body}
            </Link>
          ) : (
            <div
              key={item.id}
              id={`hm-gov-of-b-${item.id}`}
              className={className}
              title={title}
              style={style}
            >
              {body}
            </div>
          )
        })}
      </div>

      {hasMore ? (
        <button
          type="button"
          className="hm-gov-offices__more"
          onClick={() => setStackCount((count) => count + STACK_PAGE_SIZE)}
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
    </section>
  )
}
