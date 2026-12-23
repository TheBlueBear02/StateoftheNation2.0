'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { DashboardChartPanel } from '../components/government/dashboard/DashboardChartPanel'
import { DashboardEraAverages } from '../components/government/dashboard/DashboardEraAverages'
import { DashboardIndexTiles } from '../components/government/dashboard/DashboardIndexTiles'
import { DashboardOfficeNav } from '../components/government/dashboard/DashboardOfficeNav'
import {
  buildDashboardOffices,
  dashboardQuery,
  type DashboardOffice,
  type EraMode,
} from '../components/government/dashboard/dashboardModel'
import { eraAverages } from '../components/government/dashboard/dashboardStats'
import { HomeHeader } from '../components/home/HomeHeader'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useGovernmentList } from '../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../hooks/useGovernmentMinisters'
import { useOfficeDashboard } from '../hooks/useOfficeDashboard'
import { getInitials } from '../lib/personDisplay'

import type { GovernmentOfficeGroup } from '../lib/governmentStructure'
import '../components/home/home.css'
import '../components/government/government-home.css'
import '../components/government/dashboard/dashboard-page.css'

function parseId(raw: string | null): number | null {
  if (!raw) return null
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

function words(name: string): Set<string> {
  return new Set(name.replace(/[^\u0590-\u05FF\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1))
}

/**
 * The dashboard keeps indexes on the office row that owns them, which can belong to an
 * older government. The office page link goes to the current government's office instead:
 * the one the same minister heads, with the closest name.
 */
function currentOfficeId(entry: DashboardOffice, groups: GovernmentOfficeGroup[]): number | null {
  const personId = entry.office.minister?.personId
  const own = words(entry.office.name)
  let best: { id: number; score: number } | null = null
  for (const group of groups) {
    if (group.officeId == null) continue
    const heads = group.ministers.some((m) => m.personId === personId)
    const shared = [...words(group.officeName)].filter((w) => own.has(w)).length
    const score = (heads ? 10 : 0) + shared
    if (score >= 10 + 1 || (!personId && shared >= 2)) {
      if (!best || score > best.score) best = { id: group.officeId, score }
    }
  }
  return best?.id ?? null
}

export function GovernmentDashboardPage() {
  const termLabel = useCurrentTermLabel()
  const { offices: rawOffices, primeMinisterHistory, loading, error } = useOfficeDashboard()
  const offices = useMemo(() => buildDashboardOffices(rawOffices), [rawOffices])

  const { governments } = useGovernmentList()
  const activeGovernment = useMemo(
    () => governments.find((g) => g.isActive) ?? null,
    [governments],
  )
  const { officeGroups } = useGovernmentMinisters(activeGovernment, null)

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlOffice = parseId(searchParams.get('office'))
  const urlIndex = parseId(searchParams.get('index'))

  const [officeId, setOfficeId] = useState<number | null>(null)
  const [indexId, setIndexId] = useState<number | null>(null)
  const [eraMode, setEraMode] = useState<EraMode>('minister')

  // First load and back/forward: take the selection from the URL, else the first office.
  useEffect(() => {
    if (offices.length === 0) return
    // An old link may name a duplicate office row; the index id alone still finds its office.
    const office =
      offices.find((o) => o.office.id === urlOffice) ??
      offices.find((o) => o.indexes.some((i) => i.index.id === urlIndex)) ??
      offices[0]!
    const index = office.indexes.find((i) => i.index.id === urlIndex) ?? office.indexes[0]!
    setOfficeId(office.office.id)
    setIndexId(index.index.id)
  }, [offices, urlOffice, urlIndex])

  const entry = useMemo(
    () => offices.find((o) => o.office.id === officeId) ?? null,
    [offices, officeId],
  )
  const item = useMemo(
    () => entry?.indexes.find((i) => i.index.id === indexId) ?? entry?.indexes[0] ?? null,
    [entry, indexId],
  )

  const writeUrl = useCallback(
    (nextOffice: number, nextIndex: number | null) => {
      router.replace(`${pathname}?${dashboardQuery(nextOffice, nextIndex)}`, { scroll: false })
    },
    [pathname, router],
  )

  const selectOffice = useCallback(
    (id: number) => {
      const next = offices.find((o) => o.office.id === id)
      if (!next) return
      const firstIndex = next.indexes[0]?.index.id ?? null
      setOfficeId(id)
      setIndexId(firstIndex)
      writeUrl(id, firstIndex)
    },
    [offices, writeUrl],
  )

  const selectIndex = useCallback(
    (id: number) => {
      if (officeId == null) return
      setIndexId(id)
      writeUrl(officeId, id)
    },
    [officeId, writeUrl],
  )

  const canShowPm = primeMinisterHistory.length > 0
  const mode: EraMode = eraMode === 'pm' && canShowPm ? 'pm' : 'minister'
  const eras = useMemo(
    () => (entry ? (mode === 'pm' ? primeMinisterHistory : entry.office.ministerHistory) : []),
    [entry, mode, primeMinisterHistory],
  )

  const averages = useMemo(() => {
    if (!item) return []
    const s = item.series
    return eraAverages(eras, s.values, s.labels, s.dates, s.monthly)
  }, [eras, item])

  const [shareUrl, setShareUrl] = useState('')
  useEffect(() => {
    if (entry && item) {
      setShareUrl(`${window.location.origin}/government/dashboard?${dashboardQuery(entry.office.id, item.index.id)}`)
    }
  }, [entry, item])

  const minister = entry?.office.minister ?? null
  const ministerColor = entry?.office.ministerHistory.at(-1)?.factionColor ?? null
  const officePageId = entry ? currentOfficeId(entry, officeGroups) : null
  const showRail = (entry?.indexes.length ?? 0) > 1

  return (
    <div className="hm hm-gov-page gd-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <div className="hm-wrap gd">
          <header className="gd-hero">
            <h1 className="gd-hero__title">מדדי הממשלה</h1>
            <p className="gd-hero__sub">
              איך משרדי הממשלה עומדים ביעדים שלהם, שנה אחרי שנה ושר אחרי שר. כל הנתונים ממקורות רשמיים.
            </p>
          </header>

          {error ? (
            <p className="hm-gov-hero__error" role="alert">
              לא ניתן לטעון את מדדי הממשלה
            </p>
          ) : null}

          {loading && !error ? <DashboardSkeleton /> : null}

          {!loading && !error && entry && item ? (
            <>
              <DashboardOfficeNav offices={offices} selectedId={entry.office.id} onSelect={selectOffice} />

              <section className="gd-office" aria-labelledby="gd-office-h" key={entry.office.id}>
                <div className="gd-office__id">
                  <h2 id="gd-office-h" className="gd-office__name">
                    {entry.office.name}
                  </h2>
                  <p className="gd-office__count">
                    {entry.indexes.length === 1 ? 'מדד אחד' : `${entry.indexes.length} מדדים`}
                  </p>
                </div>
                {minister ? (
                  <div
                    className="gd-office__min"
                    style={{ ['--pc' as string]: ministerColor ?? 'var(--rule)' } as CSSProperties}
                  >
                    {minister.imageUrl ? (
                      <img src={minister.imageUrl} alt="" width={52} height={52} />
                    ) : (
                      <span className="gd-office__init" aria-hidden="true">
                        {getInitials(minister.fullName)}
                      </span>
                    )}
                    <div>
                      <strong>{minister.fullName}</strong>
                      <span>
                        {[minister.dutyDesc, minister.partyName].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </div>
                ) : null}
                {officePageId != null ? (
                  <Link href={`/government/${officePageId}`} className="gd-office__link">
                    לעמוד המשרד
                  </Link>
                ) : null}
              </section>

              <div className={showRail ? 'gd-body' : 'gd-body gd-body--solo'}>
                {showRail ? (
                  <aside className="gd-rail" aria-label="מדדי המשרד">
                    <DashboardIndexTiles
                      items={entry.indexes}
                      selectedId={item.index.id}
                      onSelect={selectIndex}
                    />
                  </aside>
                ) : null}
                <div className="gd-main">
                  <DashboardChartPanel
                    key={item.index.id}
                    item={item}
                    eras={eras}
                    eraMode={mode}
                    canShowPm={canShowPm}
                    onEraModeChange={setEraMode}
                    averages={averages}
                    shareUrl={shareUrl}
                  />
                  <DashboardEraAverages item={item} averages={averages} mode={mode} />
                </div>
              </div>
            </>
          ) : null}

          {!loading && !error && offices.length === 0 ? (
            <p className="gd-empty">אין עדיין מדדים להצגה.</p>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="gd-skel">
      <span className="hm-sr" role="status">
        טוען את מדדי הממשלה
      </span>
      <div className="gd-skel__tabs" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} />
        ))}
      </div>
      <div className="gd-skel__office" aria-hidden="true" />
      <div className="gd-body" aria-hidden="true">
        <div className="gd-rail gd-skel__rail">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
        <div className="gd-main">
          <div className="gd-skel__figs" />
          <div className="gd-skel__chart" />
        </div>
      </div>
    </div>
  )
}
