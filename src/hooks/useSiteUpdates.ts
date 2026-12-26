import { useMemo } from 'react'
import { isLegacyDesignHref } from '../lib/legacyRoutes'
import { collapseRepeatedUpdates } from '../lib/siteUpdateDedupe'
import {
  fetchSiteUpdates,
  siteUpdatesKey,
  type SiteUpdateRow,
} from '../lib/queries/siteUpdates'
import { useQuery } from './useQuery'

export type { SiteUpdateRow }

const TARGET_COUNT = 10
const JERUSALEM_TZ = 'Asia/Jerusalem'

export type NewsStripItem = {
  key: string
  headline: string
  href: string
  /** Jerusalem local stamp like `15:00` (today) or `31.7` (other days) */
  whenLabel: string | null
}

/** Format `occurred_at` in Asia/Jerusalem: `HH:mm` today, else `D.M` (no time). */
export function formatSiteUpdateWhen(occurredAt: string): string | null {
  const date = new Date(occurredAt)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JERUSALEM_TZ,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)

  const nowParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JERUSALEM_TZ,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(new Date())

  const get = (
    list: Intl.DateTimeFormatPart[],
    type: Intl.DateTimeFormatPartTypes,
  ) => list.find((part) => part.type === type)?.value

  const day = get(parts, 'day')
  const month = get(parts, 'month')
  const year = get(parts, 'year')
  const hour = get(parts, 'hour')
  const minute = get(parts, 'minute')
  if (!day || !month || !year || !hour || !minute) {
    return null
  }

  const isToday =
    day === get(nowParts, 'day') &&
    month === get(nowParts, 'month') &&
    year === get(nowParts, 'year')

  if (isToday) {
    return `${hour}:${minute}`
  }

  return `${Number(day)}.${Number(month)}`
}

/**
 * Map DB rows to strip items (newest first, one per headline per day, capped at TARGET_COUNT).
 * Updates that link to a classic-design page (e.g. the polls pipeline's `/elections/polls`)
 * are left out, so the homepage never sends visitors to the old design.
 */
export function mapSiteUpdateItems(rows: SiteUpdateRow[]): NewsStripItem[] {
  const current = rows.filter((row) => !isLegacyDesignHref(row.href))
  return collapseRepeatedUpdates(current).slice(0, TARGET_COUNT).map((row) => ({
    key: `update-${row.id}`,
    headline: row.headline,
    href: row.href,
    whenLabel: formatSiteUpdateWhen(row.occurred_at),
  }))
}

export function useSiteUpdates() {
  const { data, loading, error, refetch } = useQuery(siteUpdatesKey, fetchSiteUpdates)
  const items = useMemo(() => mapSiteUpdateItems(data ?? []), [data])
  return { items, loading, error, refetch }
}
