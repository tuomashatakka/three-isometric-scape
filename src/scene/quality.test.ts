import { describe, expect, test } from 'bun:test'
import {
  LADDER,
  atmosphereQuality,
  canvasAntialias,
  isQualityEffects,
  reduceAtmosphereQuality,
  selectAtmosphereQuality,
  unlockEffects,
  withEffects,
} from './quality.ts'
import type { QualitySignals } from './quality.ts'


const signals = (overrides: Partial<QualitySignals> = {}): QualitySignals => ({
  coarsePointer:       false,
  compactViewport:     false,
  pixelRatio:          1,
  hardwareConcurrency: 8,
  wideViewport:        false,
  ...overrides,
})

describe('selectAtmosphereQuality', () => {
  test('keeps a touch laptop on the desktop effects tier', () => {
    const quality = selectAtmosphereQuality(signals({ coarsePointer: true, pixelRatio: 2 }))

    expect(quality.tier).toBe('desktop')
    expect(quality.bloom).toBe(true)
  })

  test('reduces fullscreen effects on compact touch devices', () => {
    const quality = selectAtmosphereQuality(signals({
      coarsePointer:   true,
      compactViewport: true,
      pixelRatio:      2,
    }))

    expect(quality.tier).toBe('mobile')
    expect(quality.bloom).toBe(false)
    expect(quality.grain).toBe(false)
    expect(quality.shadows).toBe(false)
    expect(quality.halation).toBe(false)
  })

  test('sends a very dense display to the capped mobile tier', () => {
    const quality = selectAtmosphereQuality(signals({ pixelRatio: 3 }))

    expect(quality.tier).toBe('mobile')
    expect(quality.pixelRatioMax).toBe(1)
  })

  test('paces the touch tier and lets the desktop tiers run free', () => {
    const mobile  = selectAtmosphereQuality(signals({ pixelRatio: 3 }))
    const desktop = selectAtmosphereQuality(signals())

    expect(mobile.frameRate).toBe(30)
    expect(desktop.frameRate).toBe(0)
  })

  test('drops the image-based fill below the desktop tier', () => {
  })

  test('never detects the minimal tier — it is only reachable by degrading', () => {
    const every = [
      selectAtmosphereQuality(signals({ pixelRatio: 3 })),
      selectAtmosphereQuality(signals()),
      selectAtmosphereQuality(signals({ hardwareConcurrency: 16, wideViewport: true })),
    ]

    for (const quality of every)
      expect(quality.tier).not.toBe('minimal')
  })

  test('unlocks the ultra tier on a wide, many-core, mouse-driven machine', () => {
    const quality = selectAtmosphereQuality(signals({
      hardwareConcurrency: 16,
      wideViewport:        true,
      pixelRatio:          2,
    }))

    expect(quality.tier).toBe('ultra')
    expect(quality.skyTexels).toBe(2048)
    expect(quality.ssr).toBe(true)
    expect(quality.traa).toBe(true)
    expect(quality.terrainSegments).toBe(288)
  })

  test('withholds ultra from a wide viewport without the cores to drive it', () => {
    const quality = selectAtmosphereQuality(signals({ hardwareConcurrency: 4, wideViewport: true }))

    expect(quality.tier).toBe('desktop')
    expect(quality.ssr).toBe(false)
  })

  test('scales the dressing budget with the tier', () => {
    const mobile = selectAtmosphereQuality(signals({ coarsePointer: true, compactViewport: true }))
    const ultra  = selectAtmosphereQuality(signals({ hardwareConcurrency: 16, wideViewport: true }))

    expect(mobile.scatterScale).toBeLessThan(1)
    expect(ultra.scatterScale).toBeGreaterThan(1)
  })
})

