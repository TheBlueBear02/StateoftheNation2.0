import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { HomeSeries } from '../components/home/homeIndexes'
import { hasIndexPage, indexDescription, officeDescription, parseIndexId } from './indexPageMeta.ts'

const accidents: HomeSeries = {
  key: 12, officeId: 294, indexId: 12, office: 'משרד התחבורה', name: 'תאונות דרכים', title: 'מספר תאונות הדרכים', kind: 'bar',
  source: 'https://www.cbs.gov.il/he/x', display: { unit: '', divisor: 1, decimals: 0 }, values: [7000, 7460, 6739],
  labels: ['2023', '2024', '2025'], dates: ['2023-01-01', '2024-01-01', '2025-01-01'], points: [], monthly: false, frequency: 'year', href: '/',
}

test('budget lines have no page of their own', () => {
  assert.equal(hasIndexPage('תקציב'), false)
  assert.equal(hasIndexPage('תקציב המדינה'), false)
  assert.equal(hasIndexPage('תאונות דרכים'), true)
})

test('only whole positive ids are read from the address', () => {
  assert.equal(parseIndexId('12'), 12)
  for (const bad of ['0', '-1', '1.5', '01', 'abc', '']) assert.equal(parseIndexId(bad), null)
})

test('the description states the latest value, the change and the source', () => {
  assert.equal(
    indexDescription(accidents),
    'תאונות דרכים ב2025: 6,739. ירידה של 9.7% לעומת 2024. גרף מ2023 והממוצע בתקופת כל שר. מקור: הלמ״ס.',
  )
})

test('an office page names a few of its indexes', () => {
  assert.equal(officeDescription('משרד א', []), 'משרד א: שרים, סגני שרים ותקציב בממשלת ישראל.')
  assert.equal(officeDescription('משרד א', ['א', 'ב']), 'משרד א: שרים, סגני שרים, תקציב ומדדי המשרד: א, ב.')
  assert.match(officeDescription('משרד א', ['א', 'ב', 'ג', 'ד']), /א, ב, ג ועוד\.$/)
})
