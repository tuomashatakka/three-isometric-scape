/**
 * A holm: a wild island in the open water between the holdings.
 *
 * No farm, no jetty and no survey of its own, so it costs its ground and what
 * grows on it. It is placed in world metres because it belongs to no patch.
 */
export interface HolmSpec {
  x: number
  z: number

  /** Metres from the middle to the shore, before the coast wanders. */
  radius: number

  /** Metres the crown stands over mean water. */
  height: number

  /** How many times longer than wide it is, and the bearing it is long on, in degrees. Omitted is round. */
  stretch?: number
  turn?:    number
}

/**
 * Two groups: a crescent in the western sound, and a scatter over the wide water
 * east of the home island. A holm's shelf keeps clear of every island and
 * of the edge of the world, which `assertHolmsClear` checks.
 */
export const SCAPE_HOLMS: readonly HolmSpec[] = [
  // The western crescent, thinning at both ends.
  { x: -496, z: -304, radius: 16, height: 3.4, stretch: 1.15, turn: 60 },
  { x: -456, z: -246, radius: 19, height: 4, stretch: 1.1, turn: 45 },
  { x: -408, z: -186, radius: 26, height: 5.2, stretch: 1.1, turn: 50 },
  { x: -326, z: -136, radius: 39, height: 8.8, stretch: 1.45, turn: 35 },
  { x: -262, z: -92, radius: 13, height: 2.4 },
  { x: -182, z: -138, radius: 32, height: 6, stretch: 1.25, turn: -15 },

  // The eastern scatter, round one large island.
  { x: 184, z: -166, radius: 34, height: 6.4, stretch: 1.2, turn: -40 },
  { x: 302, z: -152, radius: 36, height: 6.8, stretch: 1.35, turn: 20 },
  { x: 432, z: -88, radius: 58, height: 9, stretch: 1.3, turn: -30 },
  { x: 396, z: -205, radius: 16, height: 2.9 },
  { x: 528, z: -166, radius: 30, height: 5.6, stretch: 1.3, turn: 65 },
  { x: 570, z: -40, radius: 34, height: 6.4, stretch: 1.2, turn: 80 },
  { x: 328, z: -52, radius: 19, height: 3.4, stretch: 1.2, turn: 0 },
  { x: 440, z: 42, radius: 29, height: 4.8, stretch: 1.35, turn: 10 },
  { x: 588, z: 50, radius: 17, height: 3 },
  { x: 672, z: 112, radius: 24, height: 4.3, stretch: 1.2, turn: 10 },
]
