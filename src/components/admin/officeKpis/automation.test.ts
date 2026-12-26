import { test } from 'node:test'
import assert from 'node:assert/strict'
import { automationOf } from './automation.ts'

const reg = (adapterFamily: string, tier: string, automated: boolean) =>
  ({ key: 1, frequency: 'yearly' as const, adapterFamily, tier, automated, release: {} })

test('APIs and parsed files are automatic', () => {
  assert.equal(automationOf(reg('obudget', 'A', true)), 'auto')
  assert.equal(automationOf(reg('document', 'B', true)), 'auto')
})

test('PDF + LLM values wait for approval', () => {
  assert.equal(automationOf(reg('document', 'C', true)), 'review')
})

test('hand-kept, unbuilt and unregistered indexes are manual', () => {
  assert.equal(automationOf(reg('curated', 'A', true)), 'manual')
  assert.equal(automationOf(reg('document', 'C', false)), 'manual')
  assert.equal(automationOf(null), 'manual')
})
