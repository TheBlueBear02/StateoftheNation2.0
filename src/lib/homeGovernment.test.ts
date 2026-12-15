import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildGovSummary, type GovAppointmentInput } from './homeGovernment.ts'

function appt(
  personId: number,
  roleKind: GovAppointmentInput['roleKind'],
  factionId: number | null,
  roleTitle = 'שר',
): GovAppointmentInput {
  return {
    personId,
    fullName: `אדם ${personId}`,
    imageUrl: null,
    roleTitle,
    roleKind,
    factionId,
    factionName: factionId != null ? `סיעה ${factionId}` : null,
    factionColor: factionId != null ? '#123456' : null,
    officeId: personId,
    officeName: `משרד ${personId}`,
  }
}

describe('buildGovSummary', () => {
  it('counts each person once by their highest role', () => {
    const s = buildGovSummary(
      [
        appt(1, 'primeMinister', 1),
        appt(2, 'minister', 1),
        appt(2, 'deputyMinister', 1),
        appt(3, 'deputyMinister', 2),
        appt(4, 'minister', 2),
        appt(4, 'minister', 2),
      ],
      new Map(),
    )
    assert.equal(s.ministers, 3)
    assert.equal(s.deputies, 1)
    assert.equal(s.total, 4)
    assert.equal(s.women, null)
  })

  it('puts the prime minister first and labels the role', () => {
    const s = buildGovSummary(
      [appt(5, 'deputyMinister', 1), appt(6, 'minister', 1), appt(7, 'primeMinister', 2, 'ראש הממשלה ושר')],
      new Map(),
    )
    assert.deepEqual(
      s.members.map((m) => m.personId),
      [7, 6, 5],
    )
    assert.equal(s.members[0]!.roleTitle, 'ראש הממשלה')
  })

  it('groups parties by size and counts women when gender is known', () => {
    const s = buildGovSummary(
      [appt(1, 'minister', 1), appt(2, 'minister', 2), appt(3, 'minister', 2), appt(4, 'minister', null)],
      new Map([
        [1, 'נקבה'],
        [2, 'זכר'],
        [3, 'נקבה'],
        [4, null],
      ]),
    )
    assert.deepEqual(
      s.parties.map((p) => [p.name, p.count]),
      [
        ['סיעה 2', 2],
        ['סיעה 1', 1],
        ['ללא שיוך', 1],
      ],
    )
    assert.equal(s.women, 2)
  })

  it('merges one party that appears under two faction records', () => {
    const a = appt(1, 'minister', 4)
    const b = { ...appt(2, 'minister', 40), factionName: 'סיעה 4', factionColor: '#999999' }
    const c = appt(3, 'deputyMinister', 4)
    const s = buildGovSummary([a, b, c], new Map())
    assert.deepEqual(
      s.parties.map((p) => [p.name, p.count, p.color]),
      [['סיעה 4', 3, '#123456']],
    )
  })

  it('colours one square per office by its minister\'s party', () => {
    const pm = { ...appt(1, 'primeMinister', 1), officeId: 10, officeName: 'רה״מ' }
    const dep = { ...appt(2, 'deputyMinister', 2), officeId: 10, officeName: 'רה״מ' }
    const other = { ...appt(3, 'minister', 3, 'שר'), factionColor: '#abcdef' }
    const s = buildGovSummary([pm, dep, other], new Map())
    assert.equal(s.officeColors.length, 2)
    assert.deepEqual(s.officeColors.sort(), ['#123456', '#abcdef'].sort())
  })
})
