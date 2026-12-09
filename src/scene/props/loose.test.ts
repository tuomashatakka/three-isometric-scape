import { describe, expect, test } from 'bun:test'
import { LOOSE_LOBE, LOOSE_NORMAL_VERTEX, LOOSE_OVAL, LOOSE_SQUAT, looseRoll, looseWarp, pcg } from './loose.ts'


describe('the loose outline', () => {
  test('the roll is a pure function of the instance colour', () => {
    expect(looseRoll(0.93, 0.95, 0.97)).toEqual(looseRoll(0.93, 0.95, 0.97))
    expect(looseRoll(0.93, 0.95, 0.97)).not.toEqual(looseRoll(0.931, 0.95, 0.97))
    expect(pcg(0)).toBe(pcg(0))
  })

  test('no two of a field of plates are cut alike', () => {
    const outlines = new Set<string>()
    for (let i = 0; i < 200; i += 1) {
      const shade = 0.9 + i * 0.0007
      outlines.add(looseRoll(shade, shade, shade).join(','))
    }
    expect(outlines.size).toBeGreaterThan(195)
  })

  test('stays within its amplitudes at every bearing, and the rolls spread both ways', () => {
    let low  = Infinity
    let high = -Infinity
    for (let i = 0; i < 400; i += 1) {
      const roll = looseRoll(0.5 + i * 0.001, 0.6, 0.7)
      for (let bearing = -Math.PI; bearing < Math.PI; bearing += 0.2) {
        const { radial, lift } = looseWarp(roll, bearing)
        expect(Math.abs(radial - 1)).toBeLessThanOrEqual(LOOSE_OVAL + LOOSE_LOBE + 1e-9)
        expect(Math.abs(lift - 1)).toBeLessThanOrEqual(LOOSE_SQUAT + 1e-9)
        low  = Math.min(low, radial)
        high = Math.max(high, radial)
      }
    }
    expect(low).toBeLessThan(1 - LOOSE_OVAL * 0.6)
    expect(high).toBeGreaterThan(1 + LOOSE_OVAL * 0.6)
  })

  test('only a program with an instance colour is bent', () => {
    expect(LOOSE_NORMAL_VERTEX).toContain('#ifdef USE_INSTANCING_COLOR')
    expect(LOOSE_NORMAL_VERTEX).toContain('floatBitsToUint(instanceColor.r)')
  })
})
