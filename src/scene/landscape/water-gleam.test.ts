import { describe, expect, test } from 'bun:test'
import { MIRROR_DECK, MIRROR_RISE_FLOOR, mirrorReach } from '../cloud-shadow.ts'
import {
  GLINT_CHOP,
  GLINT_NEAR_SHARE,
  GLINT_SLICK,
  GLITTER_GAIN,
  WATER_REFLECTION_FRAGMENT,
  beckmann,
  glintVariance,
  moonGlint,
  phosphorAmount,
  seaFresnel,
  sunGlint,
  trackAmount,
} from './water-gleam.ts'


/**
 * The two halves of a dark sea, stated as facts about the numbers.
 *
 * Every claim the run makes about them is a claim a still cannot check: a night
 * frame with no track in it and a night frame with no fire in it are the same
 * black rectangle, and so is a night frame that has neither because the sky
 * never had either.
 */
describe('trackAmount', () => {
  test('leaves daylight exactly as it found it, at any share', () => {
    // The moon puts nothing on a coast the sun is up over, so the share has
    // nothing to scale and the sun's own path is the path it always was. This
    // is the claim behind every `same` the daylight poses report.
    for (const share of [ 0, 1, 3.2, 40 ])
      expect(trackAmount(1, 0, share)).toBe(1)

    expect(trackAmount(0.4, 0, 3.2)).toBeCloseTo(0.4, 12)
  })

  test('is the sea this scape had before it at a share of zero', () => {
    for (const [ day, moon ] of [[ 0, 0.16 ], [ 0.2, 0.08 ], [ 0, 0 ]])
      expect(trackAmount(day, moon, 0)).toBeCloseTo(day, 12)
  })

  test('gives a moonless night nothing, however the moonlessness came about', () => {
    // A moon under the sea, a new moon and `daylight.moonStrength: 0` all reach
    // here as the same zero — which is the point of taking `DaylightState.moon`
    // rather than the phase and a knob.
    expect(trackAmount(0, 0, 3.2)).toBe(0)
  })

  test('rises with the moon, and the share is what decides how far', () => {
    const faint = trackAmount(0, 0.03, 10)
    const full  = trackAmount(0, 0.12, 10)

    expect(faint).toBeGreaterThan(0)
    expect(full).toBeGreaterThan(faint)

    // Deliberately allowed past a full sun's own path: the glitter term is
    // worth about nineteen levels of 255 at its maximum on this camera, so a
    // budget clamped at 1 clamps the moon at a sheen.
    expect(trackAmount(0, 0.128, 10)).toBeGreaterThan(1)
  })
})

describe('phosphorAmount', () => {
  test('is off through the daylight half of the cycle', () => {
    // `dark` is the astronomical-twilight gate, which is 0 from the moment the
    // sun touches the horizon — so this needs no curve of its own.
    expect(phosphorAmount(0, 0, 0.5)).toBe(0)
  })

  test('has one switch and it reaches zero', () => {
    expect(phosphorAmount(1, 0, 0)).toBe(0)
  })

  test('burns hardest on the darkest, moonless night', () => {
    expect(phosphorAmount(1, 0, 0.5)).toBeCloseTo(0.5, 12)
  })

  test('is quenched by the moon, and out entirely under a bright one', () => {
    const gibbous = phosphorAmount(1, 0.07, 0.5)

    expect(gibbous).toBeGreaterThan(0)
    expect(gibbous).toBeLessThan(phosphorAmount(1, 0, 0.5))
    expect(phosphorAmount(1, 0.16, 0.5)).toBe(0)
  })

  test('hands the night from one to the other, and never both at once', () => {
    // The coupling the module is built on, walked across a lunation's worth of
    // moonlight at the authored settings: whatever the moon buys the track it
    // takes from the fire, so the two move in opposite directions and neither
    // is ever much past halfway while the other still has anything.
    let lastTrack = -1
    let lastFire  = Number.POSITIVE_INFINITY

    for (let i = 0; i <= 20; i++) {
      const moon  = i / 20 * 0.16
      const track = trackAmount(0, moon, 10)
      const fire  = phosphorAmount(1, moon, 0.5)

      expect(track).toBeGreaterThanOrEqual(lastTrack)
      expect(fire).toBeLessThanOrEqual(lastFire)
      expect(Math.min(track, fire / 0.5)).toBeLessThanOrEqual(0.6)

      lastTrack = track
      lastFire  = fire
    }
  })
})

describe('the sky in the water', () => {
  test('a ray leaving the water steeply meets the deck nearer than a grazing one, and never at infinity', () => {
    expect(mirrorReach(1)).toBeCloseTo(MIRROR_DECK, 6)
    expect(mirrorReach(0.3)).toBeGreaterThan(mirrorReach(0.6))
    expect(mirrorReach(0)).toBeCloseTo(MIRROR_DECK / MIRROR_RISE_FLOOR, 6)
  })

  test('the mirror reads the reflected ray and the cloud it meets, not the cloud\'s shadow', () => {
    expect(WATER_REFLECTION_FRAGMENT).toContain('reflect(-viewDir, normalize(normal))')
    expect(WATER_REFLECTION_FRAGMENT).toContain('scapeCloudMirror(vWaterGround, deckRay, slopes)')
    // The deck is read along a ray the ripple alone bent: the swell's tilt,
    // dragged up to the deck, folded the cloud image into caustic rings.
    expect(WATER_REFLECTION_FRAGMENT).toContain('reflect(-viewDir, deckNormal)')
    expect(WATER_REFLECTION_FRAGMENT).not.toContain('* scapeKeyPass * swellShade')
  })

  test('one mirror row turns the sun glitter and the moon track with the sky', () => {
    const water = { mirror: 0.5, moonTrack: 20, sparkle: 0.5 }

    expect(sunGlint(water)).toBeCloseTo(0.25, 6)
    expect(moonGlint(water)).toBeCloseTo(5, 6)
    expect(sunGlint({ ...water, mirror: 0 })).toBe(0)
  })
})


