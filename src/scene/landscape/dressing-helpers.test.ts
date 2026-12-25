import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { surveyArchipelago } from './archipelago.ts'
import { createGroundContact } from './dressing-helpers.ts'


describe('where a prop meets the ground', () => {
  const ground = createGroundContact(SCAPE_CONFIG, surveyArchipelago(SCAPE_CONFIG), 160)
  const water  = SCAPE_CONFIG.terrain.waterLevel
  const spots  = Array.from({ length: 81 * 81 }, (_, index) => ({ x: index % 81 * 2 - 80, z: Math.floor(index / 81) * 2 - 80 }))
  const dry    = spots.filter(({ x, z }) => ground.heightAt(x, z) > water + 0.6)
  const stands = (x: number, z: number): boolean => !ground.adrift([ x, ground.surfaceAt(x, z) - 0.025, z ])

  test('a yard keeps what stands on it', () => {
    for (const x of [ -8, 0, 8 ])
      for (const z of [ -8, 0, 8 ])
        expect(stands(x, z)).toBe(true)
  })

  test('nothing the rules saw on dry land is left standing metres under it', () => {
    const lost = dry.filter(({ x, z }) => ground.heightAt(x, z) - ground.surfaceAt(x, z) > 1)

    // There are such lips in this world: a birch on one was a crown afloat on the sound.
    expect(lost.length).toBeGreaterThan(0)
    expect(lost.length).toBeLessThan(dry.length * 0.05)
    for (const { x, z } of lost)
      expect(stands(x, z)).toBe(false)
  })

  test('what grows or is driven under water stays there', () => {
    for (const { x, z } of spots)
      if (ground.heightAt(x, z) <= water)
        expect(stands(x, z)).toBe(true)
  })
})
