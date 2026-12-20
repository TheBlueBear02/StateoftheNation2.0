import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildSnapshotRows,
  compositionSnapshotDate,
  nextGovernmentStart,
} from './governmentSnapshot.ts'
import type { GovernmentAppointmentRow } from './supabase.ts'

function row(
  partial: Partial<GovernmentAppointmentRow> & Pick<GovernmentAppointmentRow, 'id' | 'person_id'>,
): GovernmentAppointmentRow {
  return {
    government_id: 1,
    office_id: 1,
    start_date: '2020-01-01',
    end_date: null,
    duty_desc: 'שר',
    is_acting: false,
    person: null,
    office: null,
    ...partial,
  }
}

describe('buildSnapshotRows', () => {
  it('keeps appointments active on the reference date', () => {
    const { rows } = buildSnapshotRows(
      [
        row({ id: 1, person_id: 1, start_date: '2020-01-01', end_date: '2020-06-01' }),
        row({ id: 2, person_id: 2, start_date: '2020-07-01', end_date: null }),
      ],
      '2020-06-01',
    )
    assert.deepEqual(rows.map((item) => item.person_id), [1])
  })

  it('falls back to the latest appointment date when the preferred day is empty', () => {
    const { rows, refDate } = buildSnapshotRows(
      [row({ id: 1, person_id: 1, start_date: '2020-01-01', end_date: '2020-03-01' })],
      '2020-06-01',
    )
    assert.equal(refDate, '2020-03-01')
    assert.equal(rows.length, 1)
  })

  it('keeps the later start when the same person and office appear twice', () => {
    const { rows } = buildSnapshotRows(
      [
        row({ id: 1, person_id: 1, start_date: '2020-01-01' }),
        row({ id: 2, person_id: 1, start_date: '2020-02-01' }),
      ],
      '2020-03-01',
    )
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.id, 2)
  })
})

describe('compositionSnapshotDate', () => {
  it('uses the end date when it does not overrun the next government', () => {
    assert.equal(compositionSnapshotDate('1986-10-19', '1986-10-20'), '1986-10-19')
  })

  it('stops the day before the next government when the stored end date runs past it', () => {
    assert.equal(compositionSnapshotDate('2019-06-23', '1986-10-20'), '1986-10-19')
  })
})

describe('nextGovernmentStart', () => {
  it('returns the following government start', () => {
    assert.equal(
      nextGovernmentStart(
        [
          { governmentNumber: 22, startDate: '1986-10-20' },
          { governmentNumber: 21, startDate: '1984-09-13' },
        ],
        21,
      ),
      '1986-10-20',
    )
  })
})
