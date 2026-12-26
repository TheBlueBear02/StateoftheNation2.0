/** Which public source link an index gets when a pipeline value is approved. */

export type SourceLinkCandidate = {
  method: string
  source_url: string | null
  evidence: Record<string, unknown> | null
}

/** What happened to the index's public link after an approval. */
export type SourceLinkResult = 'updated' | 'unchanged' | 'older' | 'none' | 'failed'

/** A normalized http(s) link, or null for anything the public site can't open. */
export function publicLink(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * API endpoints return raw JSON and don't change per edition, so they never replace the link.
 * Monthly table reports (pdf_table) publish on their own after the first approval, so their
 * link stays on the publisher's page that lists every month.
 */
export function canReplaceSource(c: SourceLinkCandidate): boolean {
  if (c.evidence?.extractor === 'pdf_table') return false
  return !c.method.startsWith('api') || typeof c.evidence?.curated_series === 'string'
}

/** The stored document a candidate was read from (kpi_documents.id). */
export function candidateDocumentId(c: SourceLinkCandidate): number | null {
  const id = Number(c.evidence?.document_id)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Link entered with the document first, then the address the pipeline downloaded from. */
export function candidateLink(c: SourceLinkCandidate, documentLink: string | null | undefined): string | null {
  if (!canReplaceSource(c)) return null
  return publicLink(documentLink) ?? publicLink(c.source_url)
}

/** Only the newest data point moves the link, so backfilling an old year can't roll it back. */
export function isNewestPoint(recordedAt: string, newestOnSite: string | null): boolean {
  return !newestOnSite || recordedAt.slice(0, 10) >= newestOnSite.slice(0, 10)
}
