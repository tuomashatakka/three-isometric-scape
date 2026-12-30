import { hash2 } from 'threejs-scene'
import { hypot } from '../hypot.ts'


/**
 * What a cumulus is heaped of: round heads, packed against each other, with
 * smaller heads on them.
 *
 * The deck used to heap its clouds of the sea's wave map. Value noise has no
 * heads in it: its contours wander, so the cut drew inlets and the light drew
 * marbling. Convection rises in bubbles, so here every level is a crowd of
 * hemispheres and the surface is the highest of them. Where two meet there is a
 * crease, which is the line that reads as cauliflower, and no smooth noise has
 * one.
 *
 * Pure: bytes out, no `three`. The texture round it is `catalogue.ts`'s.
 */

/**
 * Heads a side of the tile at each level. No count divides another, so the
 * levels never line up into a lattice. A hemisphere is as tall as it is wide,
 * so a level's height falls with its count and wants no weight of its own.
 */
export const HEAD_COUNTS = [ 5, 12, 27 ] as const

/** The least and most a head's radius is, in cells: wide enough that a crowd leaves no floor showing. */
const HEAD_RADIUS = [ 0.62, 1.05 ] as const

/**
 * The mean and the standard deviation the height is stretched to: what the
 * cover's cut was tuned on, so a cover is still that much cloud.
 */
export const HEAD_MEAN   = 0.44
export const HEAD_SPREAD = 0.15

/** How hard the baked slope leans, per unit of height a texel at {@link HEADS_SIZE}. */
const HEAD_RELIEF = 17

/** Texels a side. */
export const HEADS_SIZE = 512

/** One level's heads, splatted onto the tile and wrapped round its edges. */
function crowd (size: number, count: number, seed: number): Float32Array {
  const field         = new Float32Array(size * size)
  const cell          = size / count
  const [ low, high ] = HEAD_RADIUS
  const wrap          = (at: number): number => (at % size + size) % size

  for (let row = 0; row < count; row += 1)
    for (let column = 0; column < count; column += 1) {
      const key    = row * count + column
      const x      = (column + hash2(key + 0.31, seed + 1.7)) * cell
      const y      = (row + hash2(key + 0.67, seed + 5.3)) * cell
      const radius = (low + (high - low) * hash2(key + 0.13, seed + 9.1)) * cell

      for (let v = Math.ceil(y - radius); v <= y + radius; v += 1)
        for (let u = Math.ceil(x - radius); u <= x + radius; u += 1) {
          const off = hypot(u - x, v - y) / radius
          const at  = wrap(v) * size + wrap(u)

          if (off < 1)
            field[at] = Math.max(field[at], radius / size * Math.sqrt(1 - off * off))
        }
    }

  return field
}

/** The heap's height, every level summed, stretched to {@link HEAD_MEAN} and {@link HEAD_SPREAD}. */
function heap (size: number, seed: number): Float32Array {
  const total = new Float32Array(size * size)

  for (const [ level, count ] of HEAD_COUNTS.entries())
    crowd(size, count, seed + level * 101).forEach((height, at) => {
      total[at] += height
    })

  const mean   = total.reduce((sum, height) => sum + height, 0) / total.length
  const spread = Math.sqrt(total.reduce((sum, height) => sum + (height - mean) ** 2, 0) / total.length)

  return total.map(height => Math.min(1, Math.max(0, HEAD_MEAN + (height - mean) / spread * HEAD_SPREAD)))
}

/**
 * The map: the height in red, its slope in green and blue about a half, the
 * layout `water.wave` has. It tiles at `size` exactly.
 */
export function bakeCloudHeads (size: number, seed: number): Uint8Array {
  const height = heap(size, seed)
  const out    = new Uint8Array(size * size * 4)
  const relief = HEAD_RELIEF * size / HEADS_SIZE
  const lean   = (rise: number): number => Math.round((Math.min(1, Math.max(-1, rise * relief)) * 0.5 + 0.5) * 255)

  for (let y = 0; y < size; y += 1) {
    const row   = y * size
    const above = (y + size - 1) % size * size
    const below = (y + 1) % size * size

    for (let x = 0; x < size; x += 1) {
      const at = (row + x) * 4

      out[at]     = Math.round(height[row + x] * 255)
      out[at + 1] = lean((height[row + (x + 1) % size] - height[row + (x + size - 1) % size]) / 2)
      out[at + 2] = lean((height[below + x] - height[above + x]) / 2)
      out[at + 3] = 255
    }
  }

  return out
}
