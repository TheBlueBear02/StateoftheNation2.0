'use client'

import { useMemo } from 'react'
import { GovernmentLeadPanel } from '../components/government/GovernmentLeadPanel'
import { GovernmentTermPeriod } from '../components/government/GovernmentTermPeriod'
import { OfficeBudgetChart, OfficeFigures } from '../components/government/OfficeBudget'
import { OfficeIndicators } from '../components/government/OfficeIndicators'
import { OfficePeople } from '../components/government/OfficePeople'
import { OfficePreviousMinisters } from '../components/government/OfficePreviousMinisters'
import { OfficeTitlePicker } from '../components/government/OfficeTitlePicker'
import { HomeHeader } from '../components/home/HomeHeader'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useGovernmentList } from '../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../hooks/useGovernmentMinisters'
import { useGovernmentOffice } from '../hooks/useGovernmentOffice'
import { useOfficeBudgets } from '../hooks/useOfficeBudgets'
import { useOfficeIndicators } from '../hooks/useOfficeIndicators'
import { useOfficeMinisterTimeline } from '../hooks/useOfficeMinisterTimeline'
import { useOfficeTermPeople } from '../hooks/useOfficeTermPeople'
import {
  budgetRank,
  budgetsForYear,
  budgetYearForTerm,
  resolveOfficeBudget,
} from '../lib/governmentOfficeBudget'
import { compositionSnapshotDate, nextGovernmentStart } from '../lib/governmentSnapshot'
import { resolveFactionColor } from '../lib/personDisplay'

import type { GovMember } from '../lib/homeGovernment'
import { previousMinisters } from '../lib/officeMinisterTimeline'
import { officePersonKey } from '../lib/officeTermPeople'
import '../components/home/home.css'
import '../components/government/government-home.css'
import '../components/government/office-page.css'