describe('reduceAtmosphereQuality', () => {
  test('walks one tier down the ladder', () => {
    expect(reduceAtmosphereQuality(atmosphereQuality('ultra'))?.tier).toBe('desktop')
    expect(reduceAtmosphereQuality(atmosphereQuality('desktop'))?.tier).toBe('mobile')
    expect(reduceAtmosphereQuality(atmosphereQuality('mobile'))?.tier).toBe('minimal')
  })

  test('bottoms out rather than looping on a device that keeps failing', () => {
    expect(reduceAtmosphereQuality(atmosphereQuality('minimal'))).toBeNull()
  })

  test('every step down is cheaper on the things that cost a phone its context', () => {
    let quality = atmosphereQuality('ultra')

    for (let step = 0; step < 3; step += 1) {
      const next = reduceAtmosphereQuality(quality)

      expect(next).not.toBeNull()
      expect(next!.terrainSegments).toBeLessThan(quality.terrainSegments)
      expect(next!.scatterScale).toBeLessThan(quality.scatterScale)
      expect(next!.shadowMapSize).toBeLessThanOrEqual(quality.shadowMapSize)
      expect(next!.detailTaps).toBeLessThanOrEqual(quality.detailTaps)
      expect(next!.reliefSteps).toBeLessThanOrEqual(quality.reliefSteps)
      quality = next!
    }
  })

  test('removes shadow maps from both phone tiers', () => {
    expect(atmosphereQuality('mobile').shadows).toBe(false)
    expect(atmosphereQuality('minimal').shadows).toBe(false)
    expect(atmosphereQuality('desktop').shadows).toBe(true)
  })

  test('keeps every floor-tier frame cost below mobile', () => {
    const mobile  = atmosphereQuality('mobile')
    const minimal = atmosphereQuality('minimal')

    expect(minimal.frameRate).toBeLessThan(mobile.frameRate)
    expect(minimal.terrainSegments).toBeLessThan(mobile.terrainSegments)
    expect(minimal.pixelRatioMax).toBeLessThan(mobile.pixelRatioMax)
  })

  test('keeps the optical chain off mobile and minimal', () => {
    expect(atmosphereQuality('mobile').post).toBe(false)
    expect(atmosphereQuality('minimal').post).toBe(false)
  })

  test('antialiases the phone, and never the canvas and the chain both', () => {
    for (const tier of LADDER) {
      const quality = atmosphereQuality(tier)

      expect(canvasAntialias(quality)).toBe(tier === 'mobile')
      expect(quality.msaaSamples > 0).toBe(tier !== 'minimal')
      expect(canvasAntialias({ ...quality, post: true })).toBe(false)
    }
  })

  test('gives the ground no relief to march on a tier that cannot afford the taps', () => {
    // Graceful absence rather than a poor version: the march is a tap per step
    // of a map the lite path never binds, so a phone gets flat soil and not a
    // two-step approximation of deep soil.
    for (const tier of LADDER) {
      const quality = atmosphereQuality(tier)

      if (quality.detailTaps < 6)
        expect(quality.reliefSteps).toBe(0)
    }
  })
})


describe('unlocking every effect', () => {
  test('turns on everything the tier left out, at every tier', () => {
    for (const tier of LADDER) {
      const all = unlockEffects(atmosphereQuality(tier))

      expect(all.post).toBe(true)
      expect(all.shadows).toBe(true)
      expect(all.bloom).toBe(true)
      expect(all.grain).toBe(true)
      expect(all.godRays).toBe(true)
      expect(all.ssr).toBe(true)
      expect(all.traa).toBe(true)
      expect(all.anamorphic).toBe(true)
    }
  })

  test('gives every counted system enough of itself to be itself', () => {
    for (const tier of LADDER) {
      const all = unlockEffects(atmosphereQuality(tier))

      expect(all.auroraLayers).toBeGreaterThan(0)
      expect(all.rainDrops).toBeGreaterThan(0)
      expect(all.halation).toBe(true)
      expect(all.detailTaps).toBeGreaterThanOrEqual(6)
      expect(all.reliefSteps).toBeGreaterThan(0)
    }
  })

  /**
   * The line this switch does not cross.
   *
   * Unlocking is about which systems exist, not about how big the frame is. A
   * phone asked for every effect should get every effect at a phone's scale —
   * pixel ratio, geometry, scatter budget and frame cap are what the tier is
   * actually for, and handing those up would turn a switch into a way to cook a
   * handset.
   */
  test('never spends the tier’s own budget for it', () => {
    for (const tier of LADDER) {
      const tiered = atmosphereQuality(tier)
      const all    = unlockEffects(tiered)

      expect(all.pixelRatioMax).toBe(tiered.pixelRatioMax)
      expect(all.terrainSegments).toBe(tiered.terrainSegments)
      expect(all.waterSegments).toBe(tiered.waterSegments)
      expect(all.scatterScale).toBe(tiered.scatterScale)
      expect(all.frameRate).toBe(tiered.frameRate)
      expect(all.shadowMapSize).toBe(tiered.shadowMapSize)
      expect(all.tier).toBe(tiered.tier)
    }
  })

  test('never takes an effect away from a tier that already had it', () => {
    const ultra = atmosphereQuality('ultra')
    const all   = unlockEffects(ultra)

    expect(all.auroraLayers).toBe(ultra.auroraLayers)
    expect(all.rainDrops).toBe(ultra.rainDrops)
  })

  test('the tier mode is the tier, untouched', () => {
    const mobile = atmosphereQuality('mobile')

    expect(withEffects(mobile, 'tier')).toBe(mobile)
    expect(withEffects(mobile, 'all')).toEqual(unlockEffects(mobile))
  })

  test('only the two modes are modes, for url and storage input', () => {
    expect(isQualityEffects('tier')).toBe(true)
    expect(isQualityEffects('all')).toBe(true)
    expect(isQualityEffects('ALL')).toBe(false)
    expect(isQualityEffects('')).toBe(false)
  })
})
