import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OFFICE_KPI_DOCUMENTS } from '../content/officeKpiSources.ts'
import { sourcesFor } from './officeKpiSources.ts'

test('API KPI: the CBS series is the active source', () => {
  const { items } = sourcesFor(34)
  assert.equal(items[0]!.kind, 'api')
  assert.equal(items[0]!.active, true)
  assert.match(items[0]!.url!, /id=1617/)
  assert.equal(items.filter((i) => i.active).length, 1)
})

test('document KPI: the configured document is active and seed editions are listed', () => {
  const { items, document } = sourcesFor(19)
  assert.equal(document?.docKey, 'police_yearbook')
  assert.equal(items[0]!.kind, 'document')
  assert.equal(items[0]!.active, true)
  assert.ok(items.some((i) => i.kind === 'link' && /IsraelPolice2023/.test(i.url ?? '')))
})

test('document key missing from documents.yaml is not active', () => {
  // Every registered document exists today, so take one out for the check.
  const docs = OFFICE_KPI_DOCUMENTS
  const saved = docs.cbs_bagrut!
  delete docs.cbs_bagrut
  try {
    const { items, document } = sourcesFor(35)
    assert.equal(document, null)
    assert.equal(items[0]!.active, false)
  } finally {
    docs.cbs_bagrut = saved
  }
})

test('manual watch has no active source but keeps the reference link', () => {
  const { items } = sourcesFor(2)
  assert.equal(items.some((i) => i.active), false)
  assert.ok(items.some((i) => i.kind === 'link'))
})

test('unknown registry key gives only the DB link', () => {
  const { items } = sourcesFor(null, 'https://example.org/x')
  assert.equal(items.length, 1)
  assert.equal(items[0]!.kind, 'link')
})
