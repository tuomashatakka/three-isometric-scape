import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { WATER_ROOST_GLSL } from './roost.ts'
import { SHELF_FOOT, shelfDepth } from './shelf.ts'
import { MAX_DEPTH } from './shore-mask.ts'
import { SURF_BACK, SURF_FACE, SURF_FRONT, SURF_MEAN, SURF_SETS, WASH_REACH, WATER_LACE_GLSL, WATER_SURF_GLSL, surfFoam, surfReach, surfSlope, surfTrain } from './water-surf.ts'


describe('the surf is lines, not a band', () => {
  const reach  = surfReach(SCAPE_CONFIG.water) * MAX_DEPTH
  const depths = Array.from({ length: 2000 }, (_, i) => (i + 0.5) / 2000 * reach)

  test('a coast shows a few crests between the waterline and the break', () => {
    expect(surfTrain(0)).toBe(0)
    expect(surfTrain(reach)).toBeGreaterThan(2)
    expect(surfTrain(reach)).toBeLessThan(8)
  })

  test('the phase only climbs with the depth, so a crest never doubles back', () => {
    for (let i = 1; i < depths.length; i += 1)
      expect(surfTrain(depths[i])).toBeGreaterThan(surfTrain(depths[i - 1]))
  })

  // The defect this replaced: every depth inside the break was a share white.
  test('most of the water inside the break is water', () => {
    const white = depths.filter(depth => surfFoam(surfTrain(depth) % 1) > 0.5).length / depths.length

    expect(white).toBeGreaterThan(0.01)
    expect(white).toBeLessThan(0.2)
  })

  test('a frame too wide for the lines draws the foam they average to', () => {
    const steps = 4000
    const mean  = Array.from({ length: steps }, (_, i) => surfFoam((i + 0.5) / steps)).reduce((a, b) => a + b, 0) / steps

    expect(SURF_MEAN).toBeCloseTo(mean, 1)
  })

  test('the ordinary set breaks on the inner bank, and only the biggest out on the shelf', () => {
    const [ least, most, rare ] = SURF_SETS

    expect(reach * (least + most * 0.5)).toBeLessThan(SHELF_FOOT)
    expect(reach * (least + most + rare)).toBeGreaterThan(2 * SHELF_FOOT)
  })

  test('the wash covers the first metres of the shelf where the swell comes in, and none of it in the lee', () => {
    const out = (metres: number): number => {
      let distance = 0

      while (shelfDepth(distance, 120, MAX_DEPTH) < SHELF_FOOT + metres)
        distance += 0.1
      return distance
    }

    expect(WASH_REACH[0]).toBeLessThan(0)
    expect(out(WASH_REACH[1])).toBeGreaterThan(4)
    expect(out(WASH_REACH[1])).toBeLessThan(30)
  })

  test('a flat sea breaks on nothing', () => {
    expect(surfReach({ ...SCAPE_CONFIG.water, state: 0 })).toBe(0)
  })

  test('the surf and the race are torn by one lace, whose reads carry their own derivatives', () => {
    expect(WATER_SURF_GLSL).toContain('scapeLace(')
    expect(WATER_ROOST_GLSL).toContain('scapeLace(')
    expect(WATER_LACE_GLSL).not.toContain('texture2D(')
  })

  test('a breaker is a wave: a steep face, a long back, and no step at the crest', () => {
    const ages  = Array.from({ length: 1000 }, (_, i) => i / 1000)
    const faces = ages.filter(age => surfSlope(age) > 0)
    const backs = ages.filter(age => surfSlope(age) < 0)

    expect(Math.max(...ages.map(surfSlope))).toBeCloseTo(SURF_FACE, 2)
    expect(SURF_FACE).toBeGreaterThan(2 * SURF_BACK - 1e-9)
    expect(Math.min(...faces)).toBeGreaterThanOrEqual(1 - SURF_FRONT)
    expect(backs.length).toBeGreaterThan(2 * faces.length)
    expect(surfSlope(0.9999)).toBeLessThan(0.01)
  })

  test('the crests take the swell\'s run and not only the depth, so no skerry wears rings', () => {
    expect(WATER_SURF_GLSL).toContain('- dot(ground, uSwell)')
  })

  // A crest was one width from end to end, with round ends: a worm.
  test('a crest is drawn to a point: the less it has broken, the narrower and fainter its white', () => {
    const width = (broken: number): number => Array.from({ length: 1000 }, (_, i) => surfFoam(i / 1000, broken)).filter(foam => foam > 0.1).length

    expect(width(0)).toBe(0)
    expect(width(0.3)).toBeLessThan(width(1) / 3)
    for (let broken = 0.1; broken <= 1; broken += 0.1)
      expect(width(broken)).toBeGreaterThanOrEqual(width(broken - 0.1))
  })

  test('a frame too wide for the lace still tears the crests', () => {
    expect(WATER_SURF_GLSL).toContain('foam *= tear')
  })
})
