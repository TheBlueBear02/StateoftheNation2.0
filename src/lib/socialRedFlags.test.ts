import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkRedFlags, platformLength } from './socialRedFlags.ts'

const LINK = 'https://www.stateofthenation.co.il/knesset/committees?knesset=26&committee=258&session=27263'

const approved = `בוועדה המיוחדת התכנסו 22 חברי כנסת. ההצעות אושרו ברוב של 9 בעד מול 8 נגד.

מקור: פרוטוקול הכנסת (30.11.2026)
לפרוטוקול המלא: ${LINK}`

const codes = (text: string, facts?: unknown) =>
  checkRedFlags(text, { platform: 'x', facts }).issues.map((i) => i.code)

test('the approved committee example passes', () => {
  const result = checkRedFlags(approved, {
    platform: 'x',
    facts: { attendance: 22, votes: { for: 9, against: 8 }, date: '2026-11-30' },
  })
  assert.deepEqual(result.issues, [])
  assert.equal(result.ok, true)
})

test('every kind of dash is an error, hyphens inside links are not', () => {
  assert.ok(codes(approved.replace('התכנסו', 'התכנסו -')).includes('dash'))
  assert.ok(codes(approved.replace('התכנסו', 'התכנסו —')).includes('dash'))
  assert.ok(codes(approved.replace('התכנסו', 'התכנסו –')).includes('dash'))
  assert.ok(codes(approved.replace('חברי כנסת', 'חברי־כנסת')).includes('dash'))
  assert.ok(!codes(approved.replace(LINK, 'https://www.stateofthenation.co.il/a-b')).includes('dash'))
})

test('X counts every link as 23 characters', () => {
  assert.equal(platformLength(`שלום ${LINK}`, 'x'), 5 + 23)
  assert.equal(platformLength(`שלום ${LINK}`, 'facebook'), 5 + LINK.length)
})

test('too long, missing source and missing site link are errors', () => {
  const result = checkRedFlags('א'.repeat(300), { platform: 'x' })
  assert.equal(result.ok, false)
  assert.deepEqual(
    result.issues.map((i) => i.code),
    ['too_long', 'no_source', 'no_link'],
  )
})

test('a number missing from the facts is a warning only', () => {
  const result = checkRedFlags(approved, { platform: 'x', facts: { attendance: 22 } })
  assert.equal(result.ok, true)
  const warning = result.issues.find((i) => i.code === 'unknown_number')
  assert.ok(warning?.message.includes('9'))
  assert.ok(!warning?.message.includes('22'))
})

test('an empty post stops at the first error', () => {
  assert.deepEqual(codes('   '), ['empty'])
})

test('dashes are allowed in the source line, and only there', () => {
  const withSource = approved.replace(/מקור:.*/, 'מקור: migdal-webpages.energy-apps.org')
  assert.ok(!codes(withSource).includes('dash'))
  assert.ok(codes(withSource.replace('התכנסו', 'התכנסו -')).includes('dash'))
})
