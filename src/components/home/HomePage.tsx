'use client'

import { useMemo, useState } from 'react'
import { SiteFooter } from '../SiteFooter'
import { useCurrentTermLabel } from '../../hooks/useCurrentTermLabel'
import { useGovernmentList } from '../../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../../hooks/useGovernmentMinisters'
import { useKnessetCommittees } from '../../hooks/useKnessetCommittees'
import { useKnessetList } from '../../hooks/useKnessetList'
import { useKnessetMembers } from '../../hooks/useKnessetMembers'
import { useHomeHotSlides } from '../../hooks/useOfficeDashboard'
import { useSiteUpdates } from '../../hooks/useSiteUpdates'
import { buildSeatParties } from '../../lib/homeKnesset'
import { CommitteesSection } from './CommitteesSection'
import { DataFlowSection } from './DataFlowSection'
import { FastFacts, type FastFact } from './FastFacts'
import { HeroIndexChart, type HeroSlide } from './HeroIndexChart'
import { HomeHeader } from './HomeHeader'
import { HomeUpdates, HomeUpdatesStrip } from './HomeUpdates'
import { IndexLedger } from './IndexLedger'
import { HeroChartSkeleton, IndexLedgerSkeleton } from './HomeSkeletons'
import { KnessetSeats } from './KnessetSeats'
import { GovernmentSection } from './GovernmentSection'
import { FaqSection } from './FaqSection'
import { QuoteSection } from './QuoteSection'
import { buildGovSummary, genderByPerson } from '../../lib/homeGovernment'
import { buildHomeSeries, latestFact } from './homeIndexes'
import './home.css'

/** `indexes.id` of the government debt (החוב הממשלתי): the first fast fact. */
const LEAD_FACT_INDEX_ID = 41

