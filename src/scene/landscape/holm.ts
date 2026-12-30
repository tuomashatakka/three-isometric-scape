import { smoothstep } from 'threejs-scene'
import type { ScapeConfig } from '../config.ts'
import type { HolmSpec } from '../config-holms.ts'
import { hypot } from '../hypot.ts'
import { gradientNoise } from '../noise.ts'


/**
 * The wild islands, as ground.
 *
 * They stand between the islands' patches, so like the skerries they are a
 * world-space term folded into the composite field as a maximum: the
 * bathymetry, the ferry routes, the shelter map and the scatter all read them
 * off the one height field.
 */
export interface Holm {
  x: number
  z: number

  /** Metres from the middle to the shore on the long axis, before the coast wanders. */
  radius: number

  /** The furthest the shelf can reach from the middle, in metres. Past it is the sea bed. */
  reach: number

  /** The ground at a point in absolute world height; the sea bed off the shelf. */
  heightAt(x: number, z: number): number
}

export interface Holms {
  list: readonly Holm[]
  heightAt(x: number, z: number): number
}

/**
 * The shore's wandering, each octave as a feature size and a reach in shares of
 * the radius: the lie of the land, its headlands, and the coves between them.
 * Sized on the holm, so the smallest has as much of a coast as the largest.
 */
const COAST = [
  { scale: 0.95, share: 0.62 },
  { scale: 0.42, share: 0.34 },
  { scale: 0.19, share: 0.13 },
] as const

/** The most {@link gradientNoise} comes to, and with it the most the shore can stand out. */
const NOISE_PEAK = 0.71
const WANDER     = NOISE_PEAK * COAST.reduce((sum, { share }) => sum + share, 0)

/** Metres of shelf from the shore to the sea bed. */
const SHELF = 24

/** The relief on the crown: feature sizes in metres, and each one's share of the holm's height. */
const RELIEF = [
  { scale: 24, share: 0.75 },
  { scale: 9, share: 0.3 },
] as const

/** One holm's ground. */
export function createHolm (config: ScapeConfig, spec: HolmSpec, seed: number): Holm {
  const { waterLevel, seabedDrop } = config.terrain
  const { x: midX, z: midZ }       = spec
  const seabed                     = waterLevel - seabedDrop
  const stretch                    = Math.max(1, spec.stretch ?? 1)
  const turn                       = (spec.turn ?? 0) * Math.PI / 180
  const cos                        = Math.cos(turn)
  const sin                        = Math.sin(turn)
  const long                       = spec.radius * stretch
  const reach                      = long * (1 + WANDER) + SHELF * stretch

  return {
    x:      midX,
    z:      midZ,
    radius: long,
    reach,

    heightAt (x, z) {
      const dx = x - midX
      const dz = z - midZ

      if (hypot(dx, dz) >= reach)
        return seabed

      // Measured across the short axis, so a metre here is at most a metre there.
      const along = (dx * cos + dz * sin) / stretch
      const wide  = dz * cos - dx * sin
      const coast = COAST.reduce((sum, { scale, share }, octave) =>
        sum + gradientNoise(dx / (scale * spec.radius) + 40, dz / (scale * spec.radius) + 40, seed + octave * 53) * share, 0)
      const shore = spec.radius * (1 + coast)
      const out   = hypot(along, wide) - shore

      if (out >= SHELF)
        return seabed
      if (out >= 0)
        return seabed + seabedDrop * Math.pow(1 - out / SHELF, 1.6)

      // A dome that leaves the water at a beach's grade, with knolls and hollows
      // on it that fade out before the shore and never dip back under the sea.
      const inland = Math.min(1, -out / shore)
      const dome   = spec.height * smoothstep(-0.08, 0.95, inland) * (1 - Math.exp(-inland * 9))
      const knolls = RELIEF.reduce((sum, { scale, share }, octave) =>
        sum + gradientNoise(x / scale, z / scale, seed + octave * 31) * share, 0)

      return waterLevel + Math.max(dome * 0.3, dome + spec.height * knolls * smoothstep(0.04, 0.4, inland)) + 0.05
    },
  }
}

/** Every holm in the config, and the highest of them at a point. */
export function createHolms (config: ScapeConfig): Holms {
  const seabed = config.terrain.waterLevel - config.terrain.seabedDrop
  const list   = config.archipelago.holms.map((spec, index) =>
    createHolm(config, spec, (config.seed ^ 0x40_1f) + index * 977))

  return {
    list,

    heightAt (x, z) {
      let height = seabed

      for (const holm of list)
        if (Math.abs(x - holm.x) < holm.reach && Math.abs(z - holm.z) < holm.reach)
          height = Math.max(height, holm.heightAt(x, z))

      return height
    },
  }
}

/**
 * Throws where a holm's shelf runs up an island's own shore or off the world.
 * `clear` is how far that island's ground can reach from its middle. The corner
 * of its patch past that is empty water, and a holm may stand there.
 */
export function assertHolmsClear (
  config:  ScapeConfig,
  holms:   Holms,
  islands: readonly { id: string, x: number, z: number, clear: number }[],
): void {
  const halfWorld = config.archipelago.worldSize * 0.5

  for (const { x, z, reach } of holms.list) {
    if (Math.abs(x) + reach > halfWorld || Math.abs(z) + reach > halfWorld)
      throw new Error(`the holm at (${x}, ${z}) leaves the archipelago plane`)

    for (const island of islands)
      if (hypot(x - island.x, z - island.z) < island.clear + reach)
        throw new Error(`the holm at (${x}, ${z}) runs into ${island.id}`)
  }
}
