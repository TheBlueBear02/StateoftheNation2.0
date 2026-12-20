import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  budgetsForYear,
  budgetYearForTerm,
  budgetTreemapWeight,
  floorTreemapWeights,
  formatOfficeBudget,
  layoutOfficeBudgetTreemap,
  officeBudgetMatchKeys,
  pickBudgetIndexRow,
  resolveOfficeBudget,
  type OfficeBudgetSnapshot,
} from './governmentOfficeBudget.ts'

function snap(officeId: number, value: number): OfficeBudgetSnapshot {
  return {
    officeId,
    indexId: officeId,
    latestValue: value,
    latestLabel: '2025',
    period: '2025',
    display: { unit: 'מיליארד ₪', divisor: 1e9, decimals: 1 },
    href: `/government/dashboard?office=${officeId}`,
    years: [{ year: 2025, value, label: '2025' }],
  }
}

describe('budget year of a government', () => {
  const years = [2020, 2021, 2022, 2025].map((year) => ({ year, value: year, label: String(year) }))
  const budgets = new Map([[1, { ...snap(1, 2025), years }]])
  const yearFor = (start: string, end: string | null) =>
    budgetYearForTerm(budgets.values(), start, end)

  it('uses the latest year inside the term', () => {
    assert.equal(yearFor('2021-06-13', '2022-12-29'), 2022)
    assert.equal(yearFor('2022-12-29', '2026-12-10'), 2025)
  })
  it('uses the newest year for a government newer than the data', () => {
    assert.equal(yearFor('2026-12-10', null), 2025)
  })
  it('has no year for a government that ended before the data', () => {
    assert.equal(yearFor('2003-02-27', '2006-05-04'), null)
    assert.equal(budgetsForYear(budgets, null).size, 0)
  })
  it('keeps only budgets of the chosen year', () => {
    assert.equal(budgetsForYear(budgets, 2021).get(1)?.latestValue, 2021)
    assert.equal(budgetsForYear(budgets, 2023).size, 0)
  })
})

describe('pickBudgetIndexRow', () => {
  it('prefers the exact תקציב index over longer budget names', () => {
    const pick = pickBudgetIndexRow([
      { id: 13, name: 'תקציב התחבורה הציבורית' },
      { id: 10, name: 'תקציב' },
      { id: 23, name: 'תקציב תשתיות כבישים' },
    ])
    assert.equal(pick?.id, 10)
  })
})

describe('officeBudgetMatchKeys', () => {
  it('links ביטחון פנים appointments to the ביטחון לאומי KPI office', () => {
    const keys = officeBudgetMatchKeys('המשרד לביטחון פנים')
    assert.ok(keys.includes('ביטחון לאומי'))
    assert.ok(keys.includes('המשרד לביטחון לאומי'))
  })

  it('strips the משרד prefix so האוצר still matches', () => {
    const keys = officeBudgetMatchKeys('משרד האוצר')
    assert.ok(keys.includes('האוצר'))
  })

  it('links earlier names of the same ministry, but not narrower ministries', () => {
    assert.ok(officeBudgetMatchKeys('משרד החקלאות ופיתוח הכפר').includes('משרד החקלאות וביטחון המזון'))
    assert.ok(!officeBudgetMatchKeys('משרד הרווחה והביטחון החברתי').includes('משרד העבודה והרווחה'))
  })
})

describe('resolveOfficeBudget', () => {
  it('matches a government office row by name when the KPI office id differs', () => {
    const education = snap(607, 90_705_472_024)
    const byOfficeId = new Map([[607, education]])
    const byOfficeName = new Map<string, OfficeBudgetSnapshot>()
    for (const key of officeBudgetMatchKeys('משרד החינוך')) {
      byOfficeName.set(key, education)
    }

    const hit = resolveOfficeBudget(1995, 'משרד החינוך', byOfficeId, byOfficeName)
    assert.equal(hit?.officeId, 607)
    assert.equal(hit?.latestValue, 90_705_472_024)
  })

  it('matches government 38 ביטחון פנים to the national-security budget', () => {
    const security = snap(968, 27_635_155_719)
    const byOfficeName = new Map<string, OfficeBudgetSnapshot>()
    for (const key of officeBudgetMatchKeys('המשרד לביטחון לאומי')) {
      byOfficeName.set(key, security)
    }

    const hit = resolveOfficeBudget(2011, 'המשרד לביטחון פנים', new Map(), byOfficeName)
    assert.equal(hit?.latestValue, 27_635_155_719)
  })
})

describe('formatOfficeBudget', () => {
  it('uses מיליארד ₪ from a billion up and מיליון ₪ below that', () => {
    assert.deepEqual(formatOfficeBudget(90_705_472_024), { value: '90.7', unit: 'מיליארד ₪' })
    assert.deepEqual(formatOfficeBudget(624_081_949), { value: '624.1', unit: 'מיליון ₪' })
  })
})

