import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SEAT_TREEMAP_OFF_FILL,
  SEAT_TREEMAP_OFF_INK,
  buildSeatParties,
  layoutArcSeats,
  layoutSeatTreemap,
  seatTreemapInk,
  seatTreemapLabel,
  type SeatTreemapRect,
} from './homeKnesset.ts'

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

const FIXTURE = [
  { id: 'yashar', seats: 21 },
  { id: 'byachad', seats: 12 },
  { id: 'dem', seats: 8 },
  { id: 'yb', seats: 7 },
  { id: 'utj', seats: 7 },
  { id: 'likud', seats: 27 },
  { id: 'jl', seats: 11 },
  { id: 'raam', seats: 8 },
  { id: 'otz', seats: 7 },
  { id: 'shas', seats: 6 },
  { id: 'rzp', seats: 5 },
  { id: 'zehut', seats: 1 },
]

function overlaps(a: SeatTreemapRect, b: SeatTreemapRect): boolean {
  return a.x < b.x + b.width - 0.01 && a.x + a.width > b.x + 0.01 && a.y < b.y + b.height - 0.01 && a.y + a.height > b.y + 0.01
}

function channel(value: number): number {
  const srgb = value / 255
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const body = hex.slice(1)
  const rgb = [0, 2, 4].map((i) => Number.parseInt(body.slice(i, i + 2), 16))
  return 0.2126 * channel(rgb[0]!) + 0.7152 * channel(rgb[1]!) + 0.0722 * channel(rgb[2]!)
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const lighter = Math.max(la, lb)
  const darker = Math.min(la, lb)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('layoutSeatTreemap', () => {
  it('returns nothing for an empty box or no seats', () => {
    assert.deepEqual(layoutSeatTreemap([], 200, 100, 0), [])
    assert.deepEqual(layoutSeatTreemap(FIXTURE, 0, 100, 0), [])
    assert.deepEqual(layoutSeatTreemap([{ id: 'a', seats: 0 }], 200, 100, 0), [])
  })

  it('gives one faction the whole rectangle', () => {
    const [rect] = layoutSeatTreemap([{ id: 'a', seats: 27 }], 300, 100, 0)
    assert.equal(rect!.id, 'a')
    assert.ok(Math.abs(rect!.x) < 0.01)
    assert.ok(Math.abs(rect!.y) < 0.01)
    assert.ok(Math.abs(rect!.width - 300) < 0.01)
    assert.ok(Math.abs(rect!.height - 100) < 0.01)
  })

  it('puts the largest faction at the top right', () => {
    const rects = layoutSeatTreemap(
      [
        { id: 'small', seats: 1 },
        { id: 'large', seats: 2 },
      ],
      300,
      100,
      0,
    )
    const large = rects.find((rect) => rect.id === 'large')!
    const small = rects.find((rect) => rect.id === 'small')!
    assert.ok(large.x > small.x)
    assert.ok(large.y < 0.01)
    assert.ok(Math.abs(large.x + large.width - 300) < 0.01)
    assert.ok(Math.abs(large.width * large.height - 20000) < 1)
  })

  it('tiles the prototype factions in proportion, without overlap', () => {
    const width = 460
    const height = 260
    const rects = layoutSeatTreemap(FIXTURE, width, height, 0)
    assert.equal(rects.length, FIXTURE.length)
    const totalArea = rects.reduce((sum, rect) => sum + rect.width * rect.height, 0)
    assert.ok(Math.abs(totalArea - width * height) < 0.5)
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i]!
      assert.ok(rect.x >= -0.01 && rect.y >= -0.01)
      assert.ok(rect.x + rect.width <= width + 0.01)
      assert.ok(rect.y + rect.height <= height + 0.01)
      assert.ok(rect.width > 0 && rect.height > 0)
      const seats = FIXTURE.find((item) => item.id === rect.id)!.seats
      const expected = (seats / 120) * width * height
      assert.ok(Math.abs(rect.width * rect.height - expected) / expected < 0.02)
      for (const other of rects.slice(i + 1)) assert.equal(overlaps(rect, other), false)
    }
    const likud = rects.find((rect) => rect.id === 'likud')!
    assert.ok(likud.y < 1)
    assert.ok(Math.abs(likud.x + likud.width - width) < 1)
  })

  it('keeps a 2px gap and still anchors the largest block to the top right', () => {
    const rects = layoutSeatTreemap(
      [
        { id: 'large', seats: 2 },
        { id: 'small', seats: 1 },
      ],
      300,
      100,
      2,
    )
    const large = rects.find((rect) => rect.id === 'large')!
    const small = rects.find((rect) => rect.id === 'small')!
    assert.ok(Math.abs(large.x + large.width - 299) < 0.01)
    assert.ok(Math.abs(large.y - 1) < 0.01)
    assert.ok(Math.abs(large.x - (small.x + small.width) - 2) < 0.01)
    assert.equal(overlaps(large, small), false)
  })

  it('breaks seat ties by input order, largest-first still at the top right', () => {
    const rects = layoutSeatTreemap(
      [
        { id: 'a', seats: 1 },
        { id: 'b', seats: 1 },
        { id: 'c', seats: 1 },
        { id: 'd', seats: 1 },
      ],
      200,
      100,
      0,
    )
    const first = rects.find((rect) => rect.id === 'a')!
    assert.ok(first.y < 1)
    assert.ok(Math.abs(first.x + first.width - 200) < 0.01)
  })

  it('still puts the largest block at the top right of a tall box', () => {
    const rects = layoutSeatTreemap(FIXTURE, 200, 400, 0)
    const likud = rects.find((rect) => rect.id === 'likud')!
    assert.ok(likud.y < 1)
    assert.ok(Math.abs(likud.x + likud.width - 200) < 1)
    for (let i = 0; i < rects.length; i++) {
      for (const other of rects.slice(i + 1)) assert.equal(overlaps(rects[i]!, other), false)
    }
  })
})

