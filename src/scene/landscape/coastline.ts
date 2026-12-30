import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat, RepeatWrapping } from 'three'
import type { IUniform } from 'three'
import type { ScapeConfig } from '../config.ts'
import type { FarShore, ShoreSample } from './farshore.ts'
import { SHELF_FOOT, SHELF_PROFILE, SHELF_WIDTH, shelfWidth } from './shelf.ts'
import { MAX_DEPTH } from './shore-mask.ts'
import { sampleBetween, sectionAt } from './skyline.ts'
import type { SectionPoint } from './skyline.ts'


/**
 * The far coast's waterline, as the sea reads it.
 *
 * The bathymetry mask (`shore-mask.ts`) covers the inhabited world, a square
 * the far coast stands outside of: past its border the mask clamps to deep
 * seabed. So every term that reads the bed — the shelf's turquoise ring, the
 * surf's band, the alpha ramp that lets a beach show through, the shallows that
 * freeze first — stopped at the islands, and the largest coast in every wide
 * frame met black water along a line drawn with a knife: a paper cutout laid on
 * the sea.
 *
 * The far coast is a polar thing — one cross-section a bearing — so its bed is
 * too. Per bearing, the radius at which the section first climbs out of the
 * water ({@link farCoastline}) and the shelf's width there; the fragment takes
 * its own radius and bearing, reads one texel of a strip, and has the metres of
 * open water between it and the coast. A beach (a tenth of the shelf) and
 * the islands' own shelf profile turn that into a depth, and `scapeShore` takes
 * the lesser of it and the mask's — one bed, so the tint, the trim, the
 * breakers, the caustics and the ice walk up the far coast's beaches exactly as
 * they walk up an island's. The seaward bearing is the inward radial.
 *
 * Cost: one 720×1 half-float strip, a tap the fragment only takes once it is
 * further out than the nearest the waterline comes less a shelf.
 */

/** Bearings in the strip: half a degree, about 9 m at the nearest the waterline comes. */
export const COAST_STEPS = 720

/** The radius stored on a bearing the sea runs out through: no coast inside the fog. */
export const OPEN_SEA = 20000

/**
 * Metres over which the bed falls from the waterline to the shelf's foot, at
 * most. The islands draw this from their own field; the far coast's mesh stands
 * at a radius the strip only knows to a few metres, so the sheet thins out over
 * a beach rather than ending at a guess. A tenth of the shelf, so a broad bank
 * has a broad strand and a steep-to shore a narrow one — a beach of one width
 * all round read as a ribbon laid along the coast.
 */
export const COAST_BEACH = 20

/** The beach in front of a shelf `width` wide, metres. */
export function beachWidth (width: number): number {
  return Math.min(COAST_BEACH, Math.max(3, width * 0.1))
}

/** Samples down each section before the crossing is bisected. */
const MARCH  = 40
const BISECT = 10

/** The section runs from its toe (−1) to the vale floor (1.6); the waterline is on the face. */
const U_FROM = -1
const U_TO   = 1.6

export interface Coastline {

  /** Metres from the middle of the world to the waterline, per bearing; {@link OPEN_SEA} where there is none. */
  radius: Float32Array

  /** Metres of shelf off that bearing's waterline. */
  width: Float32Array

  /** The nearest the waterline comes, metres — inside it no fragment reads the strip. */
  nearest: number
}

/**
 * Where each bearing's section first stands out of mean water. Marched then
 * bisected, so a bay that drops the foot under the sea moves the waterline up
 * the face with it.
 */