describe('floorTreemapWeights', () => {
  it('raises tiny offices to the minimum share without dropping the rest', () => {
    const floored = floorTreemapWeights(
      [
        { id: 'edu', weight: 90 },
        { id: 'tiny', weight: 0.6 },
        { id: 'unknown', weight: 1 },
      ],
      0.08,
    )
    const byId = Object.fromEntries(floored.map((item) => [item.id, item.weight]))
    assert.ok(byId.edu! > byId.tiny!)
    assert.ok(byId.tiny! >= 0.07)
    assert.ok(Math.abs(floored.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-9)
  })
})

describe('layoutOfficeBudgetTreemap', () => {
  it('reads budgets from the top right, then top to bottom, then leftward', () => {
    const rects = layoutOfficeBudgetTreemap(
      [
        { id: 'small', weight: 1, order: 1 },
        { id: 'mid', weight: 3, order: 3 },
        { id: 'large', weight: 6, order: 6 },
        { id: 'tiny', weight: 1, order: 0.5 },
      ],
      400,
      200,
      0,
    )
    const columns = new Map<number, typeof rects>()
    for (const rect of rects) {
      const key = Math.round(rect.x)
      columns.set(key, [...(columns.get(key) ?? []), rect])
    }
    const reading = [...columns.entries()]
      .sort((a, b) => b[0] - a[0])
      .flatMap(([, column]) => [...column].sort((a, b) => a.y - b.y).map((rect) => rect.id))
    assert.deepEqual(reading, ['large', 'mid', 'small', 'tiny'])
    const large = rects.find((rect) => rect.id === 'large')!
    assert.ok(large.y < 0.01)
    assert.ok(Math.abs(large.x + large.width - 400) < 0.01)
  })

  it('keeps area proportional to weight and inside the board', () => {
    const rects = layoutOfficeBudgetTreemap(
      [
        { id: 'a', weight: 5, order: 5 },
        { id: 'b', weight: 3, order: 3 },
        { id: 'c', weight: 2, order: 2 },
      ],
      300,
      150,
      2,
    )
    const total = rects.reduce((sum, rect) => sum + rect.width * rect.height, 0)
    assert.ok(total < 300 * 150)
    for (const rect of rects) {
      assert.ok(rect.x >= 0 && rect.y >= 0)
      assert.ok(rect.x + rect.width <= 300.01)
      assert.ok(rect.y + rect.height <= 150.01)
    }
    const a = rects.find((rect) => rect.id === 'a')!
    const c = rects.find((rect) => rect.id === 'c')!
    assert.ok(a.width * a.height > c.width * c.height)
  })

  it('gives a smaller budget a smaller card than a larger budget', () => {
    const rects = layoutOfficeBudgetTreemap(
      [
        { id: 'large', weight: 40, order: 40 },
        { id: 'mid', weight: 20, order: 20 },
        { id: 'small', weight: 2, order: 2 },
        { id: 'tiny', weight: 0.4, order: 0.4 },
      ],
      640,
      640,
      0,
    )
    const area = (id: string) => {
      const rect = rects.find((item) => item.id === id)!
      return rect.width * rect.height
    }
    assert.ok(area('large') > area('mid'))
    assert.ok(area('mid') > area('small'))
    assert.ok(area('small') > area('tiny'))
  })

  it('keeps the smallest offices readable without giving them a larger card', () => {
    const budgets = [146.9, 90.7, 58.8, 41.5, 27.6, 17.6, 9.3, 9, 5, 3.7, 3.5, 2.7, 2.5, 2.5, 1.8, 1.8, 1.1, 0.856, 0.547, 0.508, 0.507, 0.368, 0.109, 0.079]
    const rects = layoutOfficeBudgetTreemap(
      budgets.map((budget, index) => ({
        id: String(index),
        weight: Math.sqrt(budget),
        order: budget,
      })),
      1158,
      635,
      2,
      72,
    )
    for (let i = 1; i < budgets.length; i++) {
      const bigger = rects.find((rect) => rect.id === String(i - 1))!
      const smaller = rects.find((rect) => rect.id === String(i))!
      if (budgets[i]! < budgets[i - 1]!) {
        assert.ok(smaller.width * smaller.height < bigger.width * bigger.height)
      }
    }
    const heritage = rects.find((rect) => rect.id === '23')!
    const culture = rects.find((rect) => rect.id === '12')!
    assert.ok(heritage.width >= 94)
    assert.ok(heritage.width * heritage.height < culture.width * culture.height)
    const science = rects.find((rect) => rect.id === '21')!
    assert.ok(heritage.width * heritage.height < science.width * science.height)
  })

  it('stacks a narrow board from the largest budget down and keeps smaller cards smaller', () => {
    const rects = layoutOfficeBudgetTreemap(
      [
        { id: 'large', weight: Math.sqrt(40), order: 40 },
        { id: 'mid', weight: Math.sqrt(12), order: 12 },
        { id: 'small', weight: Math.sqrt(2), order: 2 },
      ],
      390,
      900,
      2,
    )
    const large = rects.find((rect) => rect.id === 'large')!
    const mid = rects.find((rect) => rect.id === 'mid')!
    const small = rects.find((rect) => rect.id === 'small')!
    assert.ok(large.y < mid.y && mid.y < small.y)
    assert.ok(large.width * large.height > mid.width * mid.height)
    assert.ok(mid.width * mid.height > small.width * small.height)
    assert.ok(small.height >= 44)
  })
})

describe('budgetTreemapWeight', () => {
  it('uses the latest budget value when the snapshot exists', () => {
    assert.equal(budgetTreemapWeight(snap(37, 3_721_762_313), 1), 3_721_762_313)
  })
})
