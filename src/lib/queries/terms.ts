import type {
  GovernmentOption,
  GovernmentRow,
  KnessetOption,
  KnessetRow,
} from '../dbTypes'
import { db, throwIfError } from './db'

export const knessetsKey = 'knessets'
export const governmentsKey = 'governments'

function normalizeKnesset(row: KnessetRow): KnessetOption {
  return {
    id: row.id,
    knessetNumber: row.knesset_number,
    knessetName: row.knesset_name,
    startDate: row.start_date,
    endDate: row.end_date,
    isActive: row.is_active,
  }
}

function normalizeGovernment(row: GovernmentRow): GovernmentOption {
  return {
    id: row.id,
    governmentNumber: row.government_number,
    knessetId: row.knesset_id,
    startDate: row.start_date,
    endDate: row.end_date,
    isActive: row.is_active,
  }
}

/** All Knesset terms, newest first. */
export async function fetchKnessets(): Promise<KnessetOption[]> {
  const { data, error } = await db()
    .from('knessets')
    .select('id, knesset_number, knesset_name, start_date, end_date, is_active')
    .order('knesset_number', { ascending: false })
  throwIfError(error)
  return ((data ?? []) as KnessetRow[]).map(normalizeKnesset)
}

/** All governments, newest first. */
export async function fetchGovernments(): Promise<GovernmentOption[]> {
  const { data, error } = await db()
    .from('governments')
    .select('id, government_number, knesset_id, start_date, end_date, is_active')
    .order('government_number', { ascending: false })
  throwIfError(error)
  return ((data ?? []) as GovernmentRow[]).map(normalizeGovernment)
}

export function findActive<T extends { isActive: boolean }>(items: readonly T[]): T | null {
  return items.find((item) => item.isActive) ?? null
}
