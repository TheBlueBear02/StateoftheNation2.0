/** Texts and links of the index pages (/government/indexes/<id>). Pure, so `node --test` can run it. */

import { cardChange, sourceName, titleWithPeriod } from '../components/share/shareCardModel.ts'
import type { HomeSeries } from '../components/home/homeIndexes'
import { period, valueText } from './socialDrafts.ts'

/** Budget lines are shown on the office pages, not on a page of their own. */
export function hasIndexPage(name: string): boolean {
  return !name.trim().startsWith('תקציב')
}

export function indexPageHref(indexId: number): string {
  return `/government/indexes/${indexId}`
}

/** A positive whole number from the address, else null. */
export function parseIndexId(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : null
}

/** Search description: the latest value with its period, the change, and what else is on the page. */
export function indexDescription(series: HomeSeries): string {
  const last = series.values.length - 1
  const when = period(series, last)
  const change = cardChange(series)
  const source = sourceName(series.source)
  return [
    `${titleWithPeriod(series.name, when)}: ${valueText(series, series.values[last]!)}.`,
    change ? `${change.text}.` : null,
    `גרף מ${period(series, 0)} והממוצע בתקופת כל שר.`,
    source ? `מקור: ${source}.` : null,
  ]
    .filter(Boolean)
    .join(' ')
}

const MAX_NAMED = 3

/** Search description of an office page, naming a few of its indexes when it has any. */
export function officeDescription(office: string, indexNames: string[]): string {
  if (indexNames.length === 0) return `${office}: שרים, סגני שרים ותקציב בממשלת ישראל.`
  const named = indexNames.slice(0, MAX_NAMED)
  const more = indexNames.length > MAX_NAMED ? ' ועוד' : ''
  return `${office}: שרים, סגני שרים, תקציב ומדדי המשרד: ${named.join(', ')}${more}.`
}