/** Redesigned homepage (prototype r7, white version). */
export function HomePage() {
  const termLabel = useCurrentTermLabel()
  const { items: updates } = useSiteUpdates()
  const { slides: hotSlides, loading: indexesLoading } = useHomeHotSlides()
  const { knessets } = useKnessetList()
  const { governments } = useGovernmentList()
  const activeKnesset = useMemo(
    () => knessets.find((k) => k.isActive) ?? null,
    [knessets],
  )
  const activeGovernment = useMemo(
    () => governments.find((g) => g.isActive) ?? null,
    [governments],
  )
  const { members, loading: membersLoading } = useKnessetMembers(activeKnesset)
  const {
    appointments,
    officeCount,
    loading: governmentLoading,
  } = useGovernmentMinisters(activeGovernment)
  const govSummary = useMemo(
    () => buildGovSummary(appointments, genderByPerson(appointments)),
    [appointments],
  )
  const { committees } = useKnessetCommittees(activeKnesset?.id ?? null, activeKnesset != null)

  const [active, setActive] = useState(0)

  const slides: HeroSlide[] = useMemo(
    () =>
      hotSlides.map((s) => ({ series: buildHomeSeries(s), eras: s.office.ministerHistory })),
    [hotSlides],
  )
  const series = useMemo(() => slides.map((s) => s.series), [slides])

  const ministerFactionIds = useMemo(
    () =>
      new Set(
        appointments
          .map((a) => a.factionId)
          .filter((id): id is number => id != null),
      ),
    [appointments],
  )
  const { parties, source } = useMemo(
    () => buildSeatParties(members, ministerFactionIds),
    [members, ministerFactionIds],
  )

  const facts: FastFact[] = useMemo(() => {
    const list: FastFact[] = []
    // The government debt fact leads; the rest follow the charts' order.
    const ordered = [...series].sort(
      (a, b) => Number(b.indexId === LEAD_FACT_INDEX_ID) - Number(a.indexId === LEAD_FACT_INDEX_ID),
    )
    for (const s of ordered) {
      const text = latestFact(s)
      if (text) list.push({ key: `i${s.key}`, text, href: s.href })
    }
    const gov = activeGovernment?.governmentNumber
    const ministers = new Set(
      appointments.filter((x) => x.roleKind !== 'deputyMinister').map((x) => x.personId),
    ).size
    if (gov != null && ministers > 0) {
      list.push({ key: 'ministers', text: `בממשלה ה־${gov} מכהנים ${ministers} שרים.`, href: '/government' })
    }
    const kn = activeKnesset?.knessetNumber
    const currentCommittees = committees.filter((c) => c.isCurrent !== false).length
    if (kn != null && currentCommittees > 0) {
      list.push({
        key: 'committees',
        text: `בכנסת ה־${kn} פועלות ${currentCommittees} ועדות.`,
        href: '/knesset/committees',
      })
    }
    const largest = [...parties].sort((x, y) => y.seats - x.seats)[0]
    if (kn != null && largest && parties.length > 1) {
      list.push({
        key: 'largest',
        text: `הסיעה הגדולה בכנסת ה־${kn} היא ${largest.name}, עם ${largest.seats} מושבים.`,
        href: '/knesset',
      })
    }
    return list
  }, [activeGovernment?.governmentNumber, activeKnesset?.knessetNumber, appointments, committees, parties, series])

  const safeActive = slides.length > 0 ? active % slides.length : 0

  return (
    <div className="hm" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <div className="hm-hero">
          <svg className="hm-deco hm-d-area" viewBox="0 0 1440 560" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <clipPath id="hm-da">
                <path d="M0 560V512C150 506 290 470 440 402C540 356 610 288 710 236C790 196 880 186 990 186H1110C1190 186 1250 232 1320 306C1362 350 1405 412 1440 456V560Z" />
              </clipPath>
            </defs>
            <path
              d="M0 560V512C150 506 290 470 440 402C540 356 610 288 710 236C790 196 880 186 990 186H1110C1190 186 1250 232 1320 306C1362 350 1405 412 1440 456V560Z"
              fill="#f7f8f9"
            />
            <g clipPath="url(#hm-da)" stroke="#eef0f2" strokeWidth={1} strokeDasharray="3 6" vectorEffect="non-scaling-stroke">
              <path d="M300 0V560M420 0V560M540 0V560M660 0V560M780 0V560M900 0V560M1020 0V560M1140 0V560M1260 0V560M1380 0V560" fill="none" />
            </g>
          </svg>
          <img className="hm-deco hm-d-dots" src="/home/deco-dots.svg" alt="" aria-hidden="true" width={150} height={100} />
          <div className="hm-wrap">
            <div className="hm-grid">
              <div>
                <h1 className="hm-h1">
                  במצב האומה
                  <br />
                  נותנים לנתונים לדבר<span className="hm-h1__dot">.</span>
                </h1>
                <p className="hm-sub">
                  באתר תמצאו מידע ממגוון מקורות ציבוריים מונגש בצורה פשוטה ונוחה על מנת שנדע מה באמת{' '}
                  <span className="hm-nm">מצב האומה</span>
                </p>
                <ul className="hm-points">
                  <li><span>ללא</span> <b>פוזיציות</b></li>
                  <li><span>ללא</span> <b>פרשנויות</b></li>
                  <li><span>100%</span> <b>נתונים</b></li>
                </ul>
                <HomeUpdates items={updates} />
              </div>
              {slides.length > 0 ? (
                <HeroIndexChart slides={slides} active={safeActive} onActiveChange={setActive} />
              ) : indexesLoading ? (
                <HeroChartSkeleton />
              ) : null}
              <HomeUpdatesStrip items={updates} />
            </div>
            {series.length > 0 ? (
              <IndexLedger series={series} active={safeActive} />
            ) : indexesLoading ? (
              <IndexLedgerSkeleton />
            ) : null}
          </div>
        </div>

        <FastFacts facts={facts} />
        <DataFlowSection />

        <GovernmentSection
          governmentNumber={activeGovernment?.governmentNumber ?? null}
          officeCount={officeCount}
          summary={govSummary}
          loading={governmentLoading || activeGovernment == null}
        />

        <QuoteSection />

        <KnessetSeats
          knessetNumber={activeKnesset?.knessetNumber ?? null}
          parties={parties}
          source={source}
          loading={membersLoading}
          showActions={false}
        />

        <CommitteesSection
          committees={committees}
          knessetId={activeKnesset?.id ?? null}
          knessetNumber={activeKnesset?.knessetNumber ?? null}
        />

        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  )
}
