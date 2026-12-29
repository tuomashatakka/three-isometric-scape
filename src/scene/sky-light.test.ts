import { POLARISER_GLSL } from './polariser.ts'
import { describe, expect, it } from 'bun:test'
import { ShaderChunk } from 'three'
import { CLEAR_BAND, installSkyLight, overcastShare, skyLightInstalled, skyRay, skyShare } from './sky-light.ts'


describe('the sky light', () => {
  it('replaces three’s hemisphere function once, and only that', () => {
    const before = ShaderChunk.lights_pars_begin
    installSkyLight()

    const once = ShaderChunk.lights_pars_begin
    installSkyLight()

    expect(skyLightInstalled()).toBe(true)
    expect(ShaderChunk.lights_pars_begin).toBe(once)
    expect(once.match(/getHemisphereLightIrradiance\(/g)?.length).toBe(1)
    expect(once).not.toContain('return irradiance;\n\n\t}\n\n#endif')

    // Everything outside the one function is three's own.
    const head = before.slice(0, before.indexOf('vec3 getHemisphereLightIrradiance'))
    expect(once.startsWith(`float scapeKeyPass = 1.0;\nvec3 scapeFloor = vec3(1.0);\n${POLARISER_GLSL}${head}`)).toBe(true)
  })

  it('lets what passes the deck through to the key, and dims nothing of the sky', () => {
    installSkyLight()

    const lit  = ShaderChunk.lights_fragment_begin
    const hemi = ShaderChunk.lights_pars_begin
    expect(lit.match(/directLight\.color \*= scapeKeyPass;/g)).toHaveLength(1)
    expect(lit.indexOf('getDirectionalLightInfo( directionalLight')).toBeLessThan(lit.indexOf('scapeKeyPass'))
    expect(hemi).toMatch(/keyLuma = dot\([^;]*\) \* scapeKeyPass;/)
    expect(hemi).not.toMatch(/sky(Luma|Light)[^;]*scapeKeyPass/)
  })

  it('reads the key light only where a directional light exists', () => {
    installSkyLight()

    const chunk = ShaderChunk.lights_pars_begin
    const hemi  = chunk.slice(chunk.indexOf('vec3 getHemisphereLightIrradiance'))
    expect(hemi.indexOf('#if NUM_DIR_LIGHTS > 0')).toBeLessThan(hemi.indexOf('directionalLights[ 0 ]'))
    // and the struct it reads is declared above it in the same chunk
    expect(chunk.indexOf('uniform DirectionalLight directionalLights')).toBeLessThan(chunk.indexOf('skyShare'))
  })

  it('leaves a roof and a floor where three had them', () => {
    expect(skyShare(1)).toBe(1)
    expect(skyShare(-1)).toBe(0)
  })

  it('takes an overcast sky three times as bright at the zenith as at the horizon', () => {
    // the CIE overcast integrated over the sky a tilted face sees, against a horizontal one
    const irradiance = (tilt: number): number => {
      const n = [ Math.sin(tilt), Math.cos(tilt) ]
      let sum = 0
      for (let i = 0; i < 90; i++) {
        const el = (i + 0.5) / 90 * Math.PI / 2
        for (let j = 0; j < 180; j++) {
          const az = (j + 0.5) / 180 * 2 * Math.PI
          const c  = Math.cos(el) * Math.cos(az) * n[0] + Math.sin(el) * n[1]
          if (c > 0)
            sum += (1 + 2 * Math.sin(el)) / 3 * c * Math.cos(el)
        }
      }
      return sum
    }
    const flat = irradiance(0)
    for (const deg of [ 30, 60, 90, 120 ])
      expect(overcastShare(Math.cos(deg * Math.PI / 180))).toBeCloseTo(irradiance(deg * Math.PI / 180) / flat, 1)

    // a wall under a grey sky takes less than half a field's light: the light is from above
    expect(skyShare(0, 0)).toBeLessThan(0.42)
  })

  it('lets an upright face see the bright horizon of a clear sky in the sun', () => {
    expect(skyShare(0, 1)).toBeCloseTo(0.5 + 0.5 * CLEAR_BAND, 6)

    // monotone from floor to roof at any share of the key
    for (const share of [ 0, 0.5, 1 ]) {
      let last = -1
      for (let up = -1; up <= 1.0001; up += 0.05) {
        const s = skyShare(up, share)
        expect(s).toBeGreaterThanOrEqual(last)
        last = s
      }
    }
  })

  it('adds the sky mirror once, after the environment lookup, only where there is none', () => {
    installSkyLight()

    const once = ShaderChunk.lights_fragment_maps
    installSkyLight()

    expect(ShaderChunk.lights_fragment_maps).toBe(once)
    expect(once.match(/skyRay  =/g)?.length).toBe(1)
    expect(once.indexOf('getIBLRadiance')).toBeLessThan(once.indexOf('skyRay'))
    expect(once).toContain('!defined( USE_ENVMAP )')
  })

  it('mirrors the sky behind the viewer on a smooth face and the sky over its normal on a rough one', () => {
    const view: [number, number, number] = [ 0, 0.6, 0.8 ]
    const up:   [number, number, number] = [ 0, 1, 0 ]

    const smooth = skyRay(view, up, 0)
    expect(smooth[0]).toBeCloseTo(0, 6)
    expect(smooth[1]).toBeCloseTo(0.6, 6)
    expect(smooth[2]).toBeCloseTo(-0.8, 6)

    const rough = skyRay(view, up, 1)
    expect(rough[1]).toBeCloseTo(1, 6)

    // the lean is monotone: a rougher face never looks lower than a smoother one
    let last = -1
    for (let r = 0; r <= 1.0001; r += 0.1) {
      const y = skyRay(view, up, r)[1]
      expect(y).toBeGreaterThanOrEqual(last - 1e-9)
      last = y
    }
  })
})
