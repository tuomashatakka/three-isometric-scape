import { describe, expect, test } from 'bun:test'
import { DRIFT_COVER, WATER_FLOES_GLSL, floeShare, youngIce } from './water-ice.ts'


describe('the sheet is floes', () => {
  test('a shut bay is shut at the bank and has leads off it', () => {
    expect(floeShare(1, 0.15)).toBe(1)
    expect(floeShare(1, 1)).toBeCloseTo(DRIFT_COVER, 9)
  })

  test('no front, no ice, whatever the floes say', () => {
    expect(floeShare(0, 0.3)).toBe(0)
    expect(WATER_FLOES_GLSL).toContain('return vec3(0.0);')
  })

  test('a plate has a thickness: relief, a side and a foot, at both sizes', () => {
    for (const part of [ 'floeLean', 'floeWall', 'floeFoot' ])
      expect(WATER_FLOES_GLSL).toContain(`${part} =`)
    expect(WATER_FLOES_GLSL.match(/= scapePlate\(/g)).toHaveLength(2)
  })

  test('a lead is open among drift ice and skinned over in the fast ice', () => {
    expect(youngIce(floeShare(1, 1))).toBe(0)
    expect(youngIce(floeShare(1, 0.1))).toBe(1)
  })
})
