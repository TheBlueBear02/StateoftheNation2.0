'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DashboardChartPanel } from '../components/government/dashboard/DashboardChartPanel'
import { DashboardEraAverages } from '../components/government/dashboard/DashboardEraAverages'
import { DashboardIndexTiles } from '../components/government/dashboard/DashboardIndexTiles'
import { DashboardOfficeNav } from '../components/government/dashboard/DashboardOfficeNav'
import {
  buildDashboardOffices,
  dashboardQuery,
  type EraMode,
} from '../components/government/dashboard/dashboardModel'
import { eraAverages } from '../components/government/dashboard/dashboardStats'
import { HomeHeader } from '../components/home/HomeHeader'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useOfficeDashboard } from '../hooks/useOfficeDashboard'
import { hasIndexPage, indexPageHref } from '../lib/indexPageMeta'

import '../components/home/home.css'
import '../components/government/government-home.css'
import '../components/government/dashboard/dashboard-page.css'
import '../components/government/index-page.css'

function parseId(raw: string | null): number | null {
  if (!raw) return null
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

export function GovernmentDashboardPage() {
  const termLabel = useCurrentTermLabel()
  const { offices: rawOffices, primeMinisterHistory, loading, error } = useOfficeDashboard()
  const offices = useMemo(() => buildDashboardOffices(rawOffices), [rawOffices])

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


  return (
    <div className="hm hm-gov-page gd-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <div className="hm-wrap gd">
          <header className="gd-hero">
            <h1 className="gd-hero__title">מדדי הממשלה</h1>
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

              {/* The index column stays even for a one-index office, so every office has the same layout. */}
              <div className="gd-body">
                <aside className="gd-rail" aria-label="מדדי המשרד">
                  <DashboardIndexTiles
                    items={entry.indexes}
                    selectedId={item.index.id}
                    onSelect={selectIndex}
                  />
                </aside>
                <div className="gd-main">
                  <DashboardChartPanel
                    key={item.index.id}
                    item={item}
                    eras={eras}
                    eraMode={mode}
                    canShowPm={canShowPm}
                    onEraModeChange={setEraMode}
                    shareUrl={shareUrl}
                  />
                  <DashboardEraAverages item={item} averages={averages} mode={mode} />
                  {hasIndexPage(item.index.name) ? (
                    <Link href={indexPageHref(item.index.id)} className="ix-dash-link">
                      לעמוד המלא של המדד
                    </Link>
                  ) : null}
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
