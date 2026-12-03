import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { COAST_BEACH, OPEN_SEA, beachWidth, coastDepth, farCoastline } from './coastline.ts'
import { surveyFarShore } from './farshore.ts'
import { SHELF_FOOT, SHELF_WIDTH } from './shelf.ts'
import { MAX_DEPTH } from './shore-mask.ts'


describe('the far coast\'s waterline', () => {
  const shore = surveyFarShore(SCAPE_CONFIG)
  const coast = farCoastline(SCAPE_CONFIG, shore)

  test('is the same every build', () => {
    const again = farCoastline(SCAPE_CONFIG, shore)

    expect(Array.from(again.radius)).toEqual(Array.from(coast.radius))
    expect(Array.from(again.width)).toEqual(Array.from(coast.width))
  })

  test('stands on the coast\'s face, outside the inhabited world, on most of the horizon the land holds', () => {
    const standing = Array.from(coast.radius).filter(radius => radius < OPEN_SEA)

    expect(standing.length / coast.radius.length).toBeGreaterThan(shore.land * 0.6)
    expect(coast.nearest).toBeGreaterThan(SCAPE_CONFIG.archipelago.worldSize * 0.35)
    for (const radius of standing)
      expect(radius).toBeLessThan(shore.furthest)
  })

  test('every standing bearing has a shelf off it', () => {
    coast.radius.forEach((radius, index) => {
      if (radius < OPEN_SEA) {
        expect(coast.width[index]).toBeGreaterThanOrEqual(SHELF_WIDTH[0] - 1e-6)
        expect(coast.width[index]).toBeLessThanOrEqual(SHELF_WIDTH[1] + 1e-6)
      }
    })
  })
})

describe('the bed off the far coast', () => {
  test('is dry at the waterline, the shelf\'s foot past the beach, and saturated a shelf out', () => {
    for (const width of [ SHELF_WIDTH[0], 90, SHELF_WIDTH[1] ]) {
      const beach = beachWidth(width)

      expect(coastDepth(0, width)).toBe(0)
      expect(coastDepth(beach, width)).toBeCloseTo(SHELF_FOOT, 6)
      expect(coastDepth(beach + width, width)).toBeCloseTo(MAX_DEPTH, 6)
      expect(beach).toBeLessThanOrEqual(COAST_BEACH)
    }
  })

  test('only deepens going out to sea', () => {
    let last = -1

    for (let distance = -5; distance < 300; distance += 0.5) {
      const here = coastDepth(distance, 120)

      expect(here).toBeGreaterThanOrEqual(last)
      expect(here).toBeLessThanOrEqual(MAX_DEPTH)
      last = here
    }
  })
})
