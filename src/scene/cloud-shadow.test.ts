import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'bun:test'
import { CLOUD_CUT, CLOUD_EDGE, CLOUD_SHADOW_GLSL, COVER_REF, DECK_SOLID, cloudField, columnShade, coverLift, deckMeanShade, shadeAmount, shadowThrow } from './cloud-shadow.ts'
import { CLOUD_MIRROR_GLSL, MIRROR_SMEAR_MAX, mirrorSmear } from './landscape/water-mirror.ts'
import { airBeamShare } from './phase.ts'
import { SCAPE_CONFIG } from './config.ts'
import { KEY_FLOOR } from './daylight.ts'
import { FRONT_VEIL, frontVeil } from './exposure.ts'


const { cloudCover, cloudHeight } = SCAPE_CONFIG.atmosphere

/** A key light halfway up the sky, on a bearing nothing else in here is on. */
const HALFWAY = { x: 0.6, y: 0.6, z: 0.52 }


describe('the shadow the cloud lays', () => {
  test('a light straight overhead throws the shadow nowhere', () => {
    const at = shadowThrow(0, 1, 0, cloudHeight)

    expect(at.x).toBeCloseTo(0, 12)
    expect(at.z).toBeCloseTo(0, 12)
  })

  /**
   * The claim the projection exists to make, stated as a fact about the ratio.
   *
   * A shadow is the horizontal run over the vertical rise. Halve the rise and
   * it goes exactly twice as far — not roughly, and not in one direction only,
   * which is the failure a lerp between two placements would have had.
   */
  test('half the elevation is twice the throw', () => {
    const high = shadowThrow(0.5, 0.8, 0.3, cloudHeight)
    const low  = shadowThrow(0.5, 0.4, 0.3, cloudHeight)

    expect(low.x).toBeCloseTo(high.x * 2, 10)
    expect(low.z).toBeCloseTo(high.z * 2, 10)
  })

  test('it lands downsun, never toward the light', () => {
    const at = shadowThrow(HALFWAY.x, HALFWAY.y, HALFWAY.z, cloudHeight)

    // The dot of the throw against the light's own horizontal bearing. A
    // shadow on the far side of what casts it can only ever be negative.
    expect(at.x * HALFWAY.x + at.z * HALFWAY.z).toBeLessThan(0)
  })

  /**
   * The throw cannot run away, and the reason is in `daylight.ts` rather than
   * in a clamp here: the key direction's `y` is held at `KEY_FLOOR`, so the
   * longest shadow this deck can cast is bounded by the sky rather than by a
   * number somebody remembered to write down beside it.
   */
  test('the floor under the key light is what bounds the throw', () => {
    const flat  = Math.sqrt(1 - KEY_FLOOR * KEY_FLOOR)
    const worst = shadowThrow(flat, KEY_FLOOR, 0, cloudHeight)

    expect(Math.hypot(worst.x, worst.z)).toBeCloseTo(cloudHeight * flat / KEY_FLOOR, 6)
    expect(Math.hypot(worst.x, worst.z)).toBeLessThan(cloudHeight * 7)
  })

  test('the throw is scale-invariant, so both callers agree', () => {
    // `scape:map` builds the key direction and does not normalise it; the
    // runtime hands the normalised one. Only the ratio is read, so the two
    // have to come out identical rather than merely close.
    const length = Math.hypot(HALFWAY.x, HALFWAY.y, HALFWAY.z)
    const raw    = shadowThrow(HALFWAY.x, HALFWAY.y, HALFWAY.z, cloudHeight)
    const unit   = shadowThrow(
      HALFWAY.x / length,
      HALFWAY.y / length,
      HALFWAY.z / length,
      cloudHeight,
    )

    expect(unit.x).toBeCloseTo(raw.x, 12)
    expect(unit.z).toBeCloseTo(raw.z, 12)
  })

  test('it writes into the record it was handed, and allocates nothing', () => {
    const into = { x: 1, z: 1 }

    expect(shadowThrow(0.5, 0.5, 0.5, cloudHeight, into)).toBe(into)
  })
})

