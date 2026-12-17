import type { OfficeKpiDocument } from '../../../lib/officeKpiPipeline'

/**
 * Which stored file the nightly pipeline reads, mirroring adapters/document.py:
 * yearly docs use the newest uploaded edition unless a newer edition came from
 * the web; otherwise (and for monthly docs, one file per month) the newest file.
 * `docs` is newest first.
 */
export function fileInUse(
  docs: OfficeKpiDocument[],
  frequency: string | null,
  readsUploads: boolean,
): number | null {
  if (docs.length === 0) return null
  if (!readsUploads || frequency === 'monthly') return docs[0]!.id
  const year = (d: OfficeKpiDocument) => (/^20\d{2}$/.test(d.edition ?? '') ? d.edition! : null)
  let best: OfficeKpiDocument | null = null
  for (const d of docs) {
    if (!d.uploaded || !year(d)) continue
    if (!best || year(d)! > year(best)!) best = d
  }
  if (best && !docs.some((d) => !d.uploaded && (d.edition ?? '').slice(0, 4) > best!.edition!)) return best.id
  return docs[0]!.id
}
