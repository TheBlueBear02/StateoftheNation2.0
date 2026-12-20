'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { GovernmentTermPeriod } from '../components/government/GovernmentTermPeriod'
import { HomeHeader } from '../components/home/HomeHeader'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { useGovernmentList } from '../hooks/useGovernmentList'
import { useGovernmentMinisters } from '../hooks/useGovernmentMinisters'
import { useGovernmentOffice } from '../hooks/useGovernmentOffice'
import { useOfficeBudgets } from '../hooks/useOfficeBudgets'
import {
  formatOfficeBudget,
  resolveOfficeBudget,
} from '../lib/governmentOfficeBudget'
import { nextGovernmentStart } from '../lib/governmentSnapshot'
import type { GovernmentAppointment } from '../lib/governmentStructure'
import { getInitials, resolveFactionColor, tintColor } from '../lib/hemicycle'
import '../components/home/home.css'
import '../components/government/government-home.css'

function PersonRow({ person }: { person: GovernmentAppointment }) {
  const color = resolveFactionColor(person.factionId, person.factionColor, person.factionName)
  const party = person.factionName?.trim() || 'ללא שיוך'
  return (
    <li className="hm-gov-of__person">
      {person.imageUrl ? (
        <img
          className="hm-gov-officepage__photo"
          src={person.imageUrl}
          alt=""
          loading="lazy"
        />
      ) : (
        <span
          className="hm-gov-officepage__photo hm-gov-officepage__photo--init"
          style={{ backgroundColor: tintColor(color, 0.16), color }}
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

export function GovernmentOfficePage({ officeId }: { officeId: number }) {
  const termLabel = useCurrentTermLabel()
  const { office, loading: officeLoading, error: officeError, missing } = useGovernmentOffice(officeId)
  const { governments, loading: listLoading, error: listError } = useGovernmentList()

  const government = useMemo(
    () => governments.find((item) => item.id === office?.governmentId) ?? null,
    [governments, office?.governmentId],
  )

  const {
    officeGroups,
    loading: ministersLoading,
    error: ministersError,
  } = useGovernmentMinisters(
    government,
    government ? nextGovernmentStart(governments, government.governmentNumber) : null,
  )

  const officeIds = useMemo(() => (office ? [office.officeId] : []), [office])
  const {
    byOfficeId,
    byOfficeName,
    loading: budgetsLoading,
    error: budgetsError,
  } = useOfficeBudgets(officeIds)

  const group = useMemo(() => {
    if (!office) return null
    return (
      officeGroups.find((item) => item.officeId === office.officeId) ??
      officeGroups.find((item) => item.officeName === office.officeName) ??
      null
    )
  }, [office, officeGroups])

  const budget = office
    ? resolveOfficeBudget(office.officeId, office.officeName, byOfficeId, byOfficeName)
    : null
  const budgetLabel = budget ? formatOfficeBudget(budget.latestValue) : null

  const pageLoading =
    officeLoading || listLoading || (government != null && ministersLoading) || budgetsLoading
  const pageError = officeError || listError || ministersError || budgetsError
  const notFound = !pageLoading && !pageError && (missing || (office != null && government == null && !listLoading))

  return (
    <div className="hm hm-gov-page" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <section className="hm-gov-officepage">
          <div className="hm-wrap">
            <PageBreadcrumb
              items={[
                { label: 'הממשלה', to: '/government' },
                { label: office?.officeName ?? 'משרד' },
              ]}
            />

            {pageError ? (
              <p className="hm-gov-hero__error" role="alert">
                לא ניתן לטעון את נתוני המשרד
              </p>
            ) : null}

            {notFound ? (
              <p className="hm-gov-officepage__missing">המשרד לא נמצא</p>
            ) : null}

            {!pageError && !notFound ? (
              <>
                <header className="hm-gov-officepage__head">
                  <div>
                    <h1 className="hm-gov-officepage__title">
                      {office?.officeName ?? 'משרד'}
                    </h1>
                    {government ? (
                      <p className="hm-gov-officepage__gov">
                        <Link href="/government">הממשלה ה־{government.governmentNumber}</Link>
                      </p>
                    ) : null}
                  </div>
                  <GovernmentTermPeriod government={government} />
                </header>

                {pageLoading && !group ? (
                  <div className="hm-gov-officepage__skel" aria-hidden="true" />
                ) : (
                  <>
                    {budgetLabel && budget ? (
                      <p className="hm-gov-officepage__budget">
                        <bdi>{budgetLabel.value}</bdi>
                        <small>{budgetLabel.unit}</small>
                        <time>{budget.period}</time>
                      </p>
                    ) : null}

                    {budget ? (
                      <Link className="hm-gov-officepage__dash" href={budget.href}>
                        למדדי המשרד
                      </Link>
                    ) : null}

                    <section className="hm-gov-officepage__block" aria-labelledby="hm-gov-office-ministers">
                      <h2 id="hm-gov-office-ministers">שרים</h2>
                      {group && group.ministers.length > 0 ? (
                        <ul className="hm-gov-of__people">
                          {group.ministers.map((person) => (
                            <PersonRow key={`${person.personId}-${person.roleTitle}`} person={person} />
                          ))}
                        </ul>
                      ) : (
                        <p className="hm-gov-of__detail-empty">אין שרים רשומים למשרד זה</p>
                      )}
                    </section>

                    {group && group.deputies.length > 0 ? (
                      <section className="hm-gov-officepage__block" aria-labelledby="hm-gov-office-deputies">
                        <h2 id="hm-gov-office-deputies">סגני שרים</h2>
                        <ul className="hm-gov-of__people">
                          {group.deputies.map((person) => (
                            <PersonRow key={`${person.personId}-${person.roleTitle}`} person={person} />
                          ))}
                        </ul>
                      </section>
                    ) : null}
                  </>
                )}
              </>
            ) : null}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
