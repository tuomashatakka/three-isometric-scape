import { describe, expect, test } from 'bun:test'
import { BoxGeometry, Matrix4 } from 'three'
import { CASTER_SPAN, CASTER_STRIDE, propCaster, castersAlong, fillAcross } from './casters.ts'


describe('casters', () => {
  test('a run is cut into spans no longer than CASTER_SPAN, at half its height, and a drowned station breaks it', () => {
    const stations = Array.from({ length: 11 }, (_, i) => ({ x: i, y: i === 6 ? -5 : 0, z: 0 }))
    const casters  = castersAlong(stations, 1.2, 0.3, false, 0)

    expect(casters.length % CASTER_STRIDE).toBe(0)
    for (let at = 0; at < casters.length; at += CASTER_STRIDE) {
      expect(Math.abs(casters[at + 4] - casters[at])).toBeLessThanOrEqual(CASTER_SPAN)
      expect(casters[at + 1]).toBeCloseTo(0.6, 9)
      expect(casters[at + 3]).toBeCloseTo(0.6, 9)
      expect(casters[at + 7]).toBe(0.3)
      expect(casters[at] < 6 && casters[at + 4] > 6).toBe(false)
    }
  })

  test('a closed run joins its last station to its first', () => {
    const square  = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 2, y: 0, z: 2 }, { x: 0, y: 0, z: 2 }]
    const casters = castersAlong(square, 1, 1, true)

    expect(casters[casters.length - 4]).toBe(0)
    expect(casters[casters.length - 2]).toBe(0)
  })

  test('a solid box is full, and its caster runs along its long side, turned and moved with it', () => {
    const slab   = new BoxGeometry(4, 1, 0.5)
    const matrix = new Matrix4().makeRotationY(Math.PI / 2)
      .setPosition(10, 0, 0)
    const c      = propCaster(slab, matrix)

    expect(fillAcross(slab, 2, 4)).toBeCloseTo(1, 6)
    expect(c[3]).toBeCloseTo(0.5, 6)
    expect(c[7]).toBeCloseTo(1, 6)
    expect(c[0]).toBeCloseTo(10, 6)
    expect(Math.abs(c[2] - c[6])).toBeCloseTo(3, 6)
  })
})
