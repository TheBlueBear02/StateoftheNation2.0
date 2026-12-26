import {
  fetchOfficeDashboard,
  type OfficeDashboardMinisterEra,
  type OfficeDashboardOffice,
} from '../fetchOfficeDashboard'
import { pickHotOfficeIndexes, type HotOfficeIndexSlide } from '../hotOfficeIndexes'

export type OfficeDashboardData = {
  offices: OfficeDashboardOffice[]
  primeMinisterHistory: OfficeDashboardMinisterEra[]
}

export const officeDashboardKey = 'office-dashboard'

/** Every shown office with its indexes, data points and minister eras. */
export async function fetchOfficeDashboardData(): Promise<OfficeDashboardData> {
  const result = await fetchOfficeDashboard()
  if (result.error) throw new Error(result.error)
  return { offices: result.offices, primeMinisterHistory: result.primeMinisterHistory }
}

export const homeHotSlidesKey = 'home-hot-slides'

/**
 * Just the homepage's curated indexes. Each slide keeps its office's name, id and minister
 * eras but not the office's other indexes, so the homepage payload stays small.
 */
export async function fetchHomeHotSlides(): Promise<HotOfficeIndexSlide[]> {
  const { offices } = await fetchOfficeDashboardData()
  return pickHotOfficeIndexes(offices)
    .filter((slide) => slide.index.points.length > 0)
    .map((slide) => ({
      office: { ...slide.office, indexes: [], kpis: [], policies: [] },
      index: slide.index,
    }))
}
