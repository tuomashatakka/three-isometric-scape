import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { CLOUD_CUT } from './cloud-shadow.ts'
import { MARCH_STEPS, cloudVolumeGlsl, multiScatter, sunwardDepth } from './cloud-volume.ts'


describe('the cloud volume', () => {
  test('a clear path toward the sun passes the whole key', () => {
    expect(multiScatter(0)).toBeCloseTo(1, 6)
    expect(sunwardDepth(100, MARCH_STEPS.map(() => 0), 0.5)).toBe(0)
  })

  test('a taller neighbour toward a low sun shades a top, and a high sun clears it', () => {
    const tops = MARCH_STEPS.map(() => 260)
    const low  = sunwardDepth(40, tops, 0.15)
    const high = sunwardDepth(40, tops, 0.98)
    expect(low).toBeGreaterThan(1)
    expect(high).toBeLessThan(low)
    expect(multiScatter(low)).toBeLessThan(0.5)
  })

  test('a shaded flank is grey, never black: the scattered octaves keep a tail', () => {
    expect(multiScatter(20)).toBeGreaterThan(0)
    expect(multiScatter(4)).toBeGreaterThan(Math.exp(-4))
  })

  test('the deck marches its own heaped field, billows and all — the raw field alone is the smooth bank in the wide frame', () => {
    const glsl = cloudVolumeGlsl(CLOUD_CUT)
    expect(glsl).toContain('scapeCloudHeap(')
    expect(glsl).not.toContain('scapeCloudRaw(')
    expect(glsl.match(/scapeCloudHeap\(/g)?.length).toBe(MARCH_STEPS.length)
    expect(readFileSync(new URL('./clouds.ts', import.meta.url), 'utf8')).toContain('scapeCloudSunward(at, heap, sun)')
  })

  test('is deterministic', () => {
    expect(sunwardDepth(30, [ 90, 200, 120 ], 0.4)).toBe(sunwardDepth(30, [ 90, 200, 120 ], 0.4))
  })
})
