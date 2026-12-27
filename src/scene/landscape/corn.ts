import type { Occluders } from '../contact.ts'
import { footprintDistance } from '../props/caster-light.ts'
import { CASTER_STRIDE } from '../props/casters.ts'
import type { BufferGeometry } from 'three'
import type { Place, Plant, Sower } from './stand.ts'


/**
 * The corn: bere barley, standing thick on the fields under it this year.
 *
 * It was a scatter of drills over six islands, one to every few square metres,
 * so a field was straws on a bare hill. A stand follows the camera
 * (`stand.ts`), so the field in the frame is closed over its own soil.
 *
 * It is sown broadcast, by hand, so there are no rows but the rigs'; it ripens
 * in patches, greener where the ground is damp; and the wind lodges it, so
 * here and there it lies nearly flat, all one way.
 */

/** Clumps to a square metre: past this no soil shows between them. */
export const CORN_DENSITY = 20

/** Metres of view over which the stand thins to its ground: an ear is under a pixel. */
export const CORN_FRAME = [ 70, 130 ] as const

/** The clumps a tier sows, for each tuft of turf it does: a clump is thrice the triangles on a tenth of the ground. */
export const CORN_SHARE = 1 / 6

/** How much of a corn field's claim a clump needs: the headland stays bare. */
export const CORN_CLAIM = 0.3

/** Standing height, metres, and a clump's radius. */
export const CORN_TALL = 0.86

const CORN_WIDE        = 0.3

/** How far a standing and a lodged clump lean, as a share of their height. */
export const CORN_LEAN = [ 0.12, 1.3 ] as const

/** The tint on a clump that is still green, and on one that is ripe, linear. */
const GREEN = [ 0.46, 0.62, 0.3 ] as const
const RIPE  = [ 0.94, 0.86, 0.44 ] as const

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const smooth  = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** A smooth field over the ground, −1..1, its features `span` metres across. */
function drift (x: number, z: number, span: number, phase: number): number {
  const [ u, v ] = [ x / span + phase, z / span - phase ]

  return (Math.sin(u * 2.1 + 1.6 * Math.sin(v * 1.3)) + Math.sin(v * 2.6 - u * 0.8 + 1.9 * Math.sin(u * 0.9))) / 2
}

/** How flat the wind has laid the corn at a point, 0 standing to 1 lodged: patches over about a tenth of a field. */
export function lodged (x: number, z: number): number {
  return smooth(0.55, 0.85, drift(x, z, 4.2, 11.3))
}

/** The weeks the bere is up from bare ground to full height, and the week it is cut, as phases of the year. */
export const CORN_UP  = [ 0.28, 0.46 ] as const
export const CORN_CUT = [ 0.68, 0.7 ] as const

/** What the sickle leaves, as a share of the standing height. */
export const STUBBLE = 0.2

/** How tall the corn stands at a phase of the year, 0..1: it grows to midsummer, is cut, and its stubble is ploughed in the spring. */
export function cornStature (phase: number): number {
  if (phase < CORN_UP[0])
    return STUBBLE * (1 - smooth(CORN_UP[0] - 0.06, CORN_UP[0], phase))

  return smooth(CORN_UP[0], CORN_UP[1], phase) * (1 - (1 - STUBBLE) * smooth(CORN_CUT[0], CORN_CUT[1], phase))
}

export interface CornOptions {
  geometry: BufferGeometry
  casters:  Occluders
  water:    number

  /** How much a field under corn claims a point, 0..1. */
  claim(x: number, z: number): number

  /** The prevailing wind, unit: the way the field is laid. */
  wind: { x: number, z: number }
}

/** The barley, for a {@link Stand}. */
export function cornSower ({ geometry, casters, water, claim, wind }: CornOptions): Sower {
  // Only what stands in or beside a field can be in the corn's way.
  const near: number[] = []

  for (let at = 0; at < casters.length; at += CASTER_STRIDE)
    if (claim(casters[at], casters[at + 2]) > 0)
      near.push(at)

  return {
    name:    'corn',
    geometry,
    density: CORN_DENSITY,
    frame:   CORN_FRAME,
    stature: ({ phase, snow }) => cornStature(phase) * (1 - clamp01(snow / 0.5)),
    grows:   (x, y, z) => y > water + 0.6 && claim(x, z) > CORN_CLAIM * 0.5,

    sow ({ x, z, keep, roll, tint, size }: Place): Plant | null {
      const share = claim(x, z)

      if (keep > smooth(CORN_CLAIM * 0.6, CORN_CLAIM * 1.8, share))
        return null

      for (const at of near)
        if (footprintDistance(x, z, casters, at) < 0.12)
          return null

      const flat  = lodged(x, z)
      const tall  = CORN_TALL * (0.78 + 0.34 * roll) * (0.92 + 0.12 * drift(x, z, 9, 3)) * smooth(0, 0.6, share + 0.2)
      const lean  = tall * (CORN_LEAN[0] * (0.4 + 1.2 * roll) + (CORN_LEAN[1] - CORN_LEAN[0]) * flat)
      const ripe  = clamp01(0.72 + 0.4 * drift(x, z, 6.5, 7) + 0.4 * (tint - 0.5))
      const tone  = 0.88 + 0.24 * size
      const color = GREEN.map((green, k) => (green + (RIPE[k] - green) * ripe) * tone) as [number, number, number]

      return {
        // A clump laid over keeps its length, so it stands lower.
        tall:  tall * (1 - 0.55 * flat),
        wide:  CORN_WIDE * (0.8 + 0.4 * size),
        leanX: wind.x * lean,
        leanZ: wind.z * lean,
        color,
      }
    },
  }
}
