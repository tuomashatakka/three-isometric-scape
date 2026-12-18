import { describe, expect, it } from 'bun:test'
import { ShaderChunk } from 'three'
import {
  CANOPY_EYE, CANOPY_LIMIT, CANOPY_REF, FOLIAGE_TRANSMIT, ROUGH_LIFT, ROUGH_LIMIT, SNOW_KEY,
  SURGE_WIDTH, HOTSPOT_WIDTH, SURGE_AMPLITUDE, TRANSMIT_FILTER, TRANSMIT_FRAGMENT,
  canopyGain, diffuseLighting, hotspot, roughGain, transmitted,
} from './diffuse.ts'
import { FLAT_GATE } from './material.ts'


describe('a canopy, not a plate', () => {
  it('is lambert where the sun stands as high as the isometric eye over level ground, at a right-angle phase', () => {
    expect(canopyGain(CANOPY_EYE, CANOPY_EYE, 0)).toBeCloseTo(1, 6)
    expect(CANOPY_REF).toBeCloseTo(2 * Math.sin(35.264 * Math.PI / 180), 2)
  })

  it('is flatter to the light than a plate: a grazed bank keeps more, a high sun a little less', () => {
    expect(canopyGain(0.15, CANOPY_EYE, 0)).toBeGreaterThan(1.3)
    expect(canopyGain(0.95, CANOPY_EYE, 0)).toBeLessThan(1)
    expect(canopyGain(0.01, 0.01, 0)).toBeLessThanOrEqual(CANOPY_LIMIT * hotspot(0) + 1e-9)
  })

  it('takes nothing from a face the light does not reach', () => {
    expect(canopyGain(0, CANOPY_EYE, 1)).toBe(1)
  })

  it('brightens round the antisolar point and dims into the sun, one at a right angle', () => {
    expect(hotspot(0)).toBeCloseTo(1, 6)
    expect(hotspot(1)).toBeGreaterThan(1.3)
    expect(hotspot(Math.cos(0.2))).toBeGreaterThan(hotspot(Math.cos(0.6)))
    expect(hotspot(-0.9)).toBeLessThan(1)
    expect(hotspot(-0.9)).toBeGreaterThan(0.85)
  })

  it('replaces exactly three\'s lambert line, and makes foliage canopy outright', () => {
    const ground  = diffuseLighting(false)
    const foliage = diffuseLighting(true)
    expect(ground).toContain('scapeDiffuseGain( geometryNormal, directLight.direction, geometryViewDir, material.diffuseContribution )')
    expect(ground).not.toContain('#define SCAPE_CANOPY_FOLIAGE')
    expect(foliage.startsWith('#define SCAPE_CANOPY_FOLIAGE')).toBe(true)
    expect(ground.length - ShaderChunk.lights_physical_pars_fragment.length).toBeLessThan(2000)
  })
})

/** Level ground under a sun at the isometric pitch, `deg` of heading off the eye's. */
function levelAt (deg: number): [ number, number, number ] {
  const cos2 = 1 - CANOPY_EYE * CANOPY_EYE
  return [ CANOPY_EYE, CANOPY_EYE, cos2 * Math.cos(deg * Math.PI / 180) + CANOPY_EYE * CANOPY_EYE ]
}

describe('a rough solid, not a plate', () => {
  it('is lambert where the canopy is: level ground, the sun at the eye\'s pitch, a right-angle phase', () => {
    expect(roughGain(...levelAt(90))).toBeCloseTo(1, 1)
  })

  it('throws light back toward the sun: brightest down-sun, lambert across and into it', () => {
    const down = roughGain(...levelAt(0))
    expect(down).toBeGreaterThan(1.5)
    expect(down).toBeLessThanOrEqual(ROUGH_LIMIT * hotspot(1, SURGE_AMPLITUDE, SURGE_WIDTH) + 1e-9)
    expect(roughGain(...levelAt(45))).toBeGreaterThan(roughGain(...levelAt(90)))
    expect(roughGain(...levelAt(180))).toBeLessThan(1)
    expect(roughGain(...levelAt(180))).toBeGreaterThan(0.9)
  })

  it('carries Oren–Nayar\'s measured ratio at σ 0.5, and takes nothing from an unlit face', () => {
    expect(ROUGH_LIFT).toBeGreaterThan(0.4)
    expect(ROUGH_LIFT).toBeLessThan(0.45)
    expect(roughGain(0, CANOPY_EYE, 1)).toBe(1)
  })

  it('surges in a narrower cone than a canopy, and less', () => {
    expect(SURGE_WIDTH).toBeLessThan(HOTSPOT_WIDTH)
    expect(hotspot(1, SURGE_AMPLITUDE, SURGE_WIDTH)).toBeLessThan(hotspot(1) + 0.2)

    const off = Math.cos(0.4)
    expect(hotspot(off, SURGE_AMPLITUDE, SURGE_WIDTH) - 1).toBeLessThan(hotspot(off) - 1)
  })

  it('leaves snow and limewash lambert: the key sits above every stone and under every snow', () => {
    expect(SNOW_KEY[0]).toBeGreaterThan(0.3)
    expect(SNOW_KEY[1]).toBeLessThan(0.7)
    expect(diffuseLighting(false)).toContain('mix(mix(on, 1.0, snow), ls, leaf)')
  })
})

describe('light through the crown', () => {
  it('lights the far side only, most where it faces straight away, never as much as the near side', () => {
    expect(transmitted(1)).toBe(0)
    expect(transmitted(-1)).toBe(FOLIAGE_TRANSMIT)
    expect(transmitted(-1)).toBeGreaterThan(transmitted(-0.5))
    expect(FOLIAGE_TRANSMIT).toBeLessThan(1)
  })

  it('passes warm light and keeps the blue, and keeps the chunk it replaces', () => {
    expect(TRANSMIT_FILTER[2]).toBeLessThan(TRANSMIT_FILTER[1])
    expect(TRANSMIT_FRAGMENT).toContain('#include <lights_fragment_end>')
    expect(ShaderChunk.lights_pars_begin).toContain('directionalLights[ NUM_DIR_LIGHTS ]')
  })
})

describe('the ground keeps its detail on a bank', () => {
  it('is full while the projection stretches the fall line under 1.8, gone past 4', () => {
    expect(1 / FLAT_GATE[1]).toBeLessThan(1.85)
    expect(1 / FLAT_GATE[0]).toBeLessThanOrEqual(4)
  })
})
