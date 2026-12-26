import { buildHomeSeries, type HomeSeries } from '../home/homeIndexes'
import type { OfficeDashboardIndex, OfficeDashboardOffice } from '../../lib/fetchOfficeDashboard'
import { UNIT_BY_INDEX } from '../../lib/queries/officeIndicators'
import { MAX_CARD_BARS } from './shareCardModel'

/**
 * An index's series as the government dashboard shows it (its unit and decimals included), for the
 * share card render page and the social drafter, so a post's text and its card match the site.
 */
export function siteSeries(office: OfficeDashboardOffice, index: OfficeDashboardIndex): HomeSeries {
  // Long monthly bar series stay bars, as on the dashboard (the home page turns them into lines).
  const series = buildHomeSeries({ office, index }, MAX_CARD_BARS)
  const unit = UNIT_BY_INDEX[index.id]
  if (unit) series.display = { ...series.display, ...unit }
  return series
}