describe('and how dark it is allowed to be', () => {
  test('a clear sky lays no shadow', () => {
    expect(shadeAmount(0, 1, 0)).toBe(0)
  })

  test('a night with nothing up lays no shadow', () => {
    expect(shadeAmount(cloudCover, 0, 0)).toBe(0)
  })

  /** The darkness is the beam's share of the light, not an authored number. */
  test('a whole column takes the sun\'s beam and leaves the sky', () => {
    for (let cover = DECK_SOLID; cover <= 1; cover += 0.05)
      expect(shadeAmount(cover, 1, 0)).toBeCloseTo(airBeamShare(cover), 10)
  })

  test('a dry sky\'s cloud throws a deeper shade than a grey sky\'s', () => {
    expect(shadeAmount(0.3, 1, 0)).toBeGreaterThan(shadeAmount(0.9, 1, 0))
  })

  test('a moon shades a fraction of what a sun does', () => {
    const moonlit = shadeAmount(cloudCover, 0, SCAPE_CONFIG.daylight.moonStrength)
    const noon    = shadeAmount(cloudCover, 1, 0)

    expect(moonlit).toBeGreaterThan(0)
    expect(moonlit).toBeLessThan(noon * 0.25)
  })

  test('it fades with the sun a falling front has already veiled', () => {
    const clear = shadeAmount(cloudCover, 1, 0)
    expect(shadeAmount(cloudCover, 1, 0, frontVeil(0))).toBe(clear)
    expect(shadeAmount(cloudCover, 1, 0, frontVeil(1))).toBeCloseTo(clear * (1 - FRONT_VEIL), 10)
    expect(shadeAmount(cloudCover, 1, 0, frontVeil(0.3))).toBeLessThan(clear)
  })
})

describe('a cloud\'s shadow is its column', () => {
  test('a thin fringe passes most of the sun, and the thickest core a share of it', () => {
    expect(columnShade(0.005, 0.7)).toBeLessThan(0.3)
    expect(columnShade(0.4, 0.7)).toBeGreaterThan(0.55)
    expect(columnShade(0.4, 0.7)).toBeLessThan(0.8)
  })

  test('a shadow has a middle: a core is well darker than the cloud halfway in to it', () => {
    expect(columnShade(0.4, 0.7) - columnShade(0.08, 0.7)).toBeGreaterThan(0.15)
  })

  test('the shade only deepens as the column thickens', () => {
    let last = 0
    for (let over = 0; over <= 0.3; over += 0.01) {
      const shade = columnShade(over, 0.6)
      expect(shade).toBeGreaterThanOrEqual(last)
      last = shade
    }
  })

  test('a low sun crosses more of a thin cloud than a high one', () => {
    expect(columnShade(0.01, 0.25)).toBeGreaterThan(columnShade(0.01, 0.9))
  })

  test('the glsl reads the column through what comes out under it', () => {
    expect(CLOUD_SHADOW_GLSL).toContain('float scapeCloudDiffuse (float tau)')
    expect(CLOUD_SHADOW_GLSL).toContain('scapeCloudDiffuse(uCloudDepth * scapeCloudTall(heap')
  })
})

describe('cover is how much of the sky is cloud', () => {
  test('the opening cover cuts where it always did', () => {
    expect(coverLift(COVER_REF)).toBe(0)
  })

  test('more cover lifts the field toward the cut, and less sinks it', () => {
    expect(coverLift(0.2)).toBeLessThan(0)
    expect(coverLift(0.9)).toBeGreaterThan(0)
    expect(cloudField(0.6, 0, 1, coverLift(0.9))).toBeGreaterThan(cloudField(0.6, 0, 1, coverLift(0.2)))
  })

  test('a dry week has gaps a front does not', () => {
    let dry = 0
    let wet = 0
    for (let raw = 0.17; raw <= 0.83; raw += 0.01) {
      dry += cloudField(raw, 0, 1, coverLift(0.2))
      wet += cloudField(raw, 0, 1, coverLift(0.9))
    }
    expect(wet).toBeGreaterThan(dry * 2)
  })

  test('the deck\'s mean shade at the opening cover is a share of the field', () => {
    expect(deckMeanShade(0)).toBe(0)
    expect(deckMeanShade(cloudCover)).toBeGreaterThan(0.2)
    expect(deckMeanShade(cloudCover)).toBeLessThanOrEqual(cloudCover)
  })
})

