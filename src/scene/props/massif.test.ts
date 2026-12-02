import { describe, expect, test } from 'bun:test'
import {
  MASSIF_FRAGMENT, MASSIF_MARK, TARN_LEVEL, crownField, massifAlpha, massifField, massifShare, noised,
} from './massif.ts'


const grid = (step: number, count: number): Array<[number, number]> =>
  Array.from({ length: count * count }, (_, i) => [ i % count * step - 600, Math.floor(i / count) * step + 400 ])

describe('massif', () => {
  test('the noise gradient is the derivative of its value', () => {
    for (const [ x, y ] of [[ 0.3, 0.7 ], [ 12.41, -3.9 ], [ -7.2, 5.55 ]]) {
      const [ v, dx, dy ] = noised(x, y)
      const e             = 1e-4
      expect(dx).toBeCloseTo((noised(x + e, y)[0] - v) / e, 2)
      expect(dy).toBeCloseTo((noised(x, y + e)[0] - v) / e, 2)
    }
  })

  test('the field is deterministic, its gradient the slope of its height', () => {
    const a = massifField(123.4, -56.7)
    expect(massifField(123.4, -56.7)).toEqual(a)

    const e     = 0.01
    const scale = (massifField(123.4 + e, -56.7).level - a.level) / e
    expect(a.gx / scale).toBeGreaterThan(0)
  })

  test('the faces lean like a fell, not a wall', () => {
    const slopes = grid(7.3, 120).map(([ x, z ]) => {
      const s = massifField(x, z)
      return Math.hypot(s.gx, s.gz)
    })
    const mean = slopes.reduce((sum, v) => sum + v, 0) / slopes.length
    expect(mean).toBeGreaterThan(0.15)
    expect(mean).toBeLessThan(0.8)
  })

  test('tarns fill a few hollows, not the moor', () => {
    const levels = grid(9.1, 140).map(([ x, z ]) => massifField(x, z).level)
    const wet    = levels.filter(level => level < TARN_LEVEL[1]).length / levels.length
    expect(wet).toBeGreaterThan(0.005)
    expect(wet).toBeLessThan(0.08)
  })

  test('a slope the pixel cannot hold is dropped, the cover is not', () => {
    const full  = massifField(40, 80)
    const broad = massifField(40, 80, [ 1, 0, 0, 0 ])
    expect(broad.level).toBe(full.level)
    expect(Math.hypot(broad.gx, broad.gz)).not.toBe(Math.hypot(full.gx, full.gz))
  })

  test('only the far coast carries the mark: an island alpha is no massif', () => {
    expect(massifShare(1).coarse).toBe(0)
    expect(massifShare(0.4).coarse).toBe(0)
    expect(massifShare(massifAlpha(0))).toEqual({ coarse: 1, stand: 0 })
    expect(massifShare(massifAlpha(0.7)).stand).toBeCloseTo(0.7, 6)
    expect(massifAlpha(2)).toBe(MASSIF_MARK + 1)
  })

  test('crowns have gaps between them', () => {
    const crowns = grid(0.7, 90).map(([ x, z ]) => crownField(x, z))
    expect(crowns.some(v => v === 0)).toBe(true)
    expect(crowns.some(v => v === 1)).toBe(true)
  })

  test('the fragment only runs on a marked vertex, and only in the alpha variant', () => {
    expect(MASSIF_FRAGMENT).toContain('#ifdef USE_COLOR_ALPHA')
    expect(MASSIF_FRAGMENT).toContain('vColor.a > 1.0')
  })
})
