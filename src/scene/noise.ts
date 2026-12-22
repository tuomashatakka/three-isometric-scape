import { hash2, smoothstep } from 'threejs-scene'
import { hypot } from './hypot.ts'


/**
 * Smooth bilinear value noise on the unit lattice.
 *
 * Exported because `hash2` is the wrong tool for anything that wants *regions*.
 * A hash answers per exact coordinate, so sampling it across a surface gives
 * white noise — neighbouring vertices land anywhere in 0..1 and the field has
 * no features at all, only speckle. This interpolates between lattice corners,
 * so a caller that divides its coordinates down gets a field whose feature size
 * it actually chose.
 */
export function valueNoise (x: number, z: number, seed: number): number {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const tx = smoothstep(0, 1, x - x0)
  const tz = smoothstep(0, 1, z - z0)

  const a = corner(x0, z0, seed)
  const b = corner(x0 + 1, z0, seed)
  const c = corner(x0, z0 + 1, seed)
  const d = corner(x0 + 1, z0 + 1, seed)

  const top    = a + (b - a) * tx
  const bottom = c + (d - c) * tx
  return top + (bottom - top) * tz
}

/**
 * The lattice-corner hashes, remembered.
 *
 * `hash2` is a `Math.sin`, and every height read in the archipelago takes a
 * few dozen of them — profiled in the browser it was over a third of the
 * page's first load. Neighbouring reads share corners (a slope is four reads a
 * few centimetres apart, an octave's cell is metres wide), so a direct-mapped
 * table keyed on the exact integer corner and seed answers most of them. A
 * miss computes `hash2` with the same arguments as before, so every value is
 * bit-identical; a corner past the int32 range skips the table.
 */
const CORNER_BITS = 16
const CORNER_X    = new Int32Array(1 << CORNER_BITS)
const CORNER_Z    = new Int32Array(1 << CORNER_BITS)
const CORNER_SEED = new Float64Array(1 << CORNER_BITS).fill(Number.NaN)
const CORNER_HASH = new Float64Array(1 << CORNER_BITS)

function corner (x0: number, z0: number, seed: number): number {
  const slot = (Math.imul(x0, 73_856_093) ^ Math.imul(z0, 19_349_663) ^ Math.imul(seed, 83_492_791)) >>> 32 - CORNER_BITS

  if (CORNER_SEED[slot] === seed && CORNER_X[slot] === x0 && CORNER_Z[slot] === z0)
    return CORNER_HASH[slot]

  const value = hash2(x0 + seed * 0.013, z0 - seed * 0.017)

  if (x0 === (x0 | 0) && z0 === (z0 | 0)) {
    CORNER_SEED[slot] = seed
    CORNER_X[slot]    = x0
    CORNER_Z[slot]    = z0
    CORNER_HASH[slot] = value
  }
  return value
}

/** Sixty-four unit vectors round the compass, so a corner's lean costs a table read and not a sine. */
const LEANS  = 64
const LEAN_X = Float64Array.from({ length: LEANS }, (_, index) => Math.cos(index / LEANS * Math.PI * 2))
const LEAN_Z = Float64Array.from({ length: LEANS }, (_, index) => Math.sin(index / LEANS * Math.PI * 2))

function lean (x0: number, z0: number, dx: number, dz: number, seed: number): number {
  const at = Math.min(LEANS - 1, Math.floor(corner(x0, z0, seed) * LEANS))

  return LEAN_X[at] * dx + LEAN_Z[at] * dz
}

/**
 * Gradient noise on the unit lattice, about -0.7..0.7.
 *
 * Value noise puts its peaks *on* the lattice, so as terrain it is a grid of
 * round mounds. Here the corners carry a slope and a height of nothing, and the
 * hills fall between them at no fixed place, in no fixed shape. The quintic
 * fade keeps the curvature continuous, which is what a lit slope shows.
 */
