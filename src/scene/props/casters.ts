import { Box3, Matrix4, Vector3 } from 'three'
import type { BufferGeometry } from 'three'

/**
 * Casters: what a prop is to the contact shade (`contact.ts`) — capsules, and
 * blocks for the buildings ({@link BLOCK_SPAN}).
 *
 * The phone has no shadow map, and the sky bake's 1.5 m texel cannot see a
 * fence. Everything merged into the steading's one draw (the fences, the dykes,
 * the snow fences, the well and the cart) used to be one bounding sphere far
 * too big to count, so it stood on the turf with no seat and no shadow. A
 * capsule — a segment and a radius — is the one shape that is a stone (a
 * segment of no length), a post-to-post span of a fence and a course of a dyke,
 * and it costs a fragment two texels and a closest-point test.
 *
 * A caster is eight floats: the segment's ends `a` and `b`, the radius, and the
 * *density* — how much of its silhouette is solid. A dyke is 1; a split-rail
 * fence is mostly air between its rails, and takes a third of the shade and a
 * third of the shadow, which is what its rails and posts are of the box.
 */

/** Floats a caster takes: ax, ay, az, r, bx, by, bz, density. */
export const CASTER_STRIDE = 8

/** Longest segment a run is cut into, metres: shorter follows the bends of a run; longer takes fewer slots. */
export const CASTER_SPAN = 3

/** The cosine past which a run's turn ends a capsule (about 14°). */
export const CASTER_BEND = 0.97

/** The cosine between a capsule's heading (`from` → `to`) and its next step (`to` → `next`), on the ground. */
function bend (from: Station, to: Station, next: Station): number {
  const ax = to.x - from.x
  const az = to.z - from.z
  const bx = next.x - to.x
  const bz = next.z - to.z

  return (ax * bx + az * bz) / Math.max(1e-9, Math.sqrt((ax * ax + az * az) * (bx * bx + bz * bz)))
}

/** A ground point a run passes through. */
export interface Station {
  x: number
  y: number
  z: number
}

/** One caster as eight numbers (see {@link CASTER_STRIDE}). */
export function caster (a: readonly number[], b: readonly number[], radius: number, density = 1): number[] {
  return [ a[0], a[1], a[2], radius, b[0], b[1], b[2], density ]
}

/**
 * The casters of a run that stands `height` tall along `stations` (ground
 * points, in order): one capsule a {@link CASTER_SPAN} of chord, its axis at
 * half height and its radius half the height — the shadow a wall throws is
 * set by how tall it is, not by how thick. Stations under `minHeight` (the run
 * skipped them) break the run.
 */
export function castersAlong (
  stations:  readonly Station[],
  height:    number,
  density:   number,
  closed = false,
  minHeight = -Infinity,
): number[] {
  const out: number[] = []
  const half          = height / 2
  const points        = closed && stations.length > 2 ? [ ...stations, stations[0] ] : stations
  let start: Station | null = null
  let last: Station | null  = null

  const close = (): void => {
    if (start && last && last !== start)
      out.push(...caster([ start.x, start.y + half, start.z ], [ last.x, last.y + half, last.z ], half, density))
  }

  for (const point of points) {
    if (point.y < minHeight) {
      close()
      start = last = null
      continue
    }

    if (!start) {
      start = last = point
      continue
    }

    // A capsule is straight: it ends where the run turns, or at a span.
    const chord = Math.sqrt((point.x - start.x) ** 2 + (point.z - start.z) ** 2)
    const ahead = !last || last === start ? 1 : bend(start, last, point)

    if (chord > CASTER_SPAN || ahead < CASTER_BEND) {
      close()
      start = last
    }

    last = point
  }

  close()

  return out
}

const box    = new Box3()
const size   = new Vector3()
const centre = new Vector3()
const end    = new Vector3()

/**
 * How much of a geometry's side, seen along unit `axis`, is solid: the area its
 * triangles project onto the plane across `axis` (half the absolute sum — a
 * closed solid shows each face twice), over the box's own face there.
 */
export function fillAcross (geometry: BufferGeometry, axis: 0 | 1 | 2, face: number): number {
  const position = geometry.getAttribute('position')
  const index    = geometry.getIndex()
  const count    = index ? index.count : position.count
  const at       = (k: number): number => index ? index.getX(k) : k
  const u        = (axis + 1) % 3
  const v        = (axis + 2) % 3
  let projected  = 0

  for (let k = 0; k + 2 < count; k += 3) {
    const p  = at(k)
    const q  = at(k + 1)
    const s  = at(k + 2)
    const pu = position.getComponent(p, u)
    const pv = position.getComponent(p, v)

    projected += Math.abs((position.getComponent(q, u) - pu) * (position.getComponent(s, v) - pv) -
      (position.getComponent(s, u) - pu) * (position.getComponent(q, v) - pv))
  }

  return face > 0 ? Math.min(1, projected / 4 / face) : 0
}

/**
 * A block: a building to the contact shade. A capsule as wide as a farmhouse
 * is a ball four metres across, which shades nothing within two metres of its
 * own wall — exactly where a house's seat is — so a prop wider than
 * {@link BLOCK_SPAN} both ways is an oriented box instead, in the same eight
 * floats: its centre, its half height, its half width and depth, its yaw, and
 * its density stored *negative*, which is the flag (`isBlock`).
 */
export const BLOCK_SPAN = 2.2

/** The share of a block's bounding height it stands as: the walls and half the roof, the volume a gable stands for. */
export const BLOCK_HEIGHT = 0.7

