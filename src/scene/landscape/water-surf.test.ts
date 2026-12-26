import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { WATER_ROOST_GLSL } from './roost.ts'
import { MAX_DEPTH } from './shore-mask.ts'
import { SURF_MEAN, WATER_LACE_GLSL, WATER_SURF_GLSL, surfFoam, surfReach, surfTrain } from './water-surf.ts'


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

  test('a flat sea breaks on nothing', () => {
    expect(surfReach({ ...SCAPE_CONFIG.water, state: 0 })).toBe(0)
  })

  test('the surf and the race are torn by one lace, whose reads carry their own derivatives', () => {
    expect(WATER_SURF_GLSL).toContain('scapeLace(')
    expect(WATER_ROOST_GLSL).toContain('scapeLace(')
    expect(WATER_LACE_GLSL).not.toContain('texture2D(')
  })
})
