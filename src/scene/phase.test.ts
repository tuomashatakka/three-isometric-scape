import { describe, expect, test } from 'bun:test'
import { AIR_GLOW_LIMIT, airGlow, airPhase, henyeyGreenstein, rayleighPhase } from './phase.ts'

/** Integrate a phase over the sphere, in units of 4π. */
function mean (phase: (cosine: number) => number): number {
  const steps = 4000
  let sum = 0

  for (let i = 0; i < steps; i += 1)
    sum += phase(-1 + (i + 0.5) * 2 / steps)

  return sum / steps
}

describe('phase', () => {
  test('every phase is normalised over the sphere', () => {
    expect(mean(rayleighPhase)).toBeCloseTo(1, 3)
    expect(mean(c => henyeyGreenstein(c, 0.72))).toBeCloseTo(1, 2)
    expect(mean(c => airPhase(c, 0.5))).toBeCloseTo(1, 2)
  })

  test('a haze throws its light forward, clear air does not prefer a side', () => {
    expect(airPhase(0.9, 1)).toBeGreaterThan(airPhase(-0.9, 1) * 10)
    expect(airPhase(0.9, 0)).toBeCloseTo(airPhase(-0.9, 0), 9)
  })

  test('a low sun ahead turns the air toward the sun, a high one toward the dome', () => {
    // An isometric eye looks down ~35°: the ray toward a sun on the horizon
    // ahead is ~0.82 off the beam, a noon sun ahead is nearly square to it.
    expect(airGlow(0.82, 0.8, 0.02)).toBeGreaterThan(0.1)
    expect(airGlow(0.09, 0.8, 0.77)).toBeLessThan(0)
    expect(airGlow(-0.95, 0.8, 0.5)).toBeLessThan(0)
  })

  test('the lean is bounded, zero without haze and zero under the horizon', () => {
    for (const cosine of [ -1, -0.5, 0, 0.5, 0.99, 1 ]) {
      const glow = airGlow(cosine, 1, 0.3)
      expect(glow).toBeLessThanOrEqual(AIR_GLOW_LIMIT[0])
      expect(glow).toBeGreaterThanOrEqual(-AIR_GLOW_LIMIT[1])
      expect(Math.abs(airGlow(cosine, 0, 0.3))).toBe(0)
      expect(Math.abs(airGlow(cosine, 1, -0.2))).toBe(0)
    }
  })
})
