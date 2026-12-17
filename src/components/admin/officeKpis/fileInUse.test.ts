import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileInUse } from './fileInUse.ts'

const d = (id: number, uploaded: boolean, edition: string) =>
  ({ id, uploaded, edition, url: null, filename: null, sha256: '', fetchedAt: '', parseStatus: 'new', fileUrl: null })

test('newest uploaded edition wins over an older online one', () => {
  assert.equal(fileInUse([d(3, false, '2023'), d(2, true, '2024'), d(1, true, '2022')], 'yearly', true), 2)
})

test('newer online edition beats the upload', () => {
  assert.equal(fileInUse([d(3, false, '2025'), d(2, true, '2024')], 'yearly', true), 3)
})

test('monthly docs mark the newest file', () => {
  assert.equal(fileInUse([d(5, false, '2026-11'), d(4, true, '2026-10')], 'monthly', true), 5)
})
