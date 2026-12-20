'use client'

import { useEffect, useMemo, useState } from 'react'
import { GovernmentLeadPanel } from '../components/government/GovernmentLeadPanel'
import { GovernmentTermPeriod } from '../components/government/GovernmentTermPeriod'
import { GovernmentStatsPanel } from '../components/government/GovernmentStatsPanel'
import { GovernmentTitlePicker } from '../components/government/GovernmentTitlePicker'
import { OfficeBlocks } from '../components/government/OfficeBlocks'
import { OfficeTreemapBoard } from '../components/government/OfficeTreemapBoard'
import { HomeHeader } from '../components/home/HomeHeader'
import { usePeopleGender } from '../components/home/usePeopleGender'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useGovernmentList } from '../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../hooks/useGovernmentMinisters'
import { useOfficeBudgets } from '../hooks/useOfficeBudgets'
import { budgetsForYear, budgetYearForTerm } from '../lib/governmentOfficeBudget'
import { buildGovSummary } from '../lib/homeGovernment'
import type { GovernmentOption } from '../lib/supabase'
import '../components/home/home.css'
import '../components/government/government-home.css'

export function GovernmentPage() {
  const termLabel = useCurrentTermLabel()
  const { governments, loading: listLoading, error: listError } = useGovernmentList()
  const [selectedGovernment, setSelectedGovernment] = useState<GovernmentOption | null>(null)
  const [memberIndex, setMemberIndex] = useState(0)

  useEffect(() => {
    if (selectedGovernment || governments.length === 0) return
    const defaultGovernment =
      governments.find((government) => government.isActive) ?? governments[0] ?? null
    setSelectedGovernment(defaultGovernment)
  }, [governments, selectedGovernment])

  useEffect(() => {
    setMemberIndex(0)
  }, [selectedGovernment?.id])

  const {
    appointments,
    officeGroups,
    officeCount,
    loading: ministersLoading,
    error: ministersError,
  } = useGovernmentMinisters(selectedGovernment)

  const officeIds = useMemo(
    () =>
      [
        ...new Set(
          officeGroups.map((g) => g.officeId).filter((id): id is number => id != null),
        ),
      ],
    [officeGroups],
  )

  const {
    byOfficeId,
    byOfficeName,
    loading: budgetsLoading,
    error: budgetsError,
  } = useOfficeBudgets(officeIds)

  const termStart = selectedGovernment?.startDate ?? null
  const termEnd = selectedGovernment?.endDate ?? null
  const budgetYear = useMemo(
    () => budgetYearForTerm(byOfficeId.values(), termStart, termEnd),
    [byOfficeId, termStart, termEnd],
  )
  const yearBudgetsById = useMemo(
    () => budgetsForYear(byOfficeId, budgetYear),
    [byOfficeId, budgetYear],
  )
  const yearBudgetsByName = useMemo(
    () => budgetsForYear(byOfficeName, budgetYear),
    [byOfficeName, budgetYear],
  )

  const govPersonIds = useMemo(
    () => [...new Set(appointments.map((a) => a.personId))],
    [appointments],
  )
  const genders = usePeopleGender(govPersonIds)
  const govSummary = useMemo(
    () => buildGovSummary(appointments, genders),
    [appointments, genders],
  )
  const shownMember = useMemo(() => {
    const { members } = govSummary
    if (members.length === 0) return null
    return members[memberIndex % members.length] ?? null
  }, [govSummary, memberIndex])

  const pageLoading = listLoading || ministersLoading
  const pageError = listError || ministersError || budgetsError
  const empty = !pageLoading && govSummary.total === 0

  return (
    <div className="hm hm-gov-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <section className="hm-gov-hero" aria-labelledby="government-title">
          <div className="hm-gv-deco" aria-hidden="true" />
          <div className="hm-wrap">
            <header className="hm-gov-hero__head">
              <div className="hm-gov-hero__title-row">
                <GovernmentTitlePicker
                  id="government-title"
                  governments={governments}
                  selected={selectedGovernment}
                  onSelect={setSelectedGovernment}
                  disabled={listLoading}
                />
                <GovernmentTermPeriod government={selectedGovernment} />
              </div>
              <p className="hm-gov-hero__sub">משרדי הממשלה, שרים וסגני שרים לפי המצב בסיום כהונתה</p>
            </header>

            {pageError ? (
              <p className="hm-gov-hero__error" role="alert">
                לא ניתן לטעון את נתוני הממשלה
              </p>
            ) : null}

            {!pageError && !empty ? (
              <div className={pageLoading ? 'hm-gov-stats-wrap is-loading' : 'hm-gov-stats-wrap'}>
                <div className="hm-gov-stats">
                  <GovernmentStatsPanel
                    officeCount={officeCount}
                    summary={govSummary}
                    partyLabels="legend"
                    activePersonId={shownMember?.personId ?? null}
                    onSelectMember={setMemberIndex}
                  />
                </div>
                <GovernmentLeadPanel member={shownMember} loading={pageLoading} />
              </div>
            ) : null}
          </div>
        </section>

        {!pageError && !empty ? (
          <section className="hm-gov-board">
            <div className="hm-wrap">
              <OfficeBlocks officeGroups={officeGroups} loading={pageLoading} />
              <OfficeTreemapBoard
                officeGroups={officeGroups}
                governmentNumber={selectedGovernment?.governmentNumber ?? null}
                budgetYear={budgetYear}
                budgetsByOfficeId={yearBudgetsById}
                budgetsByOfficeName={yearBudgetsByName}
                loading={pageLoading || budgetsLoading}
              />
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  )
}