describe('the lookup itself', () => {
  test('it declares every uniform it reads', () => {
    for (const name of [ 'uCloudMap', 'uCloudOffset', 'uCloudScale', 'uCloudStrength' ])
      expect(CLOUD_SHADOW_GLSL).toContain(`uniform ${name === 'uCloudMap'
        ? 'sampler2D'
        : name === 'uCloudOffset' ? 'vec2' : 'float'} ${name};`)
  })

  /**
   * The deck and the shadow agree about which part of the sky is cloud because
   * there is one cut and one field: the deck draws \`scapeCloudField\` itself,
   * which is the follow-up the two bakes left open, closed.
   */
  test('the deck draws the field the shadow is cut from, at the shadow\'s own cut', () => {
    const deck = readFileSync(new URL('clouds.ts', import.meta.url).pathname, 'utf8')

    expect(CLOUD_SHADOW_GLSL).toContain(`smoothstep(${CLOUD_CUT.toFixed(2)}, ${(CLOUD_CUT + CLOUD_EDGE).toFixed(2)}, scapeCloudHeap(ground).x)`)
    expect(CLOUD_SHADOW_GLSL).toContain('+ uCloudLift, billow)')
    expect(deck).toContain('CLOUD_SHADOW_GLSL')
    expect(deck).toContain('scapeCloudRaw(base)')
    expect(deck).toMatch(/import \{[^}]*CLOUD_CUT, CLOUD_SHADOW_GLSL[^}]*\} from '.\/cloud-shadow.ts'/)
    expect(deck).not.toMatch(/CLOUD_CUT\s*=/)
  })

  /**
   * The chunk is written once and compiled into four programs, and the reason
   * it is a function rather than a statement is that its two callers name the
   * world position differently. A chunk that named either varying could not be
   * shared, so the parameter is the contract.
   */
  test('it names neither caller\'s varying', () => {
    expect(CLOUD_SHADOW_GLSL).toContain('float scapeCloudShade (vec2 ground)')
    expect(CLOUD_SHADOW_GLSL).not.toContain('vScapeGround')
    expect(CLOUD_SHADOW_GLSL).not.toContain('vWaterGround')
  })
})

/**
 * The cheap program is the one every still in this repository is taken of.
 *
 * `scape:shot` pins `--tier mobile`, because a detected tier is undiffable — so
 * an effect that only the full lake draws is an effect no capture here can see,
 * and the whitecaps run found that out by shipping one. The claim is about the
 * source rather than about a compiled program because the lake needs a baked
 * bathymetry mask to exist at all, and what is being asserted is a property of
 * the text: both programs, verbatim, with no tier gate between them.
 */
describe('and which lakes take it', () => {
  const lake = readFileSync(new URL('landscape/water-shader.ts', import.meta.url).pathname, 'utf8')

  // Both programs are one generator now (`waterColorFragment`), and the shade
  // is written outside either of its tier branches — so one occurrence, and the
  // generator called for whichever lake is built, is both lakes reading it.
  test('both water programs read the shadow, and read the same one', () => {
    expect(lake.match(/scapeKeyPass = scapeCloudShade\(vWaterGround\);/g)).toHaveLength(1)
    expect(readFileSync(new URL('landscape/water.ts', import.meta.url).pathname, 'utf8')).toContain('waterColorFragment(!lite)')
  })

  // Multiplied into the albedo, a cloud dimmed the sky, the lamps and every
  // wall that never saw the sun.
  test('no program lays the shade on an albedo', () => {
    const kit = readFileSync(new URL('props/material.ts', import.meta.url).pathname, 'utf8')

    expect(kit).toContain('scapeKeyPass = scapeCloudShade(vScapeGround);')
    for (const source of [ kit, lake ])
      expect(source).not.toMatch(/diffuseColor\.rgb \*=[^;]*scape(KeyPass|CloudShade)/)
  })

  /**
   * The fragment stage takes the map from the chunk and never writes one of its
   * own, which is what keeps the two lakes reading the one cloud. The *vertex*
   * stage is the exception the swell's banking made, and it is an exception with
   * a rule rather than a hole: a sampler declared in one stage is not visible in
   * the other, so exactly one declaration is correct there — and more than one
   * anywhere is the duplicate this test was written to catch.
   */
  test('the lake declares the chunk once, and writes one sampler of its own', () => {
    const declared = lake.match(/uniform sampler2D uCloudMap;/g)

    expect(lake).toContain('${CLOUD_SHADOW_GLSL}')
    expect(declared).toHaveLength(1)
  })

  /**
   * The reflection is the term that makes the difference on water — the mirror
   * takes over most of the lake's colour at this camera's angles — so the
   * shadow has to reach it, and it can only do that through a local both
   * colour fragments declare. A program that shaded the albedo and not the sky
   * it reflects is the first cut of this run, and it was very nearly invisible.
   */
  test('the glint and the mirror read the deck too', () => {
    const gleam = readFileSync(
      new URL('landscape/water-gleam.ts', import.meta.url).pathname,
      'utf8',
    )

    expect(gleam).toContain('* scapeKeyPass;')
    expect(gleam).toContain('scapeCloudMirror(vWaterGround, deckRay, slopes)')
  })
})

describe('the glossy mirror', () => {
  test('a smooth sea smears nothing and a rough one smears more, capped', () => {
    expect(mirrorSmear(0, 0.5)).toBe(0)
    expect(mirrorSmear(0.04, 0.5)).toBeGreaterThan(mirrorSmear(0.012, 0.5))
    expect(mirrorSmear(0.04, 0.06)).toBe(MIRROR_SMEAR_MAX)
  })

  test('the glsl caps at the same figure', () => {
    expect(CLOUD_MIRROR_GLSL).toContain(`min(${MIRROR_SMEAR_MAX.toFixed(1)}`)
  })
})
