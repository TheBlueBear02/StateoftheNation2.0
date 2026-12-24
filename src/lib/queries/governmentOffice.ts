import { db, throwIfError } from './db'

export type GovernmentOfficeRecord = {
  officeId: number
  officeName: string
  governmentId: number
}

function officeDisplayName(
  categoryName: string | null | undefined,
  name: string | null | undefined,
): string {
  return categoryName?.trim() || name?.trim() || 'משרד ללא שם'
}

export function governmentOfficeKey(officeId: number): string {
  return `government-office:${officeId}`
}

/**
 * One ministry row and the government that last appointed people to it.
 * Resolves to null when the office or its appointments do not exist.
 */
export async function fetchGovernmentOffice(
  officeId: number,
): Promise<GovernmentOfficeRecord | null> {
  const client = db()
  const [officeResult, appointmentResult] = await Promise.all([
    client.from('offices').select('id, name, knesset_category_name').eq('id', officeId).maybeSingle(),
    client
      .from('minister_appointments')
      .select('government_id')
      .eq('office_id', officeId)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  throwIfError(officeResult.error)
  throwIfError(appointmentResult.error)

  const officeRow = officeResult.data
  const governmentId = appointmentResult.data?.government_id
  if (!officeRow || !governmentId) return null

  return {
    officeId,
    officeName: officeDisplayName(officeRow.knesset_category_name, officeRow.name),
    governmentId,
  }
}
