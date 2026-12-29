import { boxMean } from './height-raster.ts'
import type { SkyGrid } from './height-raster.ts'

/**
 * The five reaches, metres, and what each may take away.
 *
 * The first is contact — a stone's own skirt, the dark line at a wall foot. The
 * second is a building's or a stand's shade on the yard beside it. The third is
 * the foot of a crag. The last two are the *terrain's* own sky: a gully between
 * two knolls, a corrie under a fell, the floor of a fjord — ground that is open
 * straight up and still sees half the sky it would on a summit, because the
 * land stands round it. Without them a hollow was lit exactly as brightly as
 * the ridge above it and the islands shaded as one flat sheet under overcast.
 *
 * A point is fully occluded at a reach when the average top round it stands
 * `SLOPE` × the reach above it. The wide reaches cost a box blur each at the
 * bake and nothing in any frame: the read is the fetch it always was.
 */
export const SKY_REACHES = [ 1.2, 3.5, 9, 26, 70 ] as const
export const SKY_WEIGHTS = [ 0.42, 0.38, 0.32, 0.45, 0.4 ] as const

/** The first reach that is the terrain's: from here on the average is of the ground, not of what stands on it. */
export const TERRAIN_REACH = 3

/**
 * The slope that closes a reach. The terrain's reaches close on a gentler one:
 * a wall that fills the sky stands a metre over a metre, a glen side that does
 * stands three over twenty-six.
 */
export const SKY_SLOPES = [ 0.7, 0.7, 0.7, 0.12, 0.07 ] as const

export interface SkyBake {
  data: Uint8Array

  /** The height range the two height channels span. */
  lo: number
  hi: number
}

/**
 * The bake itself, from the two height grids. Pure, and the thing the tests
 * state their claims about.
 *
 * `ground` is the terrain alone; `top` is everything, and is never below it.
 * `tall` is what the sun walks, where that is not `top` ({@link standCrowns}).
 */
export function bakeSky (grid: SkyGrid, ground: Float32Array, top: Float32Array, tall = top): SkyBake {
  const cells   = grid.size * grid.size
  const texel   = grid.span / grid.size
  const data    = new Uint8Array(cells * 4)
  const lit     = new Float32Array(cells * 2).fill(1)
  const scratch = new Float32Array(cells)
  const mean    = new Float32Array(cells)
  let lo = Infinity
  let hi = -Infinity

  for (let cell = 0; cell < cells; cell += 1) {
    lo = Math.min(lo, ground[cell])
    hi = Math.max(hi, tall[cell])
  }

  for (const [ step, reach ] of SKY_REACHES.entries()) {
    const span   = Math.max(1, Math.round(reach / texel))
    const weight = SKY_WEIGHTS[step]
    const full   = 1 / (span * texel * SKY_SLOPES[step])

    // The terrain's reaches ask about the land alone: a lone byre does not
    // close the sky over a field seventy metres off.
    boxMean(step < TERRAIN_REACH ? top : ground, grid.size, span, scratch, mean)

    for (let cell = 0; cell < cells; cell += 1) {
      const low  = (mean[cell] - ground[cell]) * full
      const high = (mean[cell] - top[cell]) * full

      // Most of the world is open sea or open ground: nothing to take.
      if (low > 0)
        lit[cell * 2] *= 1 - weight * (low > 1 ? 1 : low)
      if (high > 0)
        lit[cell * 2 + 1] *= 1 - weight * (high > 1 ? 1 : high)
    }
  }

  const range = Math.max(1e-3, hi - lo)

  for (let cell = 0; cell < cells; cell += 1) {
    data[cell * 4]     = Math.round(lit[cell * 2] * 255)
    data[cell * 4 + 1] = Math.round(lit[cell * 2 + 1] * 255)
    data[cell * 4 + 2] = Math.round((ground[cell] - lo) / range * 255)
    data[cell * 4 + 3] = Math.round((tall[cell] - lo) / range * 255)
  }

  return { data, lo, hi }
}
