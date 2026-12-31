import { describe, expect, test } from 'bun:test'
import { Color } from 'three'
import { SCAPE_CONFIG } from './config.ts'
import { createDaylight } from './daylight.ts'
import {
  ADAPT_RATE, CARD_GREY, EXPOSURE_NIGHT, EXPOSURE_NOON, EXPOSURE_OPEN, FRONT_VEIL, METER_REF, NIGHT_STOPS, OPEN_STOPS,
  GROUND_RETURN, LAND_FRAME, OPEN_DAY, adaptExposure, exposureCeiling, frontVeil, groundKey, incidentLight, isCut, landShare, meteredExposure, overcast,
} from './exposure.ts'
import { EXPOSURE_SPAN, PACK_MARGIN, packExposure, unpackExposure } from './film.ts'
import { SKY_FILL } from './sky-light.ts'
import { deckMeanShade } from './cloud-shadow.ts'
import { luminance } from './white-balance.ts'


interface Reading {
  incident: number
  day:      number
}

/** The meter's reading for an instant under the opening config, as the rig would cast it. */
function reading (time: number, season: number, fall = 0): Reading {
  const config   = structuredClone(SCAPE_CONFIG)
  const sky      = createDaylight(() => config).sample(time, season)
  const veil     = frontVeil(fall)
  const shade    = deckMeanShade(config.atmosphere.cloudCover)
  const incident = incidentLight(sky.sun, sky.sunStrength * (1 - veil), sky.direction.y, sky.hemiSky, sky.hemiStrength * SKY_FILL, shade)

  return { incident, day: sky.day }
}

function exposureAt (time: number, season: number, fall = 0): number {
  const { incident, day } = reading(time, season, fall)

  return meteredExposure(incident, day)
}

describe('the meter', () => {
  test('the reference light prints a lambertian grey card as linear grey', () => {
    expect(EXPOSURE_NOON * CARD_GREY * METER_REF / Math.PI).toBeCloseTo(CARD_GREY, 9)
  })

  test('the night and daylight limits are stops over the noon stop, the night the narrower', () => {
    expect(Math.log2(EXPOSURE_NIGHT / EXPOSURE_NOON)).toBeCloseTo(NIGHT_STOPS, 9)
    expect(Math.log2(EXPOSURE_OPEN / EXPOSURE_NOON)).toBeCloseTo(OPEN_STOPS, 9)
    expect(EXPOSURE_NIGHT).toBeLessThan(EXPOSURE_OPEN)
  })

  test('a clear midsummer noon meters to the noon stop', () => {
    expect(exposureAt(0.5, 0.5)).toBeCloseTo(EXPOSURE_NOON, 1)
  })

  test('opens up under a front, for a low sun and for a winter noon, and stops down in sun', () => {
    const noon = exposureAt(0.5, 0.5)
    expect(exposureAt(0.5, 0.5, 0.9)).toBeGreaterThan(noon * 1.15)
    expect(exposureAt(0.2, 0.5)).toBeGreaterThan(noon * 1.15)
    expect(exposureAt(0.5, 0.02)).toBeGreaterThan(noon * 1.3)
  })

  test('a night is opened no further than an adapted eye', () => {
    expect(exposureAt(0.02, 0.78)).toBeLessThanOrEqual(EXPOSURE_NIGHT + 1e-9)
    expect(meteredExposure(0, 0)).toBeCloseTo(EXPOSURE_NIGHT, 9)
    expect(meteredExposure(0, 1)).toBeCloseTo(EXPOSURE_OPEN, 9)
    expect(exposureCeiling(0.5)).toBeGreaterThan(EXPOSURE_NIGHT)
  })

  test('a polar noon has the whole iris, and prints its snow light', () => {
    const { incident, day } = reading(0.42, 0.02)
    const snow              = luminance(new Color(SCAPE_CONFIG.palette.snow))

    expect(day).toBeGreaterThan(OPEN_DAY)
    expect(exposureCeiling(day)).toBeCloseTo(EXPOSURE_OPEN, 9)
    expect(snow * incident / Math.PI * meteredExposure(incident, day)).toBeGreaterThan(2 * CARD_GREY)
  })

  test('is monotone: more light never opens the iris', () => {
    let last = Infinity
    for (let light = 0.05; light < 6; light *= 1.3) {
      const value = meteredExposure(light, 1)
      expect(value).toBeLessThanOrEqual(last + 1e-12)
      last = value
    }
  })

  test('the front veils the key, but never all of it', () => {
    expect(frontVeil(0)).toBe(0)
    expect(frontVeil(1)).toBeCloseTo(FRONT_VEIL, 9)
    expect(frontVeil(0.25)).toBeGreaterThan(0)
    expect(frontVeil(0.25)).toBeLessThan(FRONT_VEIL)
    expect(reading(0.5, 0.5, 1).incident).toBeLessThan(reading(0.5, 0.5).incident)
  })

  test('an overcast greys a sky colour and keeps its brightness', () => {
    const blue = new Color(0.3, 0.5, 0.9)
    const lum  = luminance(blue)
    overcast(blue, FRONT_VEIL)
    expect(luminance(blue)).toBeCloseTo(lum, 6)
    expect(blue.b - blue.r).toBeLessThan(0.1)

    const kept = new Color(0.3, 0.5, 0.9)
    expect(overcast(kept, 0).equals(new Color(0.3, 0.5, 0.9))).toBe(true)
    expect(overcast(kept, FRONT_VEIL, 0).equals(new Color(0.3, 0.5, 0.9))).toBe(true)
  })

  test('the iris approaches its target, never overshoots, and is frame-rate independent', () => {
    const once = adaptExposure(1.16, 0.92, 1)
    expect(once).toBeGreaterThan(0.92)
    expect(once).toBeLessThan(1.16)
    expect(adaptExposure(1, 1, 0.5)).toBe(1)

    const halves = adaptExposure(adaptExposure(1.16, 0.92, 0.5), 0.92, 0.5)
    expect(halves).toBeCloseTo(once, 9)
    expect(ADAPT_RATE).toBeGreaterThan(0)
  })
})

