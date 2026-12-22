import { describe, expect, test } from 'bun:test'
import { gradientNoise } from '../noise.ts'
import { ICE_BEARING, ROUGH_FLOOR, landRelief } from './landform.ts'


const SEED = 7_319
const COS  = Math.cos(ICE_BEARING)
const SIN  = Math.sin(ICE_BEARING)

/** Every relief on a wide grid. */
function survey (step: number, visit: (x: number, z: number, height: number) => void): void {
  for (let x = -400; x <= 400; x += step)
    for (let z = -400; z <= 400; z += step)
      visit(x, z, landRelief(x, z, SEED))
}

describe('the ground the ice left', () => {
  test('is a function of the place and the seed, and of nothing else', () => {
    expect(landRelief(31.5, -12.25, SEED)).toBe(landRelief(31.5, -12.25, SEED))
    expect(landRelief(31.5, -12.25, SEED)).not.toBe(landRelief(31.5, -12.25, SEED + 1))
  })

  test('stays within the amplitude it is a share of', () => {
    survey(9, (_x, _z, height) => expect(Math.abs(height)).toBeLessThan(0.85))
  })

  test('lies along the flow: it falls faster across the ice than with it', () => {
    let along  = 0
    let across = 0

    survey(11, (x, z, height) => {
      along  += Math.abs(landRelief(x + COS * 3, z + SIN * 3, SEED) - height)
      across += Math.abs(landRelief(x - SIN * 3, z + COS * 3, SEED) - height)
    })
    expect(across).toBeGreaterThan(along * 1.25)
  })

  test('is smooth in the filled hollows and rough on the tops', () => {
    let low   = 0
    let lows  = 0
    let high  = 0
    let highs = 0

    survey(7, (x, z, height) => {
      const bump = Math.abs((landRelief(x + 2, z, SEED) + landRelief(x - 2, z, SEED) + landRelief(x, z + 2, SEED) + landRelief(x, z - 2, SEED)) / 4 - height)

      if (height < -0.42) {
        low  += bump
        lows += 1
      }
      if (height > 0.42) {
        high  += bump
        highs += 1
      }
    })
    expect(low / lows).toBeLessThan(high / highs * (ROUGH_FLOOR + 0.35))
  })

  test('gradient noise has no height at its lattice, so no hill sits on it', () => {
    for (let x = -4; x <= 4; x += 1)
      for (let z = -4; z <= 4; z += 1)
        expect(Math.abs(gradientNoise(x, z, SEED))).toBe(0)
  })
})
