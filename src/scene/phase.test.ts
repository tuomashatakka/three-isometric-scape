import { describe, expect, test } from 'bun:test'
import { AIR_GLOW_LIMIT, AIR_LIFT_LIMIT, airBeamShare, airGlow, airLift, airPhase, henyeyGreenstein, rayleighPhase } from './phase.ts'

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

  test('the lean is bounded, in clear air too, and zero under the horizon', () => {
    for (const cosine of [ -1, -0.5, 0, 0.5, 0.99, 1 ]) {
      const glow = airGlow(cosine, 1, 0.3)
      expect(glow).toBeLessThanOrEqual(AIR_GLOW_LIMIT[0])
      expect(glow).toBeGreaterThanOrEqual(-AIR_GLOW_LIMIT[1])
      expect(Math.abs(airGlow(cosine, 0, 0.3))).toBeLessThanOrEqual(AIR_GLOW_LIMIT[0])
      expect(Math.abs(airGlow(cosine, 1, -0.2))).toBe(0)
    }
  })

  test('a haze into a low sun is brighter than the same haze with the sun behind', () => {
    expect(airLift(0.82, 0.8, 0.05)).toBeGreaterThan(1.1)
    expect(airLift(-0.8, 0.8, 0.05)).toBeLessThan(0.95)
    // An isometric noon sees the air side-lit, where every phase is at its
    // least: darker than the horizon, which is what keeps a wide noon clear.
    expect(airLift(0.2, 0.6, 0.67)).toBeLessThan(0.8)
  })

  test('a shut front takes the bearing out of the air: no lean and no lift', () => {
    for (const cosine of [ -0.9, 0, 0.82 ]) {
      expect(airLift(cosine, 0.8, 0.05, airBeamShare(0.5, 0))).toBe(1)
      expect(Math.abs(airGlow(cosine, 0.8, 0.05, airBeamShare(0.5, 0)))).toBe(0)
      expect(Math.abs(airLift(cosine, 0.8, 0.05, airBeamShare(0.5, 0.5)) - 1)).toBeLessThan(Math.abs(airLift(cosine, 0.8, 0.05, airBeamShare(0.5)) - 1) + 1e-9)
    }
  })

  test('the lift is bounded and is 1 under the horizon', () => {
    for (const cosine of [ -1, -0.5, 0, 0.5, 0.99, 1 ]) {
      expect(airLift(cosine, 1, 0.3)).toBeLessThanOrEqual(AIR_LIFT_LIMIT[0])
      expect(airLift(cosine, 1, 0.3)).toBeGreaterThanOrEqual(AIR_LIFT_LIMIT[1])
      expect(airLift(cosine, 1, -0.2)).toBe(1)
    }
  })

  test('the beam is four fifths of a clear sky\'s air light and a deck takes its share', () => {
    expect(airBeamShare(0)).toBeGreaterThan(0.75)
    expect(airBeamShare(0)).toBeLessThan(0.85)
    expect(airBeamShare(1)).toBeLessThan(airBeamShare(0.5))
    expect(airBeamShare(0.5, 0)).toBe(0)
  })
})
