import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hebrewAgo } from './relativeTime.ts'

const NOW = Date.parse('2026-12-27T12:00:00Z')
const ago = (hours: number) => hebrewAgo(new Date(NOW - hours * 3_600_000).toISOString(), NOW)

test('hours and days in Hebrew, with the singular and dual forms', () => {
  assert.equal(ago(0.5), 'לפני פחות משעה')
  assert.equal(ago(1), 'לפני שעה')
  assert.equal(ago(2.9), 'לפני שעתיים')
  assert.equal(ago(5), 'לפני 5 שעות')
  assert.equal(ago(23.9), 'לפני 23 שעות')
  assert.equal(ago(24), 'לפני יום')
  assert.equal(ago(50), 'לפני יומיים')
  assert.equal(ago(24 * 9), 'לפני 9 ימים')
})

test('a clock behind the server is not the future, and a bad date gives nothing', () => {
  assert.equal(ago(-1), 'לפני פחות משעה')
  assert.equal(hebrewAgo('nope', NOW), null)
})
