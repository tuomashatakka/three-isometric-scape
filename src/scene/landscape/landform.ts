import { smoothstep } from 'threejs-scene'
import { gradientNoise } from '../noise.ts'


/**
 * The shape an ice sheet leaves.
 *
 * The islands were a value-noise fBm at an 18 m wavelength carrying the whole
 * amplitude: one round hill after another, every one the same size, with a
 * mask over the top that low-passed half of them back down. No ground is made
 * that way. This coast was a rock plain ground over by ice and then half
 * buried in what the ice let go of, and four facts about that are the function:
 *
 * - **the hills are broad** ({@link BROAD_WAVES}), and everything finer is a
 *   fraction of them rather than their equal;
 * - **they lie one way** ({@link ICE_BEARING}, {@link ICE_STRETCH}): whalebacks
 *   and the hollows between them run with the flow, on every island alike,
 *   because it was one ice sheet;
 * - **the hollows are filled.** Till and peat settle in low ground, so a floor
 *   is flat and smooth, a top is ground flat, and the slope is what lies
 *   between — the levels a farm, a field and a path are looking for;
 * - **the high ground is rough.** What stands out of the till is bare rock, so
 *   the finer relief grows with the height ({@link ROUGH_FLOOR}).
 */

/** The bearing the ice moved on, radians. One sheet, so one bearing. */
export const ICE_BEARING = 0.62

/** How much longer a landform is along the flow than across it. */
export const ICE_STRETCH = 1.7

/** Wavelength across the flow, metres, and the weight of each of the two hill scales. */
export const BROAD_WAVES = [[ 108, 0.55 ], [ 47, 0.85 ]] as const

/** The finer relief: wavelength in metres, and its share of the amplitude on the highest ground. */
export const FINE_WAVES = [[ 21, 0.2 ], [ 9.5, 0.075 ], [ 4.7, 0.026 ]] as const

/** The share of the finer relief a filled hollow keeps. */
export const ROUGH_FLOOR = 0.18

/** Half the height between a hollow's floor and a top, as a share of the amplitude. */
const HILL = 0.5

/** How far the hills bend off a straight line, metres, and over what distance. */
const BEND       = 13
const BEND_WAVES = 74

const COS = Math.cos(ICE_BEARING)
const SIN = Math.sin(ICE_BEARING)

/** The land's relief at a point, about -1..1, before the coast sinks it. */
export function landRelief (x: number, z: number, seed: number): number {
  const along  = (x * COS + z * SIN) / ICE_STRETCH
  const across = z * COS - x * SIN
  const u      = along + gradientNoise(along / BEND_WAVES, across / BEND_WAVES, seed ^ 0x3c1) * BEND
  const v      = across + gradientNoise(along / BEND_WAVES, across / BEND_WAVES, seed ^ 0x77d) * BEND

  let broad = 0

  for (const [ index, [ wave, weight ]] of BROAD_WAVES.entries())
    broad += gradientNoise(u / wave, v / wave, seed + index * 131) * weight

  // The S is the infill: it flattens the floors and the tops and leaves the
  // whole fall to the slope between them.
  const stand = smoothstep(-0.62, 0.62, broad)
  const rough = ROUGH_FLOOR + (1 - ROUGH_FLOOR) * stand
  let fine    = 0

  for (const [ index, [ wave, weight ]] of FINE_WAVES.entries())
    fine += gradientNoise(u / wave, v / wave, seed + 977 + index * 97) * weight

  return (stand * 2 - 1) * HILL + fine * rough
}