export function farCoastline (config: ScapeConfig, shore: FarShore, steps = COAST_STEPS): Coastline {
  const radius              = new Float32Array(steps).fill(OPEN_SEA)
  const width               = new Float32Array(steps).fill(0)
  const water               = config.terrain.waterLevel
  const sample: ShoreSample = { bearing: 0, distance: 0, crest: 0, land: 0, gap: 0 }
  const point: SectionPoint = { x: 0, y: 0, z: 0, radius: 0 }
  const ring                = shore.samples.length

  let nearest = OPEN_SEA

  for (let i = 0; i < steps; i += 1) {
    sampleBetween(shore, i / steps * ring, sample)
    if (sample.land < 0.02 || sample.crest <= 0)
      continue

    let low  = U_FROM
    let high = Number.NaN

    for (let k = 1; k <= MARCH; k += 1) {
      const u = U_FROM + (U_TO - U_FROM) * k / MARCH

      if (sectionAt(config, sample, u, point).y >= water) {
        high = u
        break
      }
      low = u
    }
    if (Number.isNaN(high))
      continue

    for (let k = 0; k < BISECT; k += 1) {
      const middle = (low + high) / 2

      if (sectionAt(config, sample, middle, point).y >= water)
        high = middle
      else
        low = middle
    }

    sectionAt(config, sample, high, point)
    radius[i] = point.radius
    width[i]  = shelfWidth(point.x, point.z, config.seed)
    nearest   = Math.min(nearest, point.radius)
  }

  return { radius, width, nearest }
}

/** The bed, metres, `distance` metres seaward of the waterline on a shelf `width` wide — the cpu twin of the glsl. */
export function coastDepth (distance: number, width: number): number {
  if (distance <= 0)
    return 0

  const beach = beachWidth(width)

  if (distance < beach)
    return SHELF_FOOT * distance / beach

  const t = Math.min(1, (distance - beach) / Math.max(1, width))

  return Math.min(MAX_DEPTH, SHELF_FOOT + (MAX_DEPTH - SHELF_FOOT) * t ** SHELF_PROFILE)
}

/** The strip on the gpu: radius in r, shelf width in g, repeating round the bearing. */
export function bakeCoastline (coast: Coastline): DataTexture {
  const steps = coast.radius.length
  const data  = new Uint16Array(steps * 2)

  for (let i = 0; i < steps; i += 1) {
    data[i * 2]     = DataUtils.toHalfFloat(coast.radius[i])
    data[i * 2 + 1] = DataUtils.toHalfFloat(coast.width[i])
  }

  const texture = new DataTexture(data, steps, 1, RGFormat, HalfFloatType)

  texture.name        = 'water.coastline'
  texture.wrapS       = RepeatWrapping
  texture.minFilter   = LinearFilter
  texture.magFilter   = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** The strip and the radius inside which no fragment needs to read it — what the water's uniforms take. */
interface CoastUniforms {
  uCoastline: IUniform<DataTexture>
  uCoastNear: IUniform<number>
}

export function coastUniforms (config: ScapeConfig, shore: FarShore): CoastUniforms {
  const coast = farCoastline(config, shore)

  return {
    uCoastline: { value: bakeCoastline(coast) },
    uCoastNear: { value: coast.nearest - SHELF_WIDTH[1] - COAST_BEACH - 8 },
  }
}

const glsl = (value: number): string => value.toFixed(4)

/**
 * The far coast's bed folded into a mask read: the lesser depth wins, and with
 * it the seaward bearing. `shore` is the mask's tided texel; `ground` the world
 * xz. Pasted after the mask's own chunk, read by `scapeShore`.
 */
export const COASTLINE_GLSL = /* glsl */`
  uniform sampler2D uCoastline;
  uniform float uCoastNear;

  vec4 scapeCoastline (vec2 ground, vec4 shore) {
    float coastRadius = length(ground);
    if (coastRadius < uCoastNear) return shore;

    vec2 coast = texture2D(uCoastline, vec2(atan(ground.y, ground.x) * ${glsl(1 / (Math.PI * 2))} + ${glsl(0.5 / COAST_STEPS)}, 0.5)).rg;
    // Behind the waterline the land hides the sea, so water that is seen there
    // lies in an inlet, and deepens going in as it does going out.
    float open = abs(coast.r - coastRadius);
    float beach = clamp(coast.g * 0.1, 3.0, ${glsl(COAST_BEACH)});
    float t = clamp((open - beach) / max(coast.g, 1.0), 0.0, 1.0);
    float bed = open < beach ? ${glsl(SHELF_FOOT)} * open / beach : ${glsl(SHELF_FOOT)} + ${glsl(MAX_DEPTH - SHELF_FOOT)} * pow(t, ${glsl(SHELF_PROFILE)});
    float depth = min(1.0, bed / ${glsl(MAX_DEPTH)});

    if (depth >= shore.r) return shore;
    return vec4(depth, -ground / coastRadius * 0.5 + 0.5, shore.a);
  }
`
