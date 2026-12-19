import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bulkApprovable } from './bulkApprove.ts'

const at = (...days: string[]) => days.map((recordedAt) => ({ recordedAt }))

test('values are published oldest first', () => {
  const { list, skipped } = bulkApprovable(at('2025-09-01', '2025-07-01', '2025-08-01'))
  assert.deepEqual(list, at('2025-07-01', '2025-08-01', '2025-09-01'))
  assert.equal(skipped, 0)
})

test('a period with two competing values is left for manual review', () => {
  const { list, skipped } = bulkApprovable(at('2025-08-01', '2025-07-01', '2025-08-01'))
  assert.deepEqual(list, at('2025-07-01'))
  assert.equal(skipped, 2)
})
