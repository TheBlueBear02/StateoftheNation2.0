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
  budgetsByOfficeId: ReadonlyMap<number, OfficeBudgetSnapshot>
  budgetsByOfficeName: ReadonlyMap<string, OfficeBudgetSnapshot>
  loading?: boolean
}

/** Finviz-style office heatmap sized by the latest תקציב index when one exists. */
export function OfficeTreemapBoard({
  officeGroups,
  budgetsByOfficeId,
  budgetsByOfficeName,
  loading = false,
}: OfficeTreemapBoardProps) {
  const mapRef = useRef<HTMLDivElement | null>(null)
  const reveal = useReveal<HTMLDivElement>()
  const detailReveal = useReveal<HTMLElement>()
  const [mapBox, setMapBox] = useState({ width: 0, height: 0 })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const setMap = useCallback(
    (el: HTMLDivElement | null) => {
      mapRef.current = el
      reveal(el)
      if (el && el.clientWidth > 0) {
        setMapBox({ width: el.clientWidth, height: el.clientHeight })
      }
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

  const mapHeight = useMemo(() => {
    const w = mapBox.width || 800
    const n = Math.max(1, items.length)
    const fromRatio = Math.round(w * 0.55)
    const fromMinArea = Math.ceil((n * MIN_BLOCK_W * MIN_BLOCK_H) / w)
    const fromStack = w < 560 ? n * 54 : 0
    return Math.min(w < 560 ? 1600 : 1280, Math.max(400, fromRatio, fromMinArea, fromStack))
  }, [mapBox.width, items.length])

  useEffect(() => {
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
      const width = el.clientWidth
      const height = el.clientHeight
      setMapBox((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [items.length, loading])

  const layoutWidth = mapBox.width > 0 ? mapBox.width : 800
  const layoutHeight = mapBox.height > 0 ? mapBox.height : mapHeight

  const blocks = useMemo(
    () =>
      layoutOfficeBudgetTreemap(
        items.map((item) => ({
          id: item.id,
          weight: item.weight,
          order: item.budget && item.budget.latestValue > 0 ? item.budget.latestValue : -1,
        })),
        layoutWidth,
        layoutHeight,
        MAP_GAP,
      ),
    [items, layoutWidth, layoutHeight],
  )

  const blockById = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks])
  const selected = items.find((i) => i.id === selectedId) ?? null
  const knownCount = items.filter((item) => item.label).length

  if (loading) {
    return (
      <div className="hm-gov-of hm-gov-of--loading" aria-hidden="true">
        <div className="hm-gov-of__skel" />
      </div>
    )
  }

  if (items.length === 0) return null

  return (
    <section className="hm-gov-of" aria-labelledby="hm-gov-of-h">
      <h2 id="hm-gov-of-h" className="hm-gov-of__title">
        משרדי הממשלה
      </h2>
      <p className="hm-gov-of__note">
        {knownCount > 0
          ? 'גודל הבלוק לפי התקציב האחרון במדד תקציב. לחיצה מציגה את פרטי המשרד והשרים.'
          : 'לחיצה מציגה את פרטי המשרד והשרים.'}
      </p>

      <div
        ref={setMap}
        className="hm-gov-of__map"
        style={{ height: mapHeight }}
        role="listbox"
        aria-label="משרדי הממשלה לפי תקציב"
        aria-activedescendant={selectedId ? `hm-gov-of-b-${selectedId}` : undefined}
      >
        {items.map((item, i) => {
          const rect = blockById.get(item.id)
          if (!rect) return null
          const on = item.id === selectedId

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
                  left: `${rect.x}px`,
                  top: `${rect.y}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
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
