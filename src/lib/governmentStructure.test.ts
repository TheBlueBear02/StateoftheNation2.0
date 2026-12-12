import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyGovernmentRole,
  formatGovernmentRoleTitle,
  normalizeGovernmentDutyDesc,
} from './governmentStructure.ts'

describe('normalizeGovernmentDutyDesc', () => {
  it('fixes the Government 38 OData typo סדן → סגן', () => {
    assert.equal(
      normalizeGovernmentDutyDesc('סדן ראש הממשלה'),
      'סגן ראש הממשלה',
    )
  })

  it('leaves already-correct deputy PM duty unchanged', () => {
    assert.equal(
      normalizeGovernmentDutyDesc('סגן ראש הממשלה'),
      'סגן ראש הממשלה',
    )
  })

  it('trims and collapses whitespace', () => {
    assert.equal(
      normalizeGovernmentDutyDesc('  ממלא מקום   ראש הממשלה  '),
      'ממלא מקום ראש הממשלה',
    )
  })
})

describe('classifyGovernmentRole', () => {
  it('classifies ממלא מקום ראש הממשלה as alternate PM (leadership tier)', () => {
    assert.equal(
      classifyGovernmentRole('ממלא מקום ראש הממשלה', 'משרד ראש הממשלה'),
      'alternatePrimeMinister',
    )
  })

  it('classifies the OData typo סדן ראש הממשלה as deputy PM', () => {
    assert.equal(
      classifyGovernmentRole('סדן ראש הממשלה', 'משרד ראש הממשלה'),
      'deputyPrimeMinister',
    )
  })

  it('still classifies סגן ראש הממשלה as deputy PM', () => {
    assert.equal(
      classifyGovernmentRole('סגן ראש הממשלה', null),
      'deputyPrimeMinister',
    )
  })

  it('keeps שר במשרד ראש הממשלה as a normal minister', () => {
    assert.equal(
      classifyGovernmentRole('שר במשרד ראש הממשלה', 'משרד ראש הממשלה'),
      'minister',
    )
  })

  it('classifies the sitting PM', () => {
    assert.equal(classifyGovernmentRole('ראש הממשלה', null), 'primeMinister')
  })

  it('classifies ראש הממשלה החלופי as alternate PM', () => {
    assert.equal(
      classifyGovernmentRole('ראש הממשלה החלופי', null),
      'alternatePrimeMinister',
    )
  })
})

describe('formatGovernmentRoleTitle', () => {
  it('shows the normalized deputy PM title for the OData typo', () => {
    assert.equal(
      formatGovernmentRoleTitle({
        dutyDesc: 'סדן ראש הממשלה',
        officeName: 'משרד ראש הממשלה',
        isActing: false,
      }),
      'סגן ראש הממשלה',
    )
  })

  it('does not double-prefix מ"מ onto ממלא מקום titles', () => {
    assert.equal(
      formatGovernmentRoleTitle({
        dutyDesc: 'ממלא מקום ראש הממשלה',
        officeName: 'משרד ראש הממשלה',
        isActing: true,
      }),
      'ממלא מקום ראש הממשלה',
    )
  })
})
