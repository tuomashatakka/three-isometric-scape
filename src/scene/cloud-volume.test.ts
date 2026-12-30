import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { CLOUD_CUT } from './cloud-shadow.ts'
import { CLOUD_TALL, CROWN_OVER, EYE_STEPS, MARCH_STEPS, cloudOpacity, cloudTall, cloudVolumeGlsl, columnDepth, diffusePass, eyeHit, multiScatter, sunwardDepth } from './cloud-volume.ts'


describe('the cloud volume', () => {
  test('the light under a cloud is the day, dimmed: never brighter for being thicker, never none', () => {
    expect(diffusePass(0)).toBe(1)
    expect(diffusePass(10)).toBeGreaterThan(0.4)
    expect(diffusePass(20)).toBeLessThan(diffusePass(10))
    expect(diffusePass(40)).toBeGreaterThan(multiScatter(40))
  })

  test('a clear path toward the sun passes the whole key', () => {
    expect(multiScatter(0)).toBeCloseTo(1, 6)
    expect(sunwardDepth(100, MARCH_STEPS.map(() => 0), 0.5)).toBe(0)
  })

  test('a taller neighbour toward a low sun shades a top, and a high sun clears it', () => {
    const tops = MARCH_STEPS.map(() => CLOUD_TALL)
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
    expect(readFileSync(new URL('./clouds.ts', import.meta.url), 'utf8')).toContain('scapeCloudSunward(base + lean * height, height, sun)')
  })

  test('is deterministic', () => {
    expect(sunwardDepth(30, [ 90, 200, 120 ], 0.4)).toBe(sunwardDepth(30, [ 90, 200, 120 ], 0.4))
  })

  test('a cloud is a dome: nothing at the cut, only taller toward the core, never over its crown', () => {
    expect(cloudTall(-0.1)).toBe(0)
    expect(cloudTall(0)).toBe(0)
    expect(cloudTall(CROWN_OVER * 2)).toBe(CLOUD_TALL)
    for (let over = 0.01; over < CROWN_OVER; over += 0.01) {
      expect(cloudTall(over)).toBeGreaterThan(cloudTall(over - 0.01))
      expect(cloudTall(over)).toBeLessThanOrEqual(CLOUD_TALL)
    }
  })

  test('the shadow is the column of the cloud the eye sees: one height for both', () => {
    expect(columnDepth(0.2) / columnDepth(0.05)).toBeCloseTo(cloudTall(0.2) / cloudTall(0.05), 9)
    expect(readFileSync(new URL('./cloud-shadow.ts', import.meta.url), 'utf8')).toContain('scapeCloudTall(heap')
  })
})

/** A round cloud `half` metres across from its middle, its base centred on 0, seen along a ray that leans 1.4 m a metre up. */
describe('the eye finds a body and not a sheet', () => {
  const half = 200
  const lean = 1.4
  const tall = (x: number): number => cloudTall(CROWN_OVER * Math.max(0, 1 - Math.abs(x) / half))
  type HitReturnType = { height: number, deep: number }

  const hit  = (x: number): HitReturnType => eyeHit(height => tall(x + lean * height))

  test('its crown covers what stands behind it: the far side of its outline is past its base', () => {
    expect(hit(-half - 20).deep).toBeGreaterThan(0)
    expect(hit(half + 20).deep).toBe(0)
  })

  test('the flank toward the eye climbs from the base to the crown', () => {
    const climb = [ half - 10, half - 60, half - 120, 0 ].map(x => hit(x).height)

    for (let i = 1; i < climb.length; i += 1)
      expect(climb[i]).toBeGreaterThan(climb[i - 1])
    expect(climb[0]).toBeLessThan(CLOUD_TALL * 0.2)
  })

  test('where it lands is on the surface, to less than half a slice', () => {
    for (let x = -100; x <= 180; x += 7) {
      const { height } = hit(x)

      expect(Math.abs(tall(x + lean * height) - height)).toBeLessThan(CLOUD_TALL / EYE_STEPS / 2)
    }
  })

  test('an outline is thin and a body is not', () => {
    expect(cloudOpacity(hit(half + 20).deep)).toBe(0)
    expect(cloudOpacity(4)).toBeLessThan(0.05)
    expect(cloudOpacity(hit(0).deep)).toBeGreaterThan(0.95)
  })
})
