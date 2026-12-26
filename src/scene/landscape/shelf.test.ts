import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { surveyArchipelago } from './archipelago.ts'
import { MAX_DEPTH, bakeDepthGrid } from './shore-mask.ts'
import { SHELF_FOOT, SHELF_WIDTH, distanceField, shelfDepth, shelfWidth, shelveDepth } from './shelf.ts'


const SIZE = 160
const SPAN = 1520

describe('the shelf', () => {
  const plan    = bakeDepthGrid(SCAPE_CONFIG, surveyArchipelago(SCAPE_CONFIG).field, SPAN, SIZE)
  const shelved = shelveDepth(plan, SIZE, SPAN, MAX_DEPTH, SCAPE_CONFIG.seed)

  test('only ever makes the water shallower, and never dry', () => {
    for (let i = 0; i < plan.length; i += 1) {
      expect(shelved[i]).toBeLessThanOrEqual(plan[i])
      if (plan[i] > SHELF_FOOT / MAX_DEPTH)
        expect(shelved[i]).toBeGreaterThanOrEqual(SHELF_FOOT / MAX_DEPTH - 1e-6)
    }
  })

  // The claim the run is built on: the field is a bathtub (deep within a cell
  // of every coast), and the shelf puts a ring of shallow water round it that
  // the body can see. Stated as a share of the sea.
  test('rings the islands with water the body can see the bed through', () => {
    const shallow = (grid: Float32Array): number =>
      grid.filter(d => d > 0 && d < 0.75).length / grid.filter(d => d > 0).length

    expect(shallow(plan)).toBeLessThan(0.03)
    expect(shallow(shelved)).toBeGreaterThan(2 * shallow(plan) + 0.03)
  })

  test('falls from the foot to the saturation over its width', () => {
    expect(shelfDepth(0, 80, MAX_DEPTH)).toBeCloseTo(SHELF_FOOT, 5)
    expect(shelfDepth(80, 80, MAX_DEPTH)).toBeCloseTo(MAX_DEPTH, 5)
    expect(shelfDepth(20, 80, MAX_DEPTH)).toBeLessThan(shelfDepth(40, 80, MAX_DEPTH))
  })

  test('is broad off one shore and steep-to off another', () => {
    const widths = Array.from({ length: 400 }, (_, i) => shelfWidth(i % 20 * 77, Math.floor(i / 20) * 77, SCAPE_CONFIG.seed))

    expect(Math.min(...widths)).toBeGreaterThanOrEqual(SHELF_WIDTH[0])
    expect(Math.max(...widths)).toBeLessThanOrEqual(SHELF_WIDTH[1])
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(60)
  })

  test('two bakes agree byte for byte', () => {
    expect(shelveDepth(plan, SIZE, SPAN, MAX_DEPTH, SCAPE_CONFIG.seed)).toEqual(shelved)
  })

  test('its distance is euclidean, so its level sets are circles and not octagons', () => {
    const size  = 65
    const field = distanceField(slot => slot === 32 * size + 32, size)

    for (let i = 0; i < field.length; i += 1)
      expect(field[i]).toBeCloseTo(Math.sqrt((i % size - 32) ** 2 + (Math.floor(i / size) - 32) ** 2), 4)
  })

  test('its distance matches a search over every source, and is infinite with none', () => {
    const size    = 24
    const sources = [ 5, 77, 210, 401, 402, 570 ]
    const field   = distanceField(slot => sources.includes(slot), size)

    for (let i = 0; i < field.length; i += 1)
      expect(field[i]).toBeCloseTo(Math.min(...sources.map(s =>
        Math.sqrt((i % size - s % size) ** 2 + (Math.floor(i / size) - Math.floor(s / size)) ** 2))), 4)
    expect(distanceField(() => false, 4).every(d => d === Number.POSITIVE_INFINITY)).toBe(true)
  })
})
