import type { OfficeKpiCoverageIndex } from '../../../lib/officeKpiPipeline'

/**
 * How new values of an index reach the site:
 * auto   – the nightly pipeline finds and publishes them (a new file layout is approved once);
 * review – the pipeline finds them, every value waits for approval (PDF + LLM);
 * manual – someone types them: no working adapter, not in the registry, or a hand-kept file.
 */
export type Automation = 'auto' | 'review' | 'manual'

export function automationOf(reg: OfficeKpiCoverageIndex['registry']): Automation {
  // `curated` counts as automated in the registry, but its numbers are typed into curated_series.yaml.
  if (!reg || !reg.automated || reg.adapterFamily === 'curated') return 'manual'
  return reg.tier === 'C' ? 'review' : 'auto'
}

/** Full names: legend, filter, side panel. */
export const AUTOMATION_HE: Record<Automation, string> = {
  auto: 'אוטומטי',
  review: 'אוטומטי, באישור',
  manual: 'לא אוטומטי',
}

/** Table rows: the half circle alone marks `review`. */
export const AUTOMATION_ROW_HE: Record<Automation, string> = { ...AUTOMATION_HE, review: 'אוטומטי' }

export const AUTOMATION_HINT_HE: Record<Automation, string> = {
  auto: 'הצינור מוצא ערכים חדשים ומפרסם אותם לבד. ערך חריג, או קובץ במבנה חדש, מחכה לאישור',
  review: 'הצינור מוצא ערכים חדשים, וכל ערך מחכה לאישור שלך',
  manual: 'הצינור עוד לא מביא ערכים חדשים לבד, צריך לעדכן ידנית',
}