describe('the glint is a distribution', () => {
  test('integrates to one over the hemisphere, so a rougher sea spreads the sun rather than brightening it', () => {
    // ∫ D(h) cos h dω = 1 is what makes Beckmann a density of facets.
    for (const variance of [ GLINT_SLICK, GLINT_CHOP, 0.02 ]) {
      let sum = 0
      const steps = 4000

      for (let i = 0; i < steps; i++) {
        const theta = (i + 0.5) / steps * Math.PI / 2
        sum += beckmann(Math.cos(theta), variance) * Math.cos(theta) * Math.sin(theta) * 2 * Math.PI * (Math.PI / 2 / steps)
      }

      expect(sum).toBeCloseTo(1, 2)
    }
  })

  test('carries the whole variance from the archipelago and only the unresolved share up close', () => {
    expect(glintVariance(1, 1000)).toBeCloseTo(GLINT_CHOP, 6)
    expect(glintVariance(0, 1000)).toBeCloseTo(GLINT_SLICK, 6)
    expect(glintVariance(1, 5)).toBeCloseTo(GLINT_CHOP * GLINT_NEAR_SHARE, 6)

    for (let metres = 5; metres < 400; metres += 5)
      expect(glintVariance(0.5, metres + 5)).toBeGreaterThanOrEqual(glintVariance(0.5, metres))
  })

  test('the chop widens the sun and dims its peak', () => {
    expect(beckmann(1, GLINT_CHOP)).toBeLessThan(beckmann(1, GLINT_SLICK))
    expect(beckmann(Math.cos(0.25), GLINT_CHOP)).toBeGreaterThan(beckmann(Math.cos(0.25), GLINT_SLICK))
  })

  test('the fragment carries the twin\'s constants and no hand-tuned lobe', () => {
    expect(WATER_REFLECTION_FRAGMENT).toContain(GLINT_CHOP.toFixed(3))
    expect(WATER_REFLECTION_FRAGMENT).not.toContain('exponent')
  })

  test('a sea sends back less sky than a pane at a grazing eye, and rougher seas less still', () => {
    const pane = (facing: number): number => 0.02 + 0.98 * (1 - facing) ** 5

    expect(seaFresnel(0.3, 0)).toBeCloseTo(pane(0.3), 9)
    expect(seaFresnel(0.1, GLINT_SLICK)).toBeLessThan(pane(0.1) * 0.7)
    expect(seaFresnel(0.1, GLINT_CHOP)).toBeLessThan(seaFresnel(0.1, GLINT_SLICK))
    expect(seaFresnel(1, GLINT_CHOP)).toBeCloseTo(0.02, 9)
  })

  // The slopes are the world's and the normal is the view's: added unturned,
  // every wave tipped at the eye whichever way it ran, at every heading.
  test('no slope is added to the normal without being turned into the view', async () => {
    const source = await Bun.file(`${import.meta.dir}/water-shader.ts`).text()
    const adds   = [ ...source.matchAll(/normalize\(normal [+-] ([^\n]*)/g) ].map(match => match[1])

    expect(adds.length).toBe(3)
    for (const add of adds)
      expect(add.startsWith('mat3(viewMatrix) * vec3(')).toBe(true)
  })

  test('the sea has one sun: three’s own lobes are off it', async () => {
    const source = await Bun.file(`${import.meta.dir}/water-shader.ts`).text()

    expect(source).toContain('reflectedLight.directSpecular   = vec3(0.0)')
  })

  // The wide sheen is broken into flashes, and must not get brighter for it.
  test('the glitter averages to the light it breaks up', () => {
    const hash   = (n: number): number => {
      const s = Math.sin(n * 127.1) * 43758.5453
      return s - Math.floor(s)
    }
    const smooth = (t: number): number => t * t * (3 - 2 * t)
    const mix    = (a: number, b: number, t: number): number => a + (b - a) * t
    const count  = 40_000
    let sum      = 0

    // `floorNoise`, over random corners and a random place between them.
    for (let i = 0; i < count; i += 1) {
      const [ a, b, c, d, u, v ] = Array.from({ length: 6 }, (_, k) => hash(i * 6 + k))
      sum += mix(mix(a, b, smooth(u)), mix(c, d, smooth(u)), smooth(v)) ** 4
    }
    expect(sum / count * GLITTER_GAIN).toBeGreaterThan(0.9)
    expect(sum / count * GLITTER_GAIN).toBeLessThan(1.1)
  })

  // The clouds a wide frame's sea would mirror are averaged, not read: three
  // smeared taps of the deck saved on every fragment of the sound.
  test('a frame that holds no facet reads no cloud image', () => {
    expect(WATER_REFLECTION_FRAGMENT).toContain('wide < 1.0 ? scapeCloudMirror(vWaterGround, deckRay, slopes) : 0.0')
  })
})
