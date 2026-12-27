'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DashboardChartPanel } from '../components/government/dashboard/DashboardChartPanel'
import { DashboardEraAverages } from '../components/government/dashboard/DashboardEraAverages'
import { buildDashboardOffices, dashboardQuery, type EraMode } from '../components/government/dashboard/dashboardModel'
import { eraAverages } from '../components/government/dashboard/dashboardStats'
import { HomeHeader } from '../components/home/HomeHeader'
import { formatValue, frequencyLabel, pointPeriod } from '../components/home/homeIndexes'
import { cardChange, sourceName } from '../components/share/shareCardModel'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { indexPageHref } from '../lib/indexPageMeta'
import type { IndexPageData } from '../lib/queries/indexPage'
import '../components/home/home.css'
import '../components/government/government-home.css'
import '../components/government/dashboard/dashboard-page.css'
import '../components/government/index-page.css'

/** One office index on its own address: latest value, chart, average per minister, source. */
export function IndexPage({ data, shareUrl }: { data: IndexPageData; shareUrl: string }) {
  const { office, primeMinisterHistory, related } = data
  const termLabel = useCurrentTermLabel()
  const [eraMode, setEraMode] = useState<EraMode>('minister')
  const item = useMemo(() => buildDashboardOffices([office])[0]!.indexes[0]!, [office])
  const { series } = item

  const canShowPm = primeMinisterHistory.length > 0
  const mode: EraMode = eraMode === 'pm' && canShowPm ? 'pm' : 'minister'
  const eras = mode === 'pm' ? primeMinisterHistory : office.ministerHistory
  const averages = useMemo(
    () => eraAverages(eras, series.values, series.labels, series.dates, series.monthly),
    [eras, series],
  )

  const last = series.values.length - 1
  const change = cardChange(series)
  const source = sourceName(series.source)
  const latest = pointPeriod(series, last)

  return (
    <div className="hm hm-gov-page gd-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <div className="hm-wrap gd ix">
          <nav className="ix-crumbs" aria-label="מיקום באתר">
            <ol>
              <li>
                <Link href="/government">הממשלה</Link>
              </li>
              <li>
                <Link href="/government/dashboard">מדדי הממשלה</Link>
              </li>
              <li aria-current="page">{series.name}</li>
            </ol>
          </nav>

          <header className="ix-head">
            <p className="ix-office">{office.name}</p>
            <h1 className="ix-title">{series.name}</h1>
            <p className="ix-now">
              <bdi className="ix-now__v">{formatValue(series, series.values[last])}</bdi>
              {series.display.unit ? <span className="ix-now__u">{series.display.unit}</span> : null}
              <span className="ix-now__p">{latest}</span>
            </p>
            {change ? <p className="ix-change">{change.text}</p> : null}
          </header>

          <div className="ix-main">
            <DashboardChartPanel
              item={item}
              eras={eras}
              eraMode={mode}
              canShowPm={canShowPm}
              onEraModeChange={setEraMode}
              shareUrl={shareUrl}
            />
            <DashboardEraAverages item={item} averages={averages} mode={mode} />
            {averages.length >= 2 ? (
              <p className="ix-note">
                הממוצעים מראים מה היה הנתון בזמן הכהונה. הם לא מוכיחים שמי שכיהן בתפקיד גרם לשינוי.
              </p>
            ) : null}

            <section className="ix-about" aria-labelledby="ix-about-h">
              <h2 id="ix-about-h">על המדד</h2>
              <dl>
                <div>
                  <dt>מה נמדד</dt>
                  <dd>{series.title}</dd>
                </div>
                {source ? (
                  <div>
                    <dt>מקור</dt>
                    <dd>
                      {series.source?.startsWith('http') ? (
                        <a href={series.source} target="_blank" rel="noopener noreferrer">
                          {source}
                        </a>
                      ) : (
                        source
                      )}
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt>תדירות</dt>
                  <dd>{frequencyLabel(series)}</dd>
                </div>
                <div>
                  <dt>הנתון האחרון</dt>
                  <dd>{latest}</dd>
                </div>
              </dl>
            </section>

            {related.length > 0 ? (
              <section className="ix-related" aria-labelledby="ix-related-h">
                <h2 id="ix-related-h">עוד מדדים של המשרד</h2>
                <ul>
                  {related.map((r) => (
                    <li key={r.id}>
                      <Link href={indexPageHref(r.id)}>
                        <strong>{r.name}</strong>
                        <span>
                          <bdi>{r.value}</bdi>
                          {r.unit ? ` ${r.unit}` : ''}
                        </span>
                        <small>{r.period}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <Link href={`/government/dashboard?${dashboardQuery(office.id, series.indexId)}`} className="ix-dash-link">
              לכל מדדי הממשלה
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
