import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedActions, planPostUpdate } from './socialPosts.ts'

const NOW = new Date('2026-12-25T10:00:00Z')
const GOOD = 'נתון חדש.\n\nמקור: הלמ"ס\nhttps://www.stateofthenation.co.il/government/dashboard'

const draft = {
  status: 'draft' as const,
  title: 'מדד',
  body: GOOD,
  platform: 'x' as const,
  scheduled_at: null,
  facts: null,
}

test('scheduling needs a future time and a clean text', () => {
  assert.deepEqual(planPostUpdate(draft, 'schedule', {}, NOW), { ok: false, error: 'בחרו מועד פרסום' })

  const past = planPostUpdate(draft, 'schedule', { scheduled_at: '2026-12-24T10:00:00Z' }, NOW)
  assert.equal(past.ok, false)

  const dirty = planPostUpdate(
    draft,
    'schedule',
    { scheduled_at: '2026-12-26T10:00:00Z', body: 'נתון - חדש' },
    NOW,
  )
  assert.equal(dirty.ok, false)

  const good = planPostUpdate(draft, 'schedule', { scheduled_at: '2026-12-26T10:00:00Z' }, NOW)
  assert.ok(good.ok)
  assert.equal(good.update.status, 'scheduled')
  assert.equal(good.update.approved_at, NOW.toISOString())
  assert.equal(good.update.scheduled_at, '2026-12-26T10:00:00.000Z')
})

test('a draft can be saved with red flags, a scheduled post cannot', () => {
  assert.ok(planPostUpdate(draft, 'save', { body: 'טיוטה - עם מקף' }, NOW).ok)
  const scheduled = { ...draft, status: 'scheduled' as const, scheduled_at: '2026-12-26T10:00:00Z' }
  assert.equal(planPostUpdate(scheduled, 'save', { body: 'טיוטה - עם מקף' }, NOW).ok, false)
  assert.equal(planPostUpdate(scheduled, 'save', { scheduled_at: null }, NOW).ok, false)
  assert.ok(planPostUpdate(scheduled, 'save', { scheduled_at: '2026-12-27T08:00:00Z' }, NOW).ok)
  assert.equal(planPostUpdate(scheduled, 'save', { scheduled_at: '2026-12-24T08:00:00Z' }, NOW).ok, false)
})

test('published and in-flight posts are frozen', () => {
  assert.deepEqual(allowedActions('published'), [])
  assert.deepEqual(allowedActions('publishing'), [])
  const result = planPostUpdate({ ...draft, status: 'published' }, 'save', { body: 'x' }, NOW)
  assert.equal(result.ok, false)
})

test('reject and restore move between rejected and draft', () => {
  const rejected = planPostUpdate(draft, 'reject', {}, NOW)
  assert.ok(rejected.ok && rejected.update.status === 'rejected')
  const restored = planPostUpdate({ ...draft, status: 'rejected' }, 'restore', {}, NOW)
  assert.ok(restored.ok && restored.update.status === 'draft')
})

test('bad input is refused', () => {
  assert.equal(planPostUpdate(draft, 'save', { title: '  ' }, NOW).ok, false)
  assert.equal(planPostUpdate(draft, 'save', { scheduled_at: 'tomorrow' }, NOW).ok, false)
})
