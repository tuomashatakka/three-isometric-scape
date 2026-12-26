import { valueNoise } from '../noise.ts'


/**
 * The shelf every island stands on.
 *
 * The composite height field is islands on a bathtub: past each coast the bed
 * falls from a metre under the waterline to the flat floor nine metres down in
 * one cell of the survey, and the floor runs flat from there to the next
 * island. The water's body (`water-body.ts`) is a measured model of the bed
 * seen through coastal water, and on a bathtub it only ever saw deep water —
 * so no frame showed the ring of turquoise going to bottle-green going to blue
 * that is most of what tells an aerial photograph of a coast from a model of
 * one, and the wide frames' islands read as stickers on a plate.
 *
 * The shelf is the bed the water body reads, not the bed the terrain draws:
 * a profile in distance from the nearest shallow water, `SHELF_FOOT` deep at the
 * coast and reaching the mask's saturation (`MAX_DEPTH`) a shelf's width out.
 * The width is a world field — broad sand banks off one shore, steep-to rock
 * off the next — so the ring breathes along the coast instead of being a
 * contour drawn round it. It only ever makes water shallower than the field
 * says, never dry, and it is laid on the depth grid the shore mask already
 * bakes: a two-pass chamfer over the grid, no height read, every tier.
 *
 * Everything that reads the mask's depth reads the shelf with it — the body's
 * colour, the surf's band (a shelving coast breaks further out), the shallows
 * that freeze first and the caustics — because they are one bed. The roost and
 * the shelter keep the raw plan (`bakeDepthGrid`): a gate is where the *land*
 * pinches the water, not the bank.
 */

/** Metres of water at the shelf's landward foot — deep enough that the sheet is opaque (see the alpha ramp in `water.ts`). */
export const SHELF_FOOT = 0.9

/** The narrowest and broadest shelf, metres from the shallows to where the body saturates. */
export const SHELF_WIDTH = [ 30, 210 ] as const

/** Metres across one patch of the width field: a bank, then a steep-to stretch. */
const SHELF_PATCH = 170

/**
 * How the bed falls across the shelf. Dean's beach profile (`x^(2/3)`) drops
 * fast at the shore and flattens offshore; a glacial shelf is the other way
 * round — a planed platform that runs shallow and then breaks at its edge — and
 * over one the ring reads as a band rather than a line round the coast.
 */
export const SHELF_PROFILE = 1.15

const SEED_SALT = 0x5e1f

/** How wide the shelf is at a world point, metres. */
export function shelfWidth (x: number, z: number, seed: number): number {
  const field = 0.65 * valueNoise(x / SHELF_PATCH, z / SHELF_PATCH, seed ^ SEED_SALT) +
    0.35 * valueNoise(x / (SHELF_PATCH * 0.37), z / (SHELF_PATCH * 0.37), (seed ^ SEED_SALT) + 31)
  const t     = Math.min(1, Math.max(0, (field - 0.25) / 0.5))

  return SHELF_WIDTH[0] + (SHELF_WIDTH[1] - SHELF_WIDTH[0]) * t * t * (3 - 2 * t)
}

/** The shelf's depth, metres, `distance` metres out from the shallows on a shelf `width` wide — before the cap at `MAX_DEPTH`. */
export function shelfDepth (distance: number, width: number, maxDepth: number): number {
  const t = Math.min(1, Math.max(0, distance) / Math.max(1, width))

  return SHELF_FOOT + (maxDepth - SHELF_FOOT) * t ** SHELF_PROFILE
}

/**
 * One line of the squared distance transform (Felzenszwalb and Huttenlocher,
 * 2012): the lower envelope of the parabolas standing on `line`, in place.
 */
function envelope (line: Float64Array, length: number, foot: Int32Array, from: Float64Array, source: Float64Array): void {
  source.set(line)

  let last = -1

  for (let q = 0; q < length; q += 1) {
    if (!Number.isFinite(source[q]))
      continue

    let start = Number.NEGATIVE_INFINITY

    while (last >= 0) {
      const p = foot[last]
      start   = (source[q] + q * q - source[p] - p * p) / (2 * (q - p))

      if (start > from[last])
        break
      last -= 1
      start = Number.NEGATIVE_INFINITY
    }
    last      += 1
    foot[last] = q
    from[last] = start
  }

  if (last < 0)
    return

  for (let q = 0, k = 0; q < length; q += 1) {
    while (k < last && from[k + 1] < q)
      k += 1
    line[q] = (q - foot[k]) ** 2 + source[foot[k]]
  }
}

/**
 * Texels from every texel of a `size`² grid to the nearest one `inside`,
 * exactly; infinite where there is none.
 *
 * It was a two-pass chamfer, "within a few percent of euclidean". The distance
 * was, and its *gradient* was not: a chamfer's level sets are octagons, so the
 * seaward bearing baked off it (`shore-mask.ts`) took eight values, and the
 * surf, the sand ripples and the race were combed along the creases.
 */
export function distanceField (inside: (slot: number) => boolean, size: number): Float32Array {
  const field  = new Float32Array(size * size)
  const line   = new Float64Array(size)
  const source = new Float64Array(size)
  const from   = new Float64Array(size)
  const foot   = new Int32Array(size)

  for (let i = 0; i < field.length; i += 1)
    field[i] = inside(i) ? 0 : Number.POSITIVE_INFINITY

  const sweep = (first: number, stride: number): void => {
    for (let i = 0; i < size; i += 1)
      line[i] = field[first + i * stride]
    envelope(line, size, foot, from, source)
    for (let i = 0; i < size; i += 1)
      field[first + i * stride] = line[i]
  }

  for (let column = 0; column < size; column += 1)
    sweep(column, size)
  for (let row = 0; row < size; row += 1)
    sweep(row * size, 1)

  return field.map(Math.sqrt)
}

/**
 * Lay the shelf over a depth grid (fractions of `maxDepth`, row-major, `size`²
 * over `span` metres centred on the origin), returning a new grid. A texel's
 * depth is the lesser of the field's and the shelf's, the shelf measured from
 * the nearest texel at or under {@link SHELF_FOOT}.
 */
export function shelveDepth (depth: Float32Array, size: number, span: number, maxDepth: number, seed: number): Float32Array {
  const step    = span / (size - 1)
  const foot    = SHELF_FOOT / maxDepth
  const reach   = distanceField(slot => depth[slot] <= foot, size)
  const shelved = new Float32Array(depth.length)

  for (let row = 0; row < size; row += 1)
    for (let column = 0; column < size; column += 1) {
      const slot     = row * size + column
      const distance = reach[slot] * step

      if (depth[slot] <= foot || !Number.isFinite(distance) || distance >= SHELF_WIDTH[1]) {
        shelved[slot] = depth[slot]
        continue
      }

      const width = shelfWidth(-span / 2 + column * step, -span / 2 + row * step, seed)

      shelved[slot] = Math.min(depth[slot], shelfDepth(distance, width, maxDepth) / maxDepth)
    }

  return shelved
}
