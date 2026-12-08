import { BufferAttribute, BufferGeometry } from 'three'
import type { SeededRng } from 'threejs-scene'


/**
 * A broken plate: an outline that fractured, not one that was turned.
 *
 * Every flat thing that lies on the ground or the water — an ice floe, a
 * flagstone, a slab of shelf rock — was a `cyl` with a few sides and a vertex
 * jitter. Under jitter a heptagon stays a heptagon, and from the archipelago
 * frame a field of them is a tray of coins: one outline, rotated.
 *
 * Ice and stone break along a few long fractures, so the outline is drawn
 * that way: {@link SLAB_CORNERS} corners at uneven bearings and uneven reach
 * (the long sides are the fractures), and each side then broken once or twice
 * more by a small notch, inward more often than out, which is where a corner
 * was knocked off. One outline per call, and it is the outline of every course
 * the plate is built of (`slabOutline` then {@link slab}), so a rim and the deck
 * above it are the same piece of ice.
 */

/** The fewest and most corners a plate breaks to. */
export const SLAB_CORNERS = [ 5, 8 ] as const

/** How far a corner's reach wanders from the unit radius, either way. */
export const SLAB_REACH = 0.24

/** The knocks between corners: how many per side, and how deep (inward, mostly). */
export const SLAB_KNOCKS = 1
export const SLAB_NOTCH  = 0.07

/** A closed outline of unit-ish radius, as x, z pairs, counter-clockwise. */
export type Outline = readonly (readonly [number, number])[]

/** A fractured outline filling a 2 × 2 box: the plate's shape in plan. */
export function slabOutline (rng: SeededRng): Outline {
  const corners                    = SLAB_CORNERS[0] + Math.floor(rng.next() * (SLAB_CORNERS[1] - SLAB_CORNERS[0] + 1))
  const gaps                       = Array.from({ length: corners }, () => 0.5 + rng.next())
  const total                      = gaps.reduce((sum, gap) => sum + gap, 0)
  const spin                       = rng.next() * Math.PI * 2
  const points: [number, number][] = []

  let angle = spin

  for (let at = 0; at < corners; at += 1) {
    const reach = 1 + (rng.next() * 2 - 1) * SLAB_REACH

    points.push([ Math.cos(angle) * reach, Math.sin(angle) * reach ])
    angle += gaps[at] / total * Math.PI * 2
  }

  const out: [number, number][] = []

  for (let at = 0; at < corners; at += 1) {
    const [ ax, az ] = points[at]
    const [ bx, bz ] = points[(at + 1) % corners]

    out.push([ ax, az ])

    for (let knock = 1; knock <= SLAB_KNOCKS; knock += 1) {
      const t     = (knock + (rng.next() - 0.5) * 0.6) / (SLAB_KNOCKS + 1)
      const x     = ax + (bx - ax) * t
      const z     = az + (bz - az) * t
      const notch = 1 - SLAB_NOTCH * (rng.next() * 1.4 - 0.4)

      out.push([ x * notch, z * notch ])
    }
  }

  // Fitted to a 2 × 2 box, so a scale of (length, width) is the plate's real
  // extent whichever way it broke.
  const xs = out.map(([ x ]) => x)
  const zs = out.map(([ , z ]) => z)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cz = (Math.max(...zs) + Math.min(...zs)) / 2
  const sx = 2 / (Math.max(...xs) - Math.min(...xs))
  const sz = 2 / (Math.max(...zs) - Math.min(...zs))

  return out.map(([ x, z ]) => [ (x - cx) * sx, (z - cz) * sz ] as const)
}

/**
 * The outline as a solid: a wall from `bottom` (scaled `foot`) up to `top`
 * (scaled `brow`), and a flat cap unless `capped` is false (a course another
 * stands on hides its own). Non-indexed with flat normals, the triangle
 * soup `part()` takes and `soften` rounds.
 */
export function slab (outline: Outline, bottom: number, top: number, foot: number, brow: number, capped = true): BufferGeometry {
  const position: number[] = []
  const count              = outline.length

  for (let at = 0; at < count; at += 1) {
    const [ ax, az ] = outline[at]
    const [ bx, bz ] = outline[(at + 1) % count]

    // The side: two triangles, wound to face out of a counter-clockwise plan.
    position.push(
      ax * foot, bottom, az * foot, ax * brow, top, az * brow, bx * foot, bottom, bz * foot,
      bx * foot, bottom, bz * foot, ax * brow, top, az * brow, bx * brow, top, bz * brow,
    )
    // The cap: a fan from the centre.
    if (capped)
      position.push(0, top, 0, bx * brow, top, bz * brow, ax * brow, top, az * brow)
  }

  const geometry = new BufferGeometry()

  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  // A plan projection, so it merges with the kit's primitives, which carry one.
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(position.flatMap((v, i) => i % 3 === 1 ? [] : [ v * 0.5 + 0.5 ])), 2))
  geometry.computeVertexNormals()

  return geometry
}
