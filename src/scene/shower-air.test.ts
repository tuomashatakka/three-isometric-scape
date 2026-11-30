import { describe, expect, test } from 'bun:test'
import { fallExtinction, packFogFar, showerExtinction, unpackFogFar } from './aerial.ts'
import { COVER_RAIN, FAIR_COVER, skyCover } from './cloud-shadow.ts'
import { SCAPE_CONFIG } from './config.ts'

/** Koschmieder: the distance at which a black target fades into the sky at 2 % contrast. */
const visibility = (sigma: number): number => 3.912 / sigma

describe('the shower closes the distance', () => {
  test('a dry sky takes nothing, and a fall only ever shortens the haze', () => {
    expect(fallExtinction(0, 0)).toBe(0)
    expect(showerExtinction(1000, 0, 0)).toBeCloseTo(1000, 6)
    for (const fall of [ 0.1, 0.4, 1 ])
      for (const sleet of [ 0, 0.5, 1 ])
        expect(showerExtinction(1000, fall, sleet)).toBeLessThan(1000)
  })

  test('rain sees kilometres and snow hundreds of metres, as measured', () => {
    // A full fall of rain (8 mm/h): a few kilometres. Half of it: farther.
    expect(visibility(fallExtinction(1, 0))).toBeGreaterThan(2000)
    expect(visibility(fallExtinction(1, 0))).toBeLessThan(4000)
    expect(visibility(fallExtinction(0.5, 0))).toBeGreaterThan(visibility(fallExtinction(1, 0)))
    // The same fall frozen: under a kilometre.
    expect(visibility(fallExtinction(1, 1))).toBeLessThan(1000)
    expect(visibility(fallExtinction(1, 1))).toBeGreaterThan(300)
  })

  test('hail adds to the rain and a heavier fall is always thicker', () => {
    expect(fallExtinction(0.5, 0, 0.5)).toBeGreaterThan(fallExtinction(0.5, 0, 0))

    let last = 0
    for (let fall = 0.05; fall <= 1; fall += 0.05) {
      const sigma = fallExtinction(fall, 0.3)
      expect(sigma).toBeGreaterThan(last)
      last = sigma
    }
  })

  test('the shortest shower length still packs into fogFar beside the smoke', () => {
    const far = showerExtinction(240, 1, 1, 1)
    expect(far).toBeGreaterThan(1)
    expect(unpackFogFar(packFogFar(far, 0.5)).far).toBe(Math.round(far))
  })
})

describe('the deck closes with the rain', () => {
  test('the authored rain leaves the authored cover exactly where it was', () => {
    expect(SCAPE_CONFIG.weather.rain).toBe(COVER_RAIN)
    expect(skyCover(SCAPE_CONFIG.atmosphere.cloudCover, COVER_RAIN)).toBeCloseTo(SCAPE_CONFIG.atmosphere.cloudCover, 9)
  })

  test('a dry week keeps fair-weather cloud, and the cover never leaves 0..1', () => {
    expect(skyCover(0.5, 0)).toBeCloseTo(0.5 * FAIR_COVER, 9)
    expect(skyCover(0, 1)).toBe(0)
    expect(skyCover(1, 1)).toBe(1)
    expect(skyCover(0.5, 1)).toBeGreaterThan(skyCover(0.5, 0.5))
  })
})