export function GovernmentOfficePage({ officeId }: { officeId: number }) {
  const termLabel = useCurrentTermLabel()
  const { office, loading: officeLoading, error: officeError, missing } = useGovernmentOffice(officeId)
  const { governments, loading: listLoading, error: listError } = useGovernmentList()

  const government = useMemo(
    () => governments.find((item) => item.id === office?.governmentId) ?? null,
    [governments, office?.governmentId],
  )
  const nextStart = government ? nextGovernmentStart(governments, government.governmentNumber) : null

  const {
    officeGroups,
    loading: ministersLoading,
    error: ministersError,
  } = useGovernmentMinisters(government, nextStart)
  const {
    people,
    loading: peopleLoading,
    error: peopleError,
  } = useOfficeTermPeople(office?.officeId ?? null, government, nextStart)

  const officeIds = useMemo(() => (office ? [office.officeId] : []), [office])
  const {
    byOfficeId,
    byOfficeName,
    loading: budgetsLoading,
    error: budgetsError,
  } = useOfficeBudgets(officeIds)

  const group = useMemo(
    () => officeGroups.find((item) => item.officeId === office?.officeId) ?? null,
    [office?.officeId, officeGroups],
  )

  // Last day that counts for this government; null while it still serves.
  const termStart = government?.startDate ?? null
  const termEnd = government?.endDate
    ? compositionSnapshotDate(government.endDate, nextStart)
    : null

  // Same year and matching rules as the budget board on /government.
  const series = office
    ? resolveOfficeBudget(office.officeId, office.officeName, byOfficeId, byOfficeName)
    : null
  const budgetYear = useMemo(
    () => budgetYearForTerm(byOfficeId.values(), termStart, termEnd),
    [byOfficeId, termEnd, termStart],
  )
  const { yearBudget, rank } = useMemo(() => {
    const byId = budgetsForYear(byOfficeId, budgetYear)
    const byName = budgetsForYear(byOfficeName, budgetYear)
    const own = office ? resolveOfficeBudget(office.officeId, office.officeName, byId, byName) : null
    const all = officeGroups.map((item) => resolveOfficeBudget(item.officeId, item.officeName, byId, byName))
    return { yearBudget: own, rank: own ? budgetRank(all, own.indexId) : null }
  }, [budgetYear, byOfficeId, byOfficeName, office, officeGroups])

  const ministers = useOfficeMinisterTimeline(
    office?.officeId ?? null,
    office?.officeName ?? null,
  )

  const { indicators } = useOfficeIndicators(series?.officeId ?? null, termStart, termEnd)

  const lead = group?.ministers[0] ?? group?.deputies[0] ?? null
  const leadMember = useMemo<GovMember | null>(
    () =>
      lead
        ? {
            personId: lead.personId,
            fullName: lead.fullName,
            imageUrl: lead.imageUrl,
            roleTitle: lead.roleTitle,
            roleKind: lead.roleKind,
            partyName: lead.factionName,
            partyId: String(lead.factionId ?? 'none'),
            partyColor: resolveFactionColor(lead.factionId, lead.factionColor, lead.factionName),
          }
        : null,
    [lead],
  )
  // The portrait falls back to a deputy, who is not a head of the ministry.
  const ministerId = group?.ministers[0]?.personId ?? null
  const previous = useMemo(
    () => (termStart ? previousMinisters(ministers, { personId: ministerId, termStart, termEnd }) : []),
    [ministerId, ministers, termEnd, termStart],
  )
  const currentKeys = useMemo(
    () => [
      ...(group?.ministers ?? []).map((person) => officePersonKey(person.personId, 'minister')),
      ...(group?.deputies ?? []).map((person) => officePersonKey(person.personId, 'deputy')),
    ],
    [group],
  )

  const pageLoading =
    officeLoading || listLoading || (government != null && (ministersLoading || peopleLoading)) || budgetsLoading
  const pageError = officeError || listError || ministersError || peopleError || budgetsError
  const notFound = !pageLoading && !pageError && (missing || (office != null && government == null))
  const startYear = termStart ? Number(termStart.slice(0, 4)) : null

  const peopleList = <OfficePeople people={people} currentKeys={currentKeys} />

  return (
    <div className="hm hm-gov-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <div className="hm-office">
          <div className="hm-wrap">
            {pageError ? (
              <p className="hm-gov-hero__error" role="alert">
                לא ניתן לטעון את נתוני המשרד
              </p>
            ) : null}

            {notFound ? <p className="hm-office__missing">המשרד לא נמצא</p> : null}

            {!pageError && !notFound ? (
              <>
                <header className="hm-gov-hero__title-row">
                  <div>
                    <OfficeTitlePicker
                      officeName={office?.officeName ?? 'משרד'}
                      officeId={officeId}
                      offices={officeGroups}
                    />
                  </div>
                  <GovernmentTermPeriod government={government} />
                </header>

                {pageLoading ? (
                  <div className="hm-office__skel" aria-hidden="true" />
                ) : (
                  <>
                    <div className="hm-office__top">
                      <div className="hm-office__side">
                        <GovernmentLeadPanel member={leadMember} />
                        <OfficePreviousMinisters spans={previous} />
                      </div>
                      {yearBudget && budgetYear != null && startYear != null && government ? (
                        <>
                          <div className="hm-office__figs">
                            <OfficeFigures
                              budget={yearBudget}
                              year={budgetYear}
                              rank={rank}
                              beforeTerm={budgetYear < startYear}
                            />
                          </div>
                          <div className="hm-office__main">
                            <OfficeBudgetChart
                              key={officeId}
                              budget={yearBudget}
                              term={{ start: startYear, end: termEnd ? Number(termEnd.slice(0, 4)) : null }}
                              governmentNumber={government.governmentNumber}
                              ministers={ministers}
                            />
                            {peopleList}
                          </div>
                        </>
                      ) : (
                        <div className="hm-office__main">
                          {series ? (
                            <p className="hm-office__nobudget">אין נתוני תקציב למשרד בשנות הממשלה הזו.</p>
                          ) : null}
                          {peopleList}
                        </div>
                      )}
                    </div>
                    {series ? <OfficeIndicators indicators={indicators} dashboardHref={series.href} /> : null}
                  </>
                )}
              </>
            ) : null}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