/** A block caster (see {@link BLOCK_SPAN}): centre, half extents (x along its own width, y, z) and yaw about y. */
export function blockCaster (centre: readonly number[], half: readonly number[], yaw: number, density = 1): number[] {
  return [ centre[0], centre[1], centre[2], half[1], half[0], half[2], yaw, -density ]
}

/** Whether the caster at `at` is a block rather than a capsule. */
export function isBlock (casters: ArrayLike<number>, at = 0): boolean {
  return casters[at + 7] < 0
}

/**
 * A crown: a tree's leaf, as the segment from the foot of its boughs to its
 * tip, its widest radius, and how much of that volume is leaf. The flag is a
 * density past one: 1 + leaf for a spire (a spruce, widest at the foot), 2 +
 * leaf for a round head. Its light is `crownPath` in `caster-light.ts`.
 */
export const ROUND_CROWN = 2

export interface CrownSpec {
  at?:    readonly [x: number, z: number]
  foot:   number
  top:    number
  radius: number
  round?: boolean

  /** 0..1, exclusive: how much of the light a beam through the middle loses. */
  leaf: number
}

export function crownCaster ({ at: [ x, z ] = [ 0, 0 ], foot, top, radius, round = false, leaf }: CrownSpec): number[] {
  return caster([ x, foot, z ], [ x, top, z ], radius, (round ? ROUND_CROWN : 1) + Math.min(0.95, Math.max(0.05, leaf)))
}

/** Whether the caster at `at` is a crown. */
export function isCrown (casters: ArrayLike<number>, at = 0): boolean {
  return casters[at + 7] > 1.001
}

/** The yaw a matrix turns its geometry about y by. */
function yawOf (matrix: Matrix4): number {
  const e = matrix.elements

  return Math.atan2(-e[2], e[0])
}

/**
 * One caster moved by `matrix`: a capsule's or a crown's two ends and its
 * radius by the matrix's scale, or a block's centre and yaw (a building is
 * turned about y and moved, never scaled).
 */
export function moveCaster (casters: ArrayLike<number>, at: number, matrix: Matrix4): number[] {
  const a = end.set(casters[at], casters[at + 1], casters[at + 2]).applyMatrix4(matrix)
    .toArray()

  if (isBlock(casters, at))
    return blockCaster(a, [ casters[at + 4], casters[at + 3], casters[at + 5] ], casters[at + 6] + yawOf(matrix), -casters[at + 7])

  const b = end.set(casters[at + 4], casters[at + 5], casters[at + 6]).applyMatrix4(matrix)
    .toArray()

  const scale = Math.cbrt(Math.abs(matrix.determinant()))

  return caster(a, b, casters[at + 3] * scale, casters[at + 7])
}

/**
 * A placed prop's caster, from its own (unrotated) geometry. A building-sized
 * prop is a block ({@link BLOCK_SPAN}); anything else is a capsule along its
 * longest extent, as thick as the larger of the other two, its density the
 * prop's fill seen across its thinnest side — a gate or a net rack is a frame,
 * a cart is a box. Moved into the world by `matrix`.
 */
export function propCaster (geometry: BufferGeometry, matrix: Matrix4): number[] {
  if (!geometry.boundingBox)
    geometry.computeBoundingBox()

  box.copy(geometry.boundingBox as Box3).getSize(size)
  box.getCenter(centre)

  const extents = [ size.x, size.y, size.z ]
  const thin    = extents.indexOf(Math.min(...extents)) as 0 | 1 | 2
  const face    = extents.reduce((product, extent, axis) => axis === thin ? product : product * extent, 1)
  const density = fillAcross(geometry, thin, face)

  if (Math.min(size.x, size.z) > BLOCK_SPAN && size.y > BLOCK_SPAN) {
    const half = size.y * BLOCK_HEIGHT / 2

    centre.y = box.min.y + half

    return moveCaster(blockCaster(centre.toArray(), [ size.x / 2, half, size.z / 2 ], 0, Math.max(density, 0.9)), 0, matrix)
  }

  const long   = extents.indexOf(Math.max(...extents)) as 0 | 1 | 2
  const radius = Math.max(...extents.filter((_, axis) => axis !== long)) / 2
  const reach  = Math.max(0, extents[long] / 2 - radius)
  const a      = centre.clone().setComponent(long, centre.getComponent(long) - reach)
  const b      = centre.clone().setComponent(long, centre.getComponent(long) + reach)

  return moveCaster(caster(a.toArray(), b.toArray(), radius, density), 0, matrix)
}

/** Every caster a set of geometries carry in `userData.casters`. */
export function castersOf (geometries: readonly BufferGeometry[]): Float32Array {
  return new Float32Array(geometries.flatMap(geometry => (geometry.userData.casters as number[] | undefined) ?? []))
}

/** Hang `casters` on a run's merged geometry, for the steading merge to carry. */
export function withCasters (geometry: BufferGeometry, casters: number[]): BufferGeometry {
  geometry.userData.casters = casters

  return geometry
}

/** Turn a prop's own geometry to `angle` and stand it at a point, carrying its caster ({@link propCaster}). */
export function standCasting (geometry: BufferGeometry, x: number, y: number, z: number, angle: number): BufferGeometry {
  const matrix = new Matrix4().makeRotationY(angle)
    .setPosition(x, y, z)

  return withCasters(geometry, propCaster(geometry, matrix)).applyMatrix4(matrix)
}