describe('seatTreemapLabel', () => {
  it('stacks the name and the count in a roomy block', () => {
    assert.equal(seatTreemapLabel(140, 120, 'הליכוד'), 'stack')
  })

  it('puts the name and the count on one row when the block is wide and short', () => {
    assert.equal(seatTreemapLabel(220, 32, 'הליכוד'), 'row')
  })

  it('shows only the count when the name cannot fit', () => {
    assert.equal(seatTreemapLabel(32, 32, 'זהות'), 'count')
    assert.equal(seatTreemapLabel(16, 53, 'זהות'), 'count')
    assert.equal(seatTreemapLabel(36, 80, 'הרשימה המשותפת'), 'count')
  })

  it('stacks a two-word name when the longer word fits, including a narrow tall block', () => {
    assert.equal(seatTreemapLabel(88, 54, 'הציונות הדתית'), 'stack')
    assert.equal(seatTreemapLabel(44, 96, 'הציונות הדתית'), 'stack')
  })
})

describe('seatTreemapInk', () => {
  it('picks white or #14171c so the label clears WCAG AA when either can', () => {
    const fills = [
      '#103d84',
      '#67c719',
      '#aa5de9',
      '#6883ab',
      '#6b6b6b',
      '#6198ea',
      '#e95d5d',
      '#297d12',
      '#e68933',
      '#3a3a3a',
      '#b8e95d',
      '#8a8f98',
      '#000000',
      '#ffffff',
      '#eef0f3',
    ]
    for (const fill of fills) {
      const ink = seatTreemapInk(fill)
      assert.ok(ink === '#ffffff' || ink === '#14171c')
      const chosen = contrast(fill, ink)
      const other = contrast(fill, ink === '#ffffff' ? '#14171c' : '#ffffff')
      if (chosen >= 4.5 || other >= 4.5) assert.ok(chosen >= 4.5, `${fill} → ${ink} is ${chosen.toFixed(2)}`)
      assert.ok(chosen >= other - 1e-9)
    }
  })

  it('uses dark ink on white and light ink on black', () => {
    assert.equal(seatTreemapInk('#ffffff'), '#14171c')
    assert.equal(seatTreemapInk('#000000'), '#ffffff')
    assert.equal(seatTreemapInk('#b8e95d'), '#14171c')
    assert.equal(seatTreemapInk('#103d84'), '#ffffff')
  })

  it('uses muted ink on an inactive block, still AA on the gray fill', () => {
    assert.equal(seatTreemapInk('#103d84', false), SEAT_TREEMAP_OFF_INK)
    assert.ok(contrast(SEAT_TREEMAP_OFF_FILL, SEAT_TREEMAP_OFF_INK) >= 4.5)
  })

  it('reads hsl fills from the faction color fallback', () => {
    const ink = seatTreemapInk('hsl(200, 55%, 45%)')
    assert.ok(ink === '#ffffff' || ink === '#14171c')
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
