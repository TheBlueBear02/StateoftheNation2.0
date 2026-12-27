/**
 * Server-side loaders for the redesigned public pages.
 *
 * Each loader runs the same fetchers and cache keys the page's hooks use, and returns the
 * results for <HydrateQueries>. The page then renders with data on the server (in the HTML)
 * and the browser skips those requests. A failed query is left out, and the hook fetches
 * it in the browser as before, so a database hiccup never breaks the page.
 *
 * Pages using these set `revalidate`, so this runs at most once per period, not per visitor.
 */
import type { GovernmentOption, KnessetOption } from '../dbTypes'
import { resolveOfficeBudget } from '../governmentOfficeBudget'
import { compositionSnapshotDate, nextGovernmentStart } from '../governmentSnapshot'
import type { DehydratedQuery } from '../queryCache'
import { dataFreshnessKey, fetchLastSync } from './dataFreshness'
import { fetchGovernmentHistory, governmentHistoryKey } from './governmentHistory'
import { fetchGovernmentMinisters, governmentMinistersKey } from './governmentMinisters'
import { fetchGovernmentOffice, governmentOfficeKey } from './governmentOffice'
import { fetchKnessetCommittees, knessetCommitteesKey } from './knessetCommittees'
import { fetchKnessetMembers, knessetMembersKey } from './knessetMembers'
import { fetchOfficeBudgets, officeBudgetsKey } from './officeBudgets'
import {
  fetchHomeHotSlides,
  fetchOfficeDashboardData,
  homeHotSlidesKey,
  officeDashboardKey,
} from './officeDashboard'
import { fetchOfficeIndicators, officeIndicatorsKey } from './officeIndicators'
import { fetchOfficeMinisterTimeline, officeMinisterTimelineKey } from './officeMinisterTimeline'
import { fetchOfficeTermPeople, officeTermPeopleKey } from './officeTermPeople'
import { fetchSiteUpdates, siteUpdatesKey } from './siteUpdates'
import { fetchGovernments, fetchKnessets, findActive, governmentsKey, knessetsKey } from './terms'

/** Collects prefetched queries; failures are logged and skipped. */
class Prefetcher {
  readonly queries: DehydratedQuery[] = []

  async run<T>(key: string, fetcher: () => Promise<T>): Promise<T | null> {
    try {
      const data = await fetcher()
      this.queries.push({ key, data, updatedAt: Date.now() })
      return data
    } catch (error) {
      // `fetch failed` hides the network reason in `cause` (DNS, TLS, timeout...).
      const cause = error instanceof Error && error.cause ? error.cause : ''
      console.error(`[prefetch] ${key} failed; the browser will load it instead.`, error, cause)
      return null
    }
  }

  /** Knesset terms and governments: every redesigned page needs them (header line). */
  async terms(): Promise<{ knessets: KnessetOption[]; governments: GovernmentOption[] }> {
    const [knessets, governments] = await Promise.all([
      this.run(knessetsKey, fetchKnessets),
      this.run(governmentsKey, fetchGovernments),
    ])
    return { knessets: knessets ?? [], governments: governments ?? [] }
  }
}

/** Last day that counts for a government (as the office page computes it); null while serving. */
function termEndFor(government: GovernmentOption, nextStart: string | null): string | null {
  return government.endDate ? compositionSnapshotDate(government.endDate, nextStart) : null
}

export async function prefetchHomePage(): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  const [{ knessets, governments }] = await Promise.all([
    p.terms(),
    p.run(siteUpdatesKey, fetchSiteUpdates),
    p.run(homeHotSlidesKey, fetchHomeHotSlides),
  ])
  const knesset = findActive(knessets)
  const government = findActive(governments)
  await Promise.all([
    knesset && p.run(knessetMembersKey(knesset), () => fetchKnessetMembers(knesset)),
    knesset && p.run(knessetCommitteesKey(knesset.id), () => fetchKnessetCommittees(knesset.id)),
    government &&
      p.run(governmentMinistersKey(government), () => fetchGovernmentMinisters(government)),
  ])
  return p.queries
}

/** Default view: the current Knesset, plus the ministers used to infer its coalition. */
export async function prefetchKnessetPage(): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  const { knessets, governments } = await p.terms()
  const knesset = knessets.find((term) => term.isActive) ?? knessets[0] ?? null
  const government = findActive(governments)
  await Promise.all([
    p.run(dataFreshnessKey('knesset'), () => fetchLastSync('knesset')),
    knesset && p.run(knessetMembersKey(knesset), () => fetchKnessetMembers(knesset)),
    knesset?.isActive &&
      government &&
      p.run(governmentMinistersKey(government), () => fetchGovernmentMinisters(government)),
  ])
  return p.queries
}

/** Default view: the current government, its office budgets, and the all-governments chart. */
export async function prefetchGovernmentPage(): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  const [{ governments }] = await Promise.all([
    p.terms(),
    p.run(governmentHistoryKey, fetchGovernmentHistory),
    p.run(officeBudgetsKey, fetchOfficeBudgets),
  ])
  const government = findActive(governments) ?? governments[0] ?? null
  if (government) {
    const nextStart = nextGovernmentStart(governments, government.governmentNumber)
    await p.run(governmentMinistersKey(government, nextStart), () =>
      fetchGovernmentMinisters(government, nextStart),
    )
  }
  return p.queries
}

/** Only what the header needs, for pages that get their own data as props. */
export async function prefetchTerms(): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  await p.terms()
  return p.queries
}

export async function prefetchDashboardPage(): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  const [{ governments }] = await Promise.all([
    p.terms(),
    p.run(officeDashboardKey, fetchOfficeDashboardData),
  ])
  const government = findActive(governments)
  if (government) {
    await p.run(governmentMinistersKey(government), () => fetchGovernmentMinisters(government))
  }
  return p.queries
}

export async function prefetchOfficePage(officeId: number): Promise<DehydratedQuery[]> {
  const p = new Prefetcher()
  const [{ governments }, office, budgets] = await Promise.all([
    p.terms(),
    p.run(governmentOfficeKey(officeId), () => fetchGovernmentOffice(officeId)),
    p.run(officeBudgetsKey, fetchOfficeBudgets),
  ])
  if (!office) return p.queries

  const government = governments.find((item) => item.id === office.governmentId) ?? null
  const nextStart = government
    ? nextGovernmentStart(governments, government.governmentNumber)
    : null
  const series = budgets
    ? resolveOfficeBudget(office.officeId, office.officeName, budgets.byOfficeId, budgets.byOfficeName)
    : null

  await Promise.all([
    p.run(officeMinisterTimelineKey(office.officeId, office.officeName), () =>
      fetchOfficeMinisterTimeline(office.officeId, office.officeName),
    ),
    government &&
      p.run(governmentMinistersKey(government, nextStart), () =>
        fetchGovernmentMinisters(government, nextStart),
      ),
    government &&
      p.run(officeTermPeopleKey(office.officeId, government, nextStart), () =>
        fetchOfficeTermPeople(office.officeId, government, nextStart),
      ),
    government &&
      series &&
      p.run(officeIndicatorsKey(series.officeId, government.startDate, termEndFor(government, nextStart)), () =>
        fetchOfficeIndicators(series.officeId, government.startDate, termEndFor(government, nextStart)),
      ),
  ])
  return p.queries
}