export function gradientNoise (x: number, z: number, seed: number): number {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const dx = x - x0
  const dz = z - z0
  const tx = dx * dx * dx * (dx * (dx * 6 - 15) + 10)
  const tz = dz * dz * dz * (dz * (dz * 6 - 15) + 10)

  const a = lean(x0, z0, dx, dz, seed)
  const b = lean(x0 + 1, z0, dx - 1, dz, seed)
  const c = lean(x0, z0 + 1, dx, dz - 1, seed)
  const d = lean(x0 + 1, z0 + 1, dx - 1, dz - 1, seed)

  const near = a + (b - a) * tx
  return near + (c + (d - c) * tx - near) * tz
}

/**
 * Where the central massif is, when nobody says otherwise.
 *
 * The lift exists so the island has high ground in the middle rather than a
 * uniform field of dunes, so it is a fact about the *island* — but this sampler
 * is also the field behind the clouds, the aurora and the mist, and those pass
 * coordinates in their own texture spaces where a lift centred on the world
 * origin means nothing at all. They get the default and ignore it; the terrain
 * passes its own radius, so a bigger island keeps its massif instead of
 * flattening out into the sea it grew into.
 */
const LIFT_RADIUS = 58

/**
 * How much of the amplitude the lift is worth at the centre.
 *
 * The fBm alone averages to nothing, so an island built from it is a field of
 * dunes with no shape at the scale you actually look at it — and the bigger the
 * island, the flatter it reads, because the falloff still has to bring the whole
 * rim down to the same sea. The lift is the massif: what makes the middle high
 * ground and the edges low, so a beck has somewhere to spring from and a
 * hillside to run down.
 */
const LIFT_AMOUNT = 0.16

export function sampleHeight (
  x:          number,
  z:          number,
  seed:       number,
  amplitude:  number,
  liftRadius: number = LIFT_RADIUS,
  liftAmount: number = LIFT_AMOUNT,
): number {
  let frequency   = 0.055
  let weight      = 1
  let total       = 0
  let weightTotal = 0

  for (let octave = 0; octave < 4; octave += 1) {
    total += valueNoise(x * frequency, z * frequency, seed + octave * 97) * weight
    weightTotal += weight
    frequency *= 2.04
    weight *= 0.48
  }

  const radialLift = Math.max(0, 1 - hypot(x, z) / liftRadius) * liftAmount
  return (total / weightTotal * 2 - 1 + radialLift) * amplitude
}

/**
 * How far the coast stands out from the circle it would otherwise be.
 *
 * A radial falloff draws a perfect disc, and nothing in the sea is a disc. The
 * fix is not to add detail to the *height* — that only roughens a coastline
 * that is still round — but to move the falloff itself in and out with the
 * bearing, so the island grows headlands where the value is high and bays where
 * it is low. Everything downstream then inherits the shape for free: the beach
 * shelving, the foam, the placement searches and the mist's land mask are all
 * written against the falloff rather than against a circle.
 *
 * Three octaves. The first sets how many headlands there are, the second stops
 * them being identical, and the third is the coves a boat is pulled up in: at
 * thirteen metres it is as fine as the beach shelving will leave standing.
 *
 * @param x - World position.
 * @param z - World position.
 * @param seed - Scape seed. Offset internally, so the coast is not a contour of
 * the terrain that stands inside it.
 * @returns Signed, roughly -1..1, in fractions of the falloff band.
 */
export function coastWarp (x: number, z: number, seed: number): number {
  const broad = valueNoise(x * 0.0125, z * 0.0125, seed ^ 0x51ed)
  const fine  = valueNoise(x * 0.0313, z * 0.0313, seed ^ 0x2b7f)
  const cove  = valueNoise(x * 0.077, z * 0.077, seed ^ 0x6c35)

  return (broad * 2 - 1) * 0.58 + (fine * 2 - 1) * 0.28 + (cove * 2 - 1) * 0.14
}
