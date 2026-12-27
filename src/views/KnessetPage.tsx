'use client'

import { useEffect, useMemo, useState } from 'react'
import { FactionList } from '../components/knesset/FactionList'
import { DataFreshness } from '../components/DataFreshness'
import { KnessetTitlePicker } from '../components/knesset/KnessetTitlePicker'
import { HomeHeader } from '../components/home/HomeHeader'
import { KnessetSeats } from '../components/home/KnessetSeats'
import { useGovernmentList } from '../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../hooks/useGovernmentMinisters'
import { buildSeatParties } from '../lib/homeKnesset'
import { SiteFooter } from '../components/SiteFooter'
import { MEMBER_SORT_OPTIONS, type MemberSortMode } from '../lib/memberSort'
import { formatGovernmentDate } from '../lib/governmentTermFormat'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useKnessetMembers } from '../hooks/useKnessetMembers'
import { formatKnessetMembersTitle, useKnessetList } from '../hooks/useKnessetList'
import type { KnessetOption } from '../lib/dbTypes'
import '../components/home/home.css'
import '../components/government/government-home.css'
import './KnessetPage.css'

/** "תקופת כהונה" line next to the title, same look as the government page. */
function KnessetTermPeriod({ term }: { term: KnessetOption | null }) {
  if (!term) return null
  const start = formatGovernmentDate(term.startDate)
  const end = term.endDate ? formatGovernmentDate(term.endDate) : 'היום'

  return (
    <p className="hm-gov-hero__period">
      <span className="hm-gov-hero__period-l">תקופת כהונה</span>
      <span className="hm-gov-hero__dates">
        <time dateTime={term.startDate ?? undefined}>{start}</time>
        <span className="hm-gov-hero__dates-sep" aria-hidden="true">
          עד
        </span>
        <time dateTime={term.endDate ?? undefined}>{end}</time>
      </span>
    </p>
  )
}

export function KnessetPage() {
  const termLabel = useCurrentTermLabel()
  const { knessets, loading: listLoading } = useKnessetList()
  const [pickedKnesset, setSelectedKnesset] = useState<KnessetOption | null>(null)
  const [sortMode, setSortMode] = useState<MemberSortMode>('parties')
  // Until the visitor picks a term, show the current one (derived, so it is in the first render).
  const selectedKnesset =
    pickedKnesset ?? knessets.find((term) => term.isActive) ?? knessets[0] ?? null

  const { members, factionGroups, hasCoalitionData, loading, error } =
    useKnessetMembers(selectedKnesset)

  // Seat charts (same as the homepage). When the term has no stored coalition,
  // the homepage infers it from the active government's ministers; that is only
  // right for the current Knesset, so older terms get no fallback.
  const { governments } = useGovernmentList()
  const activeGovernment = useMemo(
    () => governments.find((g) => g.isActive) ?? null,
    [governments],
  )
  const { appointments } = useGovernmentMinisters(
    selectedKnesset?.isActive ? activeGovernment : null,
  )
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

  const sortOptions = useMemo(
    () =>
      hasCoalitionData
        ? MEMBER_SORT_OPTIONS
        : MEMBER_SORT_OPTIONS.filter((option) => option.value !== 'bloc'),
    [hasCoalitionData],
  )

  useEffect(() => {
    if (!hasCoalitionData && sortMode === 'bloc') {
      setSortMode('parties')
    }
  }, [hasCoalitionData, sortMode])

  const pageLoading = listLoading || loading
  const membersTitle = selectedKnesset
    ? formatKnessetMembersTitle(selectedKnesset)
    : 'חברי הכנסת'

  return (
    <div className="hm hm-gov-page knesset-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <section className="hm-gov-hero" aria-labelledby="knesset-title">
          <div className="hm-gv-deco" aria-hidden="true" />
          <div className="hm-wrap">
            <header className="hm-gov-hero__head">
              <div className="hm-gov-hero__title-row">
                <KnessetTitlePicker
                  id="knesset-title"
                  knessets={knessets}
                  selected={selectedKnesset}
                  onSelect={setSelectedKnesset}
                  disabled={listLoading}
                />
                <KnessetTermPeriod term={selectedKnesset} />
              </div>
              {selectedKnesset?.isActive ? <DataFreshness pipeline="knesset" /> : null}
            </header>
          </div>
        </section>

        {!error ? (
          <KnessetSeats
            key={selectedKnesset?.id ?? 'none'}
            knessetNumber={selectedKnesset?.knessetNumber ?? null}
            parties={parties}
            source={source}
            loading={pageLoading}
            showHeading={false}
          />
        ) : null}

        <section className="hm-gov-board" aria-label={membersTitle}>
          <div className="hm-wrap">
            {error ? (
              <p className="hm-gov-hero__error" role="alert">
                לא ניתן לטעון את נתוני הכנסת
              </p>
            ) : (
              <div className="knesset-page__factions">
                <div className="knesset-page__factions-header">
                  <h2 className="knesset-page__factions-title">{membersTitle}</h2>

                  <label className="knesset-page__sort">
                    <span className="knesset-page__sort-label">מיון:</span>
                    <select
                      className="knesset-page__sort-select"
                      value={sortMode}
                      onChange={(event) =>
                        setSortMode(event.target.value as MemberSortMode)
                      }
                      aria-label="מיון רשימת חברי הכנסת"
                    >
                      {sortOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <FactionList
                  key={selectedKnesset?.id ?? 'none'}
                  factionGroups={factionGroups}
                  members={members}
                  sortMode={sortMode}
                  loading={pageLoading}
                />
              </div>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
