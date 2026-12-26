import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isLegacyDesignHref } from './legacyRoutes.ts'

test('election, pipeline and edit routes are classic-design routes', () => {
  for (const href of [
    '/elections',
    '/elections/polls',
    '/elections/polls?x=1',
    '/piplines/docs/knesset',
    '/knesset/edit',
    '/government/dashboard/edit#top',
  ]) {
    assert.equal(isLegacyDesignHref(href), true, href)
  }
})

test('redesigned routes and look-alike prefixes are not', () => {
  for (const href of [
    '/',
    '/knesset',
    '/knesset/committees?committee=3',
    '/government/dashboard?office=2&index=5',
    '/government/12',
    '/electionsx',
    'https://example.com/elections',
  ]) {
    assert.equal(isLegacyDesignHref(href), false, href)
  }
})
