import { useMemo } from 'react'
import {
  buildGovernmentOfficeGroups,
  buildGovernmentPyramidTiers,
  type GovernmentAppointment,
  type GovernmentOfficeGroup,
  type GovernmentPyramidTier,
} from '../lib/governmentStructure'
import type { GovernmentOption } from '../lib/dbTypes'
import {
  fetchGovernmentMinisters,
  governmentMinistersKey,
} from '../lib/queries/governmentMinisters'
import { useQuery } from './useQuery'

export type UseGovernmentMinistersResult = {
  appointments: GovernmentAppointment[]
  pyramidTiers: GovernmentPyramidTier[]
  officeGroups: GovernmentOfficeGroup[]
  ministerAndDeputyCount: number
  officeCount: number
  loading: boolean
  error: string | null
}

const NO_APPOINTMENTS: GovernmentAppointment[] = []

export function useGovernmentMinisters(
  government: GovernmentOption | null,
  nextStartDate: string | null = null,
): UseGovernmentMinistersResult {
  const { data, loading, error } = useQuery(
    government ? governmentMinistersKey(government, nextStartDate) : null,
    () => fetchGovernmentMinisters(government!, nextStartDate),
  )
  const appointments = data ?? NO_APPOINTMENTS

  const pyramidTiers = useMemo(
    () => buildGovernmentPyramidTiers(appointments),
    [appointments],
  )
  const officeGroups = useMemo(
    () => buildGovernmentOfficeGroups(appointments),
    [appointments],
  )
  const ministerAndDeputyCount = useMemo(
    () => new Set(appointments.map((appointment) => appointment.personId)).size,
    [appointments],
  )

  return {
    appointments,
    pyramidTiers,
    officeGroups,
    ministerAndDeputyCount,
    officeCount: officeGroups.length,
    loading,
    error,
  }
}
