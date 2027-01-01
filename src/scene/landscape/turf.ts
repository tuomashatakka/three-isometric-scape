import type { Occluders } from '../contact.ts'
import type { BufferGeometry } from 'three'
import { footprintDistance } from '../props/caster-light.ts'
import { hypot } from '../hypot.ts'
import { CASTER_STRIDE, isBlock } from '../props/casters.ts'
import { leafiness } from '../props/sward.ts'
import { bareness } from '../props/tread.ts'
import { STAND_CELL, standCell } from './stand.ts'
import type { Place, Plant, Sower } from './stand.ts'


/**
 * The turf: grass that stands, under the camera and nowhere else (`stand.ts`).
 *
 * The ground program draws a sward (`props/sward.ts`), and from a yard's
 * distance it was still a sheet of felt with a few tussocks scattered over six
 * islands on it. A field is blades.
 *
 * - **the ground's own green.** A tuft takes its colour from the triangle it
 *   stands on, so it is never a different green from its own ground. Where the
 *   ground is not green nothing grows.
 * - **rank at the foot of things.** Grass is short where it is grazed and
 *   trodden, and long where neither reaches: along a fence, a wall, a boulder.
 *   The contact shade's casters know where all of those are.
 */

/** The most tufts a square metre is offered. */
export const TURF_DENSITY = 22

/** Metres of view over which the turf thins to nothing: a blade is under half a pixel. */
export const TURF_FRAME = [ 34, 64 ] as const

/** Metres over still water under which nothing stands. */
export const TURF_SHORE = 0.55

/** The share of a tuft's height a winter's snow takes: what is left is the rank grass's tips. */
export const TURF_BURIED = 0.8

/** Metres from a footprint over which the grass is rank. */
export const RANK_REACH = 0.8

/** A tuft's height, metres: grazed, in a tussocky patch, and rank. */
export const GRAZED = 0.2
export const PATCHY = 0.2
export const RANK   = 0.42

/** A tuft's radius, metres. */
const SPREAD = 0.2

/** A living blade, as a tint on the ground's own lightness, and its share of the ground's colour. */
const LIVE       = [ 0.72, 1.1, 0.2 ] as const
const LIVE_SHARE = 0.75

/** Bleached grass, as a tint on the ground's own lightness. */
const STRAW = [ 1.45, 1.2, 0.42 ] as const

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** A field of height and straw over the ground, −1..1, a few metres across. Smooth and cheap; no two waves share a period. */
function patches (x: number, z: number): number {
  return (Math.sin(x * 0.71 + Math.sin(z * 0.43) * 1.7) + Math.sin(z * 0.93 - x * 0.31 + Math.sin(x * 0.27) * 2.1)) / 2
}

/** How rank the grass is at `distance` metres from the nearest footprint: 1 at its foot, 0 out of reach. */
export function rankness (distance: number): number {
  const t = clamp01(1 - distance / RANK_REACH)

  return t * t * (3 - 2 * t)
}

/** A tuft's height in metres, for how green the ground is, how rank, its patch (−1..1) and its own roll (0..1). */
export function tuftHeight (leaf: number, rank: number, patch: number, roll: number): number {
  const open = (GRAZED + PATCHY * clamp01(patch) * leaf) * (0.45 + 0.55 * leaf)

  return Math.max(open, RANK * rank) * (0.7 + 0.6 * roll)
}

/** Every caster under the cells its footprint and the rank strip round it touch, as offsets into the casters. */
function fileCasters (casters: Occluders): Map<string, number[]> {
  const filed = new Map<string, number[]>()

  for (let c = 0; c < casters.length; c += CASTER_STRIDE) {
    const block      = isBlock(casters, c)
    const reach      = RANK_REACH + (block ? hypot(casters[c + 4], casters[c + 5]) : casters[c + 3])
    const [ ax, az ] = [ casters[c], casters[c + 2] ]
    const [ bx, bz ] = block ? [ ax, az ] : [ casters[c + 4], casters[c + 6] ]
    const last       = (v: number): number => (Math.floor(v / STAND_CELL) + 1) * STAND_CELL

    for (let x = Math.min(ax, bx) - reach; x < last(Math.max(ax, bx) + reach); x += STAND_CELL)
      for (let z = Math.min(az, bz) - reach; z < last(Math.max(az, bz) + reach); z += STAND_CELL) {
        const key  = standCell(x, z)
        const cell = filed.get(key)

        if (cell)
          cell.push(c)
        else
          filed.set(key, [ c ])
      }
  }

  return filed
}

export interface TurfOptions {
  geometry: BufferGeometry
  casters:  Occluders
  water:    number

  /** How much something else that is sown claims a point, 0..1: grass gives way to the corn, and to feet. */
  claim(x: number, z: number): number

  /** The prevailing wind, unit: the way the field is laid. */
  wind: { x: number, z: number }
}

/** The grass, for a stand. */
export function turfSower ({ geometry, casters, water, claim, wind }: TurfOptions): Sower {
  const filed = fileCasters(casters)

  /** The nearest footprint, metres; negative inside something solid. */
  const nearestTo = (cell: string, x: number, z: number): number =>
    (filed.get(cell) ?? []).reduce((least, at) => Math.min(least, footprintDistance(x, z, casters, at)), Infinity)

  return {
    name:    'turf',
    geometry,
    density: TURF_DENSITY,
    frame:   TURF_FRAME,
    stature: ({ snow }) => 1 - TURF_BURIED * clamp01(snow / 0.6),
    grows:   (_x, y) => y >= water + TURF_SHORE,

    sow ({ x, y, z, r, g, b, keep, roll, tint, size }: Place, cell: string): Plant | null {
      const near = nearestTo(cell, x, z)
      const open = 1 - 0.85 * claim(x, z)
      const leaf = leafiness(r, g, b) * open
      const rank = rankness(near) * clamp01((y - water - 0.8) / 0.6) * open

      if (near < 0.03 || y < water + TURF_SHORE || keep > Math.max(Math.sqrt(leaf), rank * bareness(r, g, b)))
        return null

      const patch = patches(x, z)
      const tall  = tuftHeight(leaf, rank, patch, roll)
      const lie   = tall * (0.15 + 0.35 * roll)

      // The ground's own colour leant toward a living green, rank grass greenest,
      // and straw on the tufts that have gone over.
      const lum   = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const live  = LIVE_SHARE + (1 - LIVE_SHARE) * rank
      const straw = tint * tint * (0.2 + 0.4 * clamp01(patch)) * (1 - rank)
      const color = [ r, g, b ].map((ground, k) => {
        const green = ground + (lum * LIVE[k] - ground) * live

        return green + (lum * STRAW[k] - green) * straw
      }) as [number, number, number]

      return { tall, wide: SPREAD * (0.75 + 0.5 * size), leanX: wind.x * lie, leanZ: wind.z * lie, color }
    },
  }
}
