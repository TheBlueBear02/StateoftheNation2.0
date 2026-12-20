import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildGovernmentHistory,
  buildGovernmentHistoryPoint,
  historyLabelIndexes,
  womenPercent,
} from './governmentHistory.ts'
import type { GovernmentOption } from './supabase.ts'

const government: GovernmentOption = {
  id: 38,
  governmentNumber: 38,
  knessetId: 26,
  startDate: '2026-12-10',
  endDate: null,
  isActive: true,
}

describe('womenPercent', () => {
  it('rounds to the nearest integer', () => {
    const genders = new Map<number, string | null>([
      [1, 'נקבה'],
      [2, 'זכר'],
      [3, 'זכר'],
    ])
    assert.equal(womenPercent([1, 2, 3], genders), 33)
  })

  it('is null when gender or people are missing', () => {
    assert.equal(womenPercent([], new Map()), null)
    assert.equal(womenPercent([1], new Map([[1, null]])), null)
  })
})

describe('buildGovernmentHistoryPoint', () => {
  it('counts offices and unique people at the end of the term', () => {
    const point = buildGovernmentHistoryPoint(
      government,
      [
        {
          id: 1,
          person_id: 1,
          government_id: 38,
          office_id: 10,
          start_date: '2026-12-10',
          end_date: null,
          office: { name: 'אוצר', knesset_category_name: 'משרד האוצר' },
        },
        {
          id: 2,
          person_id: 1,
          government_id: 38,
          office_id: 11,
          start_date: '2026-12-10',
          end_date: null,
          office: { name: 'פנים', knesset_category_name: null },
        },
        {
          id: 3,
          person_id: 2,
          government_id: 38,
          office_id: 10,
          start_date: '2026-12-10',
          end_date: null,
          office: { name: 'אוצר', knesset_category_name: 'משרד האוצר' },
        },
      ],
      new Map([
        [1, 'זכר'],
        [2, 'נקבה'],
      ]),
      null,
    )
    assert.equal(point?.officeCount, 2)
    assert.equal(point?.peopleCount, 2)
    assert.equal(point?.womenPct, 50)
    assert.equal(point?.year, 2026)
  })

  it('leaves women empty when no gender is known', () => {
    const point = buildGovernmentHistoryPoint(
      government,
      [
        {
          id: 1,
          person_id: 1,
          government_id: 38,
          office_id: 10,
          start_date: '2026-12-10',
          end_date: null,
          office: { name: 'אוצר', knesset_category_name: null },
        },
      ],
      new Map([[1, null]]),
      null,
    )
    assert.equal(point?.womenPct, null)
  })
})

describe('buildGovernmentHistory', () => {
  it('orders governments from oldest to newest and skips empty terms', () => {
    const points = buildGovernmentHistory(
      [
        government,
        { ...government, id: 1, governmentNumber: 1, startDate: '1949-03-10', isActive: false },
      ],
      [
        {
          id: 1,
          person_id: 1,
          government_id: 38,
          office_id: 10,
          start_date: '2026-12-10',
          end_date: null,
          office: { name: 'אוצר', knesset_category_name: null },
        },
      ],
      new Map([[1, 'זכר']]),
    )
    assert.deepEqual(points.map((point) => point.governmentNumber), [38])
  })

  it('reads a term whose end date runs past the next government on the day before that government', () => {
    const points = buildGovernmentHistory(
      [
        {
          id: 21,
          governmentNumber: 21,
          knessetId: 11,
          startDate: '1984-09-13',
          endDate: '2019-06-23',
          isActive: false,
        },
        {
          id: 22,
          governmentNumber: 22,
          knessetId: 11,
          startDate: '1986-10-20',
          endDate: '1988-12-22',
          isActive: false,
        },
      ],
      [
        {
          id: 1,
          person_id: 1,
          government_id: 21,
          office_id: 1,
          start_date: '1984-09-13',
          end_date: '1986-10-19',
          office: { name: 'אוצר', knesset_category_name: null },
        },
        {
          id: 2,
          person_id: 2,
          government_id: 21,
          office_id: 1,
          start_date: '1986-10-20',
          end_date: '2019-06-23',
          office: { name: 'אוצר', knesset_category_name: null },
        },
      ],
      new Map([
        [1, 'זכר'],
        [2, 'נקבה'],
      ]),
    )
    assert.equal(points[0]?.peopleCount, 1)
    assert.equal(points[0]?.womenPct, 0)
  })
})

describe('historyLabelIndexes', () => {
  it('labels the ends and then every couple of years', () => {
    assert.deepEqual(
      historyLabelIndexes([1948, 1949, 1950, 1951, 1952, 1953, 2026]),
      [0, 2, 4, 6],
    )
  })
})
