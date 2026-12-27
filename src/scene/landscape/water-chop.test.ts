import { describe, expect, test } from 'bun:test'
import { WATER_CHOP_GLSL, CHOP_SPAN, chopSlope, chopSteepness, chopWindow } from './water-chop.ts'
import { WATER_SWELL_GLSL } from './swell.ts'


describe('the wind sea is in every frame', () => {
  test('a frame that can hold a wave draws some, none under a few pixels', () => {
    // 800 pixels across the phone's frame.
    for (let frame = 60; frame <= 700; frame *= 1.1) {
      const { length } = chopWindow(frame)

      expect(length / (frame / 800)).toBeGreaterThan(4)
      expect(frame / length).toBeGreaterThan(20)
    }
  })

  test('the window never jumps: the octave leaving has no weight when the rung turns', () => {
    const carried = (frame: number): Map<number, number> => {
      const { length, weights } = chopWindow(frame)

      return new Map(weights.map((weight, i) => [ length * 2 ** i, weight ]))
    }

    for (let frame = 80; frame < 700; frame += 1) {
      const now  = carried(frame)
      const then = carried(frame + 1)

      for (const length of new Set([ ...now.keys(), ...then.keys() ]))
        expect(Math.abs((now.get(length) ?? 0) - (then.get(length) ?? 0))).toBeLessThan(0.05)
    }
  })

  test('no wave is longer than the sound can raise, and the long ones lie flat', () => {
    expect(chopWindow(1e5).length * 4).toBeLessThanOrEqual(CHOP_SPAN[1])
    expect(chopSteepness(1)).toBeGreaterThan(0.95)
    expect(chopSteepness(32)).toBeLessThan(0.1)
  })

  test('a wave is level on average, and its trough is longer than its crest', () => {
    const steps  = 4000
    const phases = Array.from({ length: steps }, (_, i) => i / steps * Math.PI * 2)
    const mean   = phases.reduce((sum, phase) => sum + chopSlope(phase), 0) / steps

    expect(Math.abs(mean)).toBeLessThan(1e-9)
    expect(phases.filter(phase => Math.exp(Math.sin(phase) - 1) < 0.5).length).toBeGreaterThan(steps / 2)
  })

  test('the chop and the swell both run down the wind', () => {
    expect(WATER_CHOP_GLSL).toContain('- clock *')
    expect(WATER_SWELL_GLSL).toMatch(/uSwellK \* [\d.]+ - uWaveTime/)
  })
})
