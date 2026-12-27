import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visualWord, visualWords } from './visualHebrew.ts'

test('Hebrew letters are reversed, numbers inside the word are not', () => {
  assert.equal(visualWord('שלום'), 'םולש')
  assert.equal(visualWord('ב2025'), '2025ב')
  assert.equal(visualWord('בנתב"ג'), 'ג"בתנב')
  assert.equal(visualWord('1,234'), '1,234')
  assert.equal(visualWord('9.6%'), '9.6%')
  assert.equal(visualWord('\u200e-3.2'), '-3.2')
})

test('brackets stay around their word and end punctuation goes to the left', () => {
  assert.equal(visualWord('(NOx)'), '(NOx)')
  assert.equal(visualWord('(אינפלציה)'), '(היצלפניא)')
  assert.equal(visualWord('2025.'), '.2025')
  assert.deepEqual(visualWords(' עלייה  של 3% '), ['היילע', 'לש', '3%'])
})
