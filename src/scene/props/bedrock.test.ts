import { describe, expect, test } from 'bun:test'
import { Color } from 'three'
import { SCAPE_CONFIG } from '../config.ts'
import { bedrockShare } from '../landscape/terrain.ts'
import { BEDROCK_FRAGMENT, JOINTS, LICHEN_ZONES, jointInk, rockShare } from './bedrock.ts'


const { palette } = SCAPE_CONFIG

const shareOf = (hex: number): number => {
  const { r, g, b } = new Color(hex)
  return rockShare(r, g, b)
}

describe('bedrock', () => {
  test('finds the granite, the scree and the wet rock, and no soil, sand or leaf', () => {
    for (const stone of [ palette.bedrock, palette.scree, palette.seaRock ])
      expect(shareOf(stone)).toBeGreaterThan(0.95)

    for (const ground of [ palette.shore, palette.meadow, palette.moss, palette.heath, palette.track, palette.yard, palette.slob ])
      expect(shareOf(ground)).toBeLessThan(0.05)
  })

  test('a joint is never narrower than a pixel, and keeps its darkness in all', () => {
    for (const { gap } of JOINTS)
      for (const pixel of [ 0.01, 0.1, 0.5, 2 ]) {
        const { width, ink } = jointInk(gap, pixel)

        expect(width).toBeGreaterThanOrEqual(pixel)
        expect(width * ink).toBeCloseTo(gap, 10)
      }
  })

  test('the crusts stand in the order the spray sorts them: black, orange, grey', () => {
    expect(LICHEN_ZONES.black[1]).toBeLessThan(LICHEN_ZONES.orange[0])
    expect(LICHEN_ZONES.black[1]).toBeLessThan(LICHEN_ZONES.grey[0])
    expect(LICHEN_ZONES.orange[0]).toBeLessThan(LICHEN_ZONES.grey[0])
  })

  test('is the terrain variant of a program that exists, and reads no texture', () => {
    expect(BEDROCK_FRAGMENT).toContain('#ifdef USE_COLOR_ALPHA')
    expect(BEDROCK_FRAGMENT).not.toContain('texture2D')
  })
})

describe('bedrock share', () => {
  const walk = (relative: number, slope: number): number[] =>
    Array.from({ length: 1600 }, (_, i) => bedrockShare(relative, slope, i % 40 * 11.3, Math.floor(i / 40) * 11.3, 7319))
  const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length

  test('most of a shore is rock, and its coves keep their sand', () => {
    const shore = walk(0.4, 0.3)

    expect(mean(shore)).toBeGreaterThan(0.5)
    expect(shore.filter(v => v < 0.05).length).toBeGreaterThan(shore.length * 0.05)
  })

  test('climbs the foot of a steep bank, and leaves its top and a level meadow to the heath', () => {
    expect(mean(walk(3.5, 0.8))).toBeGreaterThan(0.5)
    expect(mean(walk(9, 0.8))).toBeLessThan(0.05)
    expect(mean(walk(5, 0.05))).toBeLessThan(0.02)
  })

  test('is the same rock every time', () => {
    expect(walk(1, 0.2)).toEqual(walk(1, 0.2))
  })
})
