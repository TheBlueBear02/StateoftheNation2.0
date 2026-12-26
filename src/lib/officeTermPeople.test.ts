import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildOfficeTermPeople, type OfficeStintInput } from './officeTermPeople.ts'
import { budgetRank, budgetScale, budgetYearChange, type OfficeBudgetSnapshot } from './governmentOfficeBudget.ts'

function stint(
  personId: number,
  title: string,
  startDate: string,
  endDate: string | null,
  kind: OfficeStintInput['kind'] = 'minister',
): OfficeStintInput {
  return { personId, kind, title, startDate, endDate }
}

describe('buildOfficeTermPeople', () => {
  it('joins rows of one role that touch, and keeps a real gap', () => {
    const [person] = buildOfficeTermPeople(
      [
        stint(1, 'שר', '2025-03-19', '2026-11-10'),
        stint(1, 'שר', '2022-12-29', '2025-01-21'),
        stint(1, 'שר', '2026-11-10', '2026-12-10'),
      ],
      '2026-12-10',
    )
    assert.deepEqual(person!.roles, [
      { title: 'שר', startDate: '2022-12-29', endDate: '2025-01-21' },
      { title: 'שר', startDate: '2025-03-19', endDate: '2026-12-10' },
    ])
  })

  it('merges duplicate open rows and keeps different titles apart', () => {
    const [person] = buildOfficeTermPeople(
      [
        stint(1, 'סגן ראש הממשלה', '2026-12-10', null),
        stint(1, 'שר במשרד', '2026-12-10', null),
        stint(1, 'שר במשרד', '2026-12-10', null),
      ],
      null,
    )
    assert.equal(person!.roles.length, 2)
    assert.ok(person!.roles.every((role) => role.endDate === null))
  })

  it('caps end dates at the end of a finished government', () => {
    const [person] = buildOfficeTermPeople([stint(1, 'שר', '1984-09-13', '2019-01-01')], '1986-10-19')
    assert.equal(person!.roles[0]!.endDate, '1986-10-19')
  })

  it('separates one person who was both minister and deputy', () => {
    const people = buildOfficeTermPeople(
      [stint(1, 'סגן שר', '2020-01-01', '2020-06-01', 'deputy'), stint(1, 'שר', '2020-06-01', null)],
      null,
    )
    assert.deepEqual(people.map((p) => p.kind), ['deputy', 'minister'])
  })
})

function snap(indexId: number, latestValue: number, years: [number, number][] = []): OfficeBudgetSnapshot {
  return {
    officeId: indexId,
    indexId,
    latestValue,
    latestLabel: null,
    period: '2025',
    display: { unit: '', divisor: 1, decimals: 0 },
    href: '',
    years: years.map(([year, value]) => ({ year, value, label: String(year) })),
  }
}

describe('office budget figures', () => {
  it('computes the change only when both years exist', () => {
    const budget = snap(1, 0, [[2013, 100], [2014, 110], [2016, 90]])
    assert.equal(Math.round(budgetYearChange(budget, 2014)!), 10)
    assert.equal(budgetYearChange(budget, 2016), null)
    assert.equal(budgetYearChange(budget, 2013), null)
    assert.equal(budgetYearChange(budget, null), null)
  })

  it('ranks by size and counts a shared series once', () => {
    const list = [snap(1, 50), snap(2, 90), snap(2, 90), null, snap(3, 10)]
    assert.deepEqual(budgetRank(list, 1), { rank: 2, of: 3 })
    assert.equal(budgetRank(list, 9), null)
  })

  it('uses one scale for a whole series', () => {
    assert.equal(budgetScale([4e8, 1.2e9]).divisor, 1e9)
    assert.equal(budgetScale([4e8, 9e8]).unit, 'מיליון ₪')
  })
})
