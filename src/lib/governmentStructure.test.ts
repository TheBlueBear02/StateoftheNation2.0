import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyGovernmentRole,
  buildGovernmentOfficeGroups,
  formatGovernmentRoleTitle,
  normalizeGovernmentDutyDesc,
  type GovernmentAppointment,
} from './governmentStructure.ts'

describe('normalizeGovernmentDutyDesc', () => {
  it('fixes the Government 38 OData typo סדן → סגן', () => {
    assert.equal(
      normalizeGovernmentDutyDesc('סדן ראש הממשלה'),
      'סגן ראש הממשלה',
    )
  })

  it('treats a placeholder with no letters as empty', () => {
    assert.equal(normalizeGovernmentDutyDesc('.'), '')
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

describe('office minister order', () => {
  const person = (fullName: string, roleTitle: string, positionTypeId = 39): GovernmentAppointment => ({
    id: fullName.length,
    personId: fullName.length,
    officeId: 1,
    fullName,
    imageUrl: null,
    officeName: 'משרד',
    roleTitle,
    roleKind: classifyGovernmentRole(roleTitle, 'משרד', positionTypeId),
    isActing: false,
    factionId: null,
    factionName: null,
    factionColor: null,
    additionalRoles: [roleTitle],
  })
  const first = (...people: GovernmentAppointment[]) =>
    buildGovernmentOfficeGroups(people)[0]!.ministers[0]!.fullName

  it('puts the office minister before an extra minister', () => {
    assert.equal(
      first(person("בצלאל סמוטריץ'", 'שר נוסף במשרד הביטחון'), person('ישראל כץ', 'שר הביטחון')),
      'ישראל כץ',
    )
    assert.equal(
      first(person('משולם נהרי', 'שר במשרד האוצר'), person('רוני בר-און', 'שר האוצר')),
      'רוני בר-און',
    )
  })

  it('puts the prime minister first, also when acting', () => {
    assert.equal(
      first(person('א', 'סגן ראש הממשלה', 50), person('יגאל אלון', 'ראש הממשלה בפועל', 45)),
      'יגאל אלון',
    )
  })
})

describe('position type', () => {
  it('marks a deputy whose duty text is a placeholder', () => {
    const office = 'המשרד לביטחון פנים'
    assert.equal(classifyGovernmentRole('.', office, 40), 'deputyMinister')
    assert.equal(
      formatGovernmentRoleTitle({ dutyDesc: '.', officeName: office, isActing: false, positionTypeId: 40 }),
      'סגן שר',
    )
  })

  it('marks deputies written as סגן השר', () => {
    assert.equal(classifyGovernmentRole('סגן השר להגנת הסביבה', '', 40), 'deputyMinister')
  })

  it('leaves ministers and rows without a type as they were', () => {
    assert.equal(classifyGovernmentRole('שר הביטחון', 'משרד הביטחון', 39), 'minister')
    assert.equal(classifyGovernmentRole('סגן ראש הממשלה', 'משרד ראש הממשלה', 50), 'deputyPrimeMinister')
    assert.equal(classifyGovernmentRole('.', 'המשרד לביטחון פנים'), 'minister')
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