describe('the direct film carries the iris', () => {
  test('every stop the meter can call for fits the packed exposure', () => {
    expect(EXPOSURE_OPEN).toBeLessThan(EXPOSURE_SPAN)
    // Over snow the iris opens furthest; past the span it carries into the grade and the frame prints black.
    expect(exposureCeiling(1, 1)).toBeLessThan(EXPOSURE_SPAN - PACK_MARGIN)
    for (const asked of [ exposureCeiling(1, 1), EXPOSURE_SPAN, EXPOSURE_SPAN * 4 ])
      expect(unpackExposure(Math.fround(packExposure(asked, 1, 1, 1))).strength).toBe(1)
    expect(meteredExposure(METER_REF / 4, 1, 1, 0.85)).toBeGreaterThan(meteredExposure(METER_REF / 4, 1) * 1.2)
    expect(meteredExposure(METER_REF, 1, 1, 1)).toBeCloseTo(EXPOSURE_NOON, 9)
    expect(unpackExposure(Math.fround(packExposure(EXPOSURE_OPEN, 1, 1, 1))).exposure).toBeCloseTo(EXPOSURE_OPEN, 2)
  })
})

describe('the ground the meter is pointed at', () => {
  test('a dark place opens the iris until its ground prints at the card', () => {
    const turf = luminance(new Color(SCAPE_CONFIG.palette.meadow))
    expect(groundKey(turf)).toBeGreaterThan(1.2)
    expect(turf * groundKey(turf)).toBeCloseTo(CARD_GREY, 6)
  })

  test('a bright one never closes it: the snow stays white', () => {
    expect(groundKey(luminance(new Color(SCAPE_CONFIG.palette.snow)))).toBe(1)
    expect(groundKey(CARD_GREY)).toBe(1)
  })

  test('the key rides on the incident reading, under the same ceiling', () => {
    expect(meteredExposure(METER_REF, 1, 1.3)).toBeCloseTo(EXPOSURE_NOON * 1.3, 9)
    expect(meteredExposure(METER_REF, 1, 0.5)).toBeCloseTo(meteredExposure(METER_REF, 1), 9)
    expect(meteredExposure(0, 1, 4)).toBeCloseTo(EXPOSURE_OPEN, 9)
    expect(meteredExposure(0, 0, 4)).toBeCloseTo(EXPOSURE_NIGHT, 9)
  })
})

describe('a frame full of ground', () => {
  test('is land in a yard and sea over the archipelago', () => {
    expect(landShare(10)).toBe(1)
    expect(landShare(LAND_FRAME[1])).toBe(0)
    expect(landShare(120)).toBeGreaterThan(landShare(200))
  })

  test('opens for what the ground sends back, inside what the film can carry', () => {
    expect(groundKey(0.13, 1) / groundKey(0.13)).toBeCloseTo(1 / GROUND_RETURN, 6)
    // Snow is over the card even shaded.
    expect(groundKey(0.75, 1)).toBe(1)
  })

  // It was pegged there under every daylight sky: one stop for all of them.
  test('a daylight yard is metered, not held at the ceiling', () => {
    const turf = groundKey(luminance(new Color(SCAPE_CONFIG.palette.meadow)), 1)

    for (const light of [ 2, 2.2, METER_REF ])
      expect(meteredExposure(light, 1, turf)).toBeLessThan(exposureCeiling(1))
    expect(meteredExposure(2, 1, turf)).toBeGreaterThan(meteredExposure(METER_REF, 1, turf))
  })
})

describe('a cut and a drift', () => {
  const here = { clock: 0.4, year: 0.5, view: 100 }

  test('a scrub of either clock or a jump of the frame is a cut', () => {
    expect(isCut(here, { ...here, clock: 0.6 })).toBe(true)
    expect(isCut(here, { ...here, year: 0.1 })).toBe(true)
    expect(isCut(here, { ...here, view: 16 })).toBe(true)
  })

  test('the cycle running, its wrap and a wheel of zoom are drifts', () => {
    expect(isCut(here, { clock: 0.401, year: 0.5001, view: 112 })).toBe(false)
    expect(isCut({ ...here, clock: 0.999 }, { ...here, clock: 0.001 })).toBe(false)
  })
})
