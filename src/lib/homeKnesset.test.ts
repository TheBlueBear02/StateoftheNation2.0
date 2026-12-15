import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSeatParties, layoutArcSeats } from './homeKnesset.ts'

function members(factionId: number, name: string, count: number, isCoalition = false) {
  return Array.from({ length: count }, () => ({
    factionId,
    factionName: name,
    factionColor: '#123456',
    isCoalition,
  }))
}

describe('buildSeatParties', () => {
  it('derives the coalition from minister factions when the DB has no flags', () => {
    const { parties, source } = buildSeatParties(
      [...members(1, 'א', 27), ...members(2, 'ב', 21), ...members(3, 'ג', 12)],
      new Set([2, 3]),
    )
    assert.equal(source, 'government')
    assert.deepEqual(
      parties.map((p) => [p.name, p.seats, p.bloc]),
      [
        ['ב', 21, 'coal'],
        ['ג', 12, 'coal'],
        ['א', 27, 'opp'],
      ],
    )
  })

  it('prefers knesset_factions.is_coalition when set', () => {
    const { parties, source } = buildSeatParties(
      [...members(1, 'א', 3, true), ...members(2, 'ב', 2)],
      new Set([2]),
    )
    assert.equal(source, 'db')
    assert.equal(parties[0]!.name, 'א')
    assert.equal(parties[0]!.bloc, 'coal')
    assert.equal(parties[1]!.bloc, 'opp')
  })

  it('reports no coalition data when nothing is known', () => {
    const { source, parties } = buildSeatParties(members(1, 'א', 2), new Set())
    assert.equal(source, 'none')
    assert.equal(parties[0]!.bloc, 'opp')
  })
})

describe('layoutArcSeats', () => {
  it('places exactly one seat per member', () => {
    assert.equal(layoutArcSeats(120).length, 120)
    assert.equal(layoutArcSeats(119).length, 119)
    assert.equal(layoutArcSeats(0).length, 0)
  })

  it('starts at the right end of the arc', () => {
    const seats = layoutArcSeats(120)
    assert.ok(seats[0]!.x > 290)
    assert.ok(seats[seats.length - 1]!.x < 110)
  })
})
