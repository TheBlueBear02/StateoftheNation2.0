import { db, throwIfError } from './db'

export type SiteUpdateRow = {
  id: number
  event_type: string
  headline: string
  href: string
  occurred_at: string
}

/** Read more than the strip shows, since repeated headlines are collapsed. */
const FETCH_COUNT = 100

export const siteUpdatesKey = 'site-updates'

/** Newest pipeline-generated updates for the homepage news strip. */
export async function fetchSiteUpdates(): Promise<SiteUpdateRow[]> {
  const { data, error } = await db()
    .from('site_updates')
    .select('id, event_type, headline, href, occurred_at')
    .order('occurred_at', { ascending: false })
    .limit(FETCH_COUNT)
  throwIfError(error)
  return (data ?? []) as SiteUpdateRow[]
}
