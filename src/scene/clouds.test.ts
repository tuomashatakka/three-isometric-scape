import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { BILLOW_NEAR, BILLOW_TILES, BILLOW_WIDE, CLOUD_CUT, CLOUD_SHADOW_GLSL, cloudField } from './cloud-shadow.ts'
import { CLOUD_ALBEDO, DECK_ALPHA, DECK_SOLID, FLANK_STEEP, FLANK_STEP, HOLLOW_LIGHT, LEE_HUE, deckAlpha, deckFade, deckLift, deckLight, flankSlope, topLight } from './clouds.ts'
import { henyeyGreenstein } from './phase.ts'
import { SCAPE_CONFIG } from './config.ts'


describe('the cloud deck', () => {
  test('no hill cuts it: its depth stands clear of the far shore\'s highest rise', () => {
    const { atmosphere, farShore } = SCAPE_CONFIG
    expect(atmosphere.cloudHeight + deckLift(atmosphere.cloudHeight, farShore.rise)).toBeGreaterThan(farShore.rise)
    expect(deckLift(200, 100)).toBeGreaterThan(0)
    expect(readFileSync(new URL('./clouds.ts', import.meta.url), 'utf8')).toContain('projectionMatrix[2][3] == 0.0')
  })

  const source = readFileSync(new URL('clouds.ts', import.meta.url).pathname, 'utf8')

  test('draws the shadow\'s own field at the cloud\'s place, with no bake of its own', () => {
    expect(source).toContain('scapeCloudOver(base)')
    expect(source).toContain('vDeckWorld.xz + uCloudThrow')
    expect(source).not.toContain('bakeAlphaField')
  })

  /** A column of the raw field alone, no billow on it. */
  const seen = (raw: number, cover = 1, reveal = 1): number => deckAlpha(raw, 0, 1, cover, reveal)

  test('is clear between clouds, and gone with no cover or with the camera under it', () => {
    expect(seen(CLOUD_CUT)).toBe(0)
    expect(seen(1, 0)).toBe(0)
    expect(seen(1, 1, 0)).toBe(0)
    expect(seen(1)).toBeCloseTo(DECK_ALPHA, 3)
  })

  test('is as opaque as it is deep: every step in from the edge hides more, and no step is a ledge', () => {
    const steps = Array.from({ length: 41 }, (_, step) => seen(CLOUD_CUT + step * 0.005))

    for (const [ index, alpha ] of steps.entries())
      if (index > 0) {
        expect(alpha).toBeGreaterThan(steps[index - 1])
        expect(alpha - steps[index - 1]).toBeLessThan(0.12)
      }
    expect(steps[2]).toBeLessThan(0.05)
    expect(steps[40]).toBeGreaterThan(DECK_ALPHA * 0.99)
  })

  test('a top has relief: lit where it faces the sun, never black in its lee', () => {
    expect(topLight(1)).toBe(1)
    expect(topLight(0)).toBeGreaterThan(0.1)
    expect(topLight(-1)).toBe(0)
    expect(topLight(0.5)).toBeGreaterThan(topLight(0))
  })

  /** The light on a flank with the sun `sine` up, its field rising by `rise` toward the sun over a step. */
  const flank = (rise: number, sine: number): number => {
    const slope = flankSlope(rise)

    return topLight((sine - slope * Math.sqrt(1 - sine * sine)) / Math.hypot(1, slope))
  }

  test('a cloud has a lit side and a shaded one as broad as it is, over two stops apart at a middling sun', () => {
    // The bank's slope is a tenth or so of the field over a step: no turret on it.
    expect(flank(-0.1, 0.6)).toBeGreaterThan(0.9)
    expect(flank(-0.1, 0.6) / flank(0.1, 0.6)).toBeGreaterThan(4)
    for (let rise = -0.2; rise < 0.2; rise += 0.02)
      expect(flank(rise + 0.02, 0.6)).toBeLessThanOrEqual(flank(rise, 0.6))
  })

  test('a steep flank keeps its turrets: the slope has a ceiling, and the step is wider than a turret', () => {
    expect(Math.abs(flankSlope(5))).toBeLessThanOrEqual(FLANK_STEEP)
    expect(flankSlope(-0.1)).toBeCloseTo(-flankSlope(0.1), 9)
    expect(FLANK_STEP).toBeGreaterThan(BILLOW_TILES[1] / 27)
  })

  test('the shade is bluer than the sun side, and the hue moves no light', () => {
    const { lit, lee } = deckLight([ 1.5, 1.45, 1.35 ], [ 1.1, 1.2, 1.35 ], 0)

    expect(lee[2] / lee[0]).toBeGreaterThan(1.2 * lit[2] / lit[0])
    expect(0.2126 * LEE_HUE[0] + 0.7152 * LEE_HUE[1] + 0.0722 * LEE_HUE[2]).toBeCloseTo(1, 2)
  })

  test('a hollow between turrets loses its light, sun and sky, by over a stop: relief the film\'s shoulder cannot flatten', () => {
    expect(HOLLOW_LIGHT).toBeWithin(0.2, 0.5)
    expect(source).toContain('mix(uShade, uLit, wrap) * mix(${HOLLOW_LIGHT.toFixed(2)}, 1.0, hollow)')
  })

  test('no read of a flank asks for its own derivative: a ray lands far from its neighbour\'s at every silhouette', () => {
    const body = source.slice(source.indexOf('void main () {\n    // The cloud at its own place'))

    expect(body).not.toContain('scapeCloudOver(base + lean * height')
    expect(body).toMatch(/scapeBillow\(base \+ lean \* height, base \+ lean \* [^h]*, across, down\)/)
    expect(source.match(/dFd[xy]\(/g)).toEqual([ 'dFdx(', 'dFdy(' ])
  })

  test('a turret is a ball: its place is square to the eye, and never sheared by the height under it', () => {
    expect(source).toContain('base + lean * ${(CLOUD_TALL / 2).toFixed(1)}, across, down)')
    expect(CLOUD_SHADOW_GLSL).toContain('(heads + drift)')
    expect(CLOUD_SHADOW_GLSL).not.toContain('climb')
  })

  test('a top is heaped of billows at two scales, a cumulus cell and its turrets, read off a slope-carrying map', () => {
    expect(BILLOW_TILES[0]).toBeGreaterThan(BILLOW_TILES[1] * 2)
    expect(CLOUD_SHADOW_GLSL).toContain('uniform sampler2D uBillowMap')
    expect(CLOUD_SHADOW_GLSL).toContain('cell.gb')
    expect(CLOUD_SHADOW_GLSL).toContain('turret.gb')
    expect(source).toContain('+ billow.yz')
  })

  /**
   * The run's claim: one sky. The deck, the shadow and the sea's mirror read
   * one heaped field, so wherever the deck draws a cloud's core the shadow's
   * field is full, and wherever the deck is clear the shadow is too — at every
   * zoom, billows and all.
   */
  test('the deck and its shadow are one heaped cloud: a core over a full shadow, a gap over sunlight', () => {
    expect(source).not.toMatch(/texture2D\(uBillowMap/)
    for (const keep of [ 0, 0.5, 1 ])
      for (let raw = 0.3; raw <= 0.9; raw += 0.05)
        for (const billow of [ -0.6, -0.2, 0, 0.3, 0.7 ]) {
          const deck = deckAlpha(raw, billow, keep, 1, 1)

          if (deck === 0)
            expect(cloudField(raw, billow, keep)).toBe(0)
          if (cloudField(raw, billow, keep) === 1)
            expect(deck).toBeGreaterThan(DECK_ALPHA * 0.99)
        }
  })

  test('the billows move the edge most in the wide frame, where the field under them is the smooth bank alone', () => {
    expect(BILLOW_WIDE).toBeGreaterThan(BILLOW_NEAR)

    const raw = CLOUD_CUT + 0.04
    expect(deckAlpha(raw, -0.3, 0, 1, 1)).toBe(0)
    expect(deckAlpha(raw, 0.3, 0, 1, 1)).toBeGreaterThan(DECK_ALPHA * 0.95)
    expect(deckAlpha(raw, 0.3, 1, 1, 1)).toBeLessThan(deckAlpha(raw, 0.3, 0, 1, 1))
  })

  test('billows with no lean leave the cover where the shadow\'s field put it', () => {
    for (const raw of [ 0.2, 0.5, 0.6, 0.9 ])
      expect(deckAlpha(raw, 0, 0.5, 1, 1) > 0).toBe(raw > CLOUD_CUT)
  })

  test('a core is opaque at the archipelago frame: cover and the climb fade the deck in, not the cloud out', () => {
    expect(deckFade(0.5, 0.6)).toBeCloseTo(DECK_ALPHA, 6)
    expect(deckFade(DECK_SOLID / 2, 1)).toBeLessThan(DECK_ALPHA)
  })

  describe('its light is the scene\'s, not a tint of the sky', () => {
    const key  = [ 1.5, 1.45, 1.35 ]
    const dome = [ 1.1, 1.2, 1.35 ]

    test('a sunlit top is several times the turf under the same light', () => {
      const turf = 0.15 / Math.PI * (key[1] * 0.7 + dome[1])
      expect(deckLight(key, dome, -0.5).lit[1] / turf).toBeGreaterThan(4)
      expect(deckLight(key, dome, -0.5).lit[1]).toBeCloseTo(CLOUD_ALBEDO / Math.PI * (key[1] + dome[1]), 6)
    })

    test('the lee is grey, never black, and darker than the lit side', () => {
      const { lit, lee } = deckLight(key, dome, 0)
      for (const i of [ 0, 1, 2 ]) {
        expect(lee[i]).toBeGreaterThan(0.2 * lit[i])
        expect(lee[i]).toBeLessThan(lit[i])
      }
    })

    test('the silver lining shows only to an eye looking into the sun', () => {
      expect(deckLight(key, dome, -0.6).lining).toEqual([ 0, 0, 0 ])
      expect(deckLight(key, dome, 0.8).lining[0]).toBeGreaterThan(deckLight(key, dome, 0.4).lining[0])
      expect(henyeyGreenstein(0.3, 0)).toBeCloseTo(1, 9)
    })

    test('a night with no key leaves the deck to the dome', () => {
      const { lit, lining } = deckLight([ 0, 0, 0 ], dome, 1)
      expect(lining).toEqual([ 0, 0, 0 ])
      expect(lit[2]).toBeCloseTo(CLOUD_ALBEDO / Math.PI * dome[2], 9)
    })
  })
})
