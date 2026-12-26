import { test } from 'node:test'
import assert from 'node:assert/strict'
import { candidateDocumentId, candidateLink, isNewestPoint, publicLink } from './officeKpiSourceLink.ts'

const doc = (source_url: string | null) => ({ method: 'llm', source_url, evidence: { document_id: 7 } })

test('a document the pipeline downloaded gives its own address', () => {
  assert.equal(candidateLink(doc('https://example.gov.il/2025.pdf'), null), 'https://example.gov.il/2025.pdf')
})

test('an upload gives the link entered with it, and nothing without one', () => {
  assert.equal(candidateDocumentId(doc('upload://a.pdf')), 7)
  assert.equal(candidateLink(doc('upload://a.pdf'), 'https://example.gov.il/2025'), 'https://example.gov.il/2025')
  assert.equal(candidateLink(doc('upload://a.pdf'), null), null)
})

test('API endpoints never replace the link, curated official pages do', () => {
  const url = 'https://example.org/data'
  assert.equal(candidateLink({ method: 'api', source_url: url, evidence: null }, null), null)
  assert.equal(candidateLink({ method: 'api_unofficial', source_url: url, evidence: {} }, null), null)
  assert.equal(candidateLink({ method: 'api', source_url: url, evidence: { curated_series: 'x' } }, null), url)
})

test('monthly table reports keep the link to the page that lists them', () => {
  const report = { method: 'table', source_url: 'https://example.org/may.pdf', evidence: { extractor: 'pdf_table' } }
  assert.equal(candidateLink(report, null), null)
})

test('only http(s) links are public', () => {
  for (const bad of ['', 'javascript:alert(1)', 'file:///c:/a.pdf', 'curated_series.yaml', null]) {
    assert.equal(publicLink(bad), null)
  }
})

test('an older year does not count as the newest point', () => {
  assert.equal(isNewestPoint('2025-01-01', '2025-01-01'), true)
  assert.equal(isNewestPoint('2024-01-01', '2025-01-01'), false)
  assert.equal(isNewestPoint('2024-01-01', null), true)
})
