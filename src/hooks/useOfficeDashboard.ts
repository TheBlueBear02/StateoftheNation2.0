'use client'

import type {
  OfficeDashboardMinisterEra,
  OfficeDashboardOffice,
} from '../lib/fetchOfficeDashboard'
import type { HotOfficeIndexSlide } from '../lib/hotOfficeIndexes'
import {
  fetchHomeHotSlides,
  fetchOfficeDashboardData,
  homeHotSlidesKey,
  officeDashboardKey,
} from '../lib/queries/officeDashboard'
import { useQuery } from './useQuery'

export type UseOfficeDashboardResult = {
  offices: OfficeDashboardOffice[]
  primeMinisterHistory: OfficeDashboardMinisterEra[]
  loading: boolean
  error: string | null
}

const NO_OFFICES: OfficeDashboardOffice[] = []
const NO_ERAS: OfficeDashboardMinisterEra[] = []
const NO_SLIDES: HotOfficeIndexSlide[] = []

export function useOfficeDashboard(): UseOfficeDashboardResult {
  const { data, loading, error } = useQuery(officeDashboardKey, fetchOfficeDashboardData)
  return {
    offices: data?.offices ?? NO_OFFICES,
    primeMinisterHistory: data?.primeMinisterHistory ?? NO_ERAS,
    loading,
    error,
  }
}

/** The homepage's curated index slides (a small slice of the dashboard data). */
export function useHomeHotSlides(): { slides: HotOfficeIndexSlide[]; loading: boolean } {
  const { data, loading } = useQuery(homeHotSlidesKey, fetchHomeHotSlides)
  return { slides: data ?? NO_SLIDES, loading }
}
