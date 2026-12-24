import { Box3, DataTexture, DynamicDrawUsage, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector3, Vector4 } from 'three'
import type { Camera, IUniform, InstancedMesh, Mesh } from 'three'
import { hypot } from './hypot.ts'
import { CONTACT_CELLS, CONTACT_SLOTS, CONTACT_WINDOW, CROWN_RUN, SLOT_TEXELS, contactGlsl, nearest } from './props/caster-light.ts'
import { CASTER_STRIDE, caster, isBlock, isCrown, moveCaster } from './props/casters.ts'

/**
 * Contact shade: every stone, bale, barrel and post meets the ground.
 *
 * The sky bake carries the shade a wall or a stand throws on the yard, but at
 * the phone's 1.48 m texel a metre-wide boulder is half a texel, so the first
 * reach (1.2 m) had nothing to say at its foot and every small prop stood on
 * the turf with no seat. A finer bake is a bigger texture and a slower first
 * load on the tier that can least afford either.
 *
 * Small solids are instead treated as what an overcast sky sees them as:
 * balls — and the long ones (a fence's span, a dyke's course, a cart) as
 * capsules, a ball swept along a segment (`props/casters.ts`). The occlusion a sphere of radius r at distance l casts on a surface
 * whose normal makes angle θ with it is `cos θ · r² / l²` (the solid angle it
 * covers, cosine-weighted) — exact for a sphere, and close enough for a stone,
 * a bale or a cairn course. The ground beside a stone darkens to its foot and
 * fades within about its own width; a stone's flank toward its neighbour
 * darkens; a surface turned away takes nothing, which is what keeps a stone
 * from shading itself.
 *
 * The candidates are gathered once at the bake (every instance of every solid
 * family, sized off its bounding box). When the frame moves they are binned
 * into a {@link CONTACT_CELLS}² grid over the ground the frame can see — a
 * float texture of a few hundred kilobytes, written only when the window
 * moves — so a fragment reads the few casters that reach its own cell and no
 * others, however many stones the frame holds. A frame wider than
 * {@link CONTACT_FRAME} has no window, and the read returns on its first test.
 */

/** Smallest and largest radius a candidate may have, metres: under it is a tuft, over it the bake's own reaches see it. */
export const CONTACT_RADIUS = [ 0.14, 2.6 ] as const

/** The view height, metres, past which no contact is drawn. */
export const CONTACT_FRAME = 90

/** Packed casters, {@link CASTER_STRIDE} floats each (see `props/casters.ts`). */
export type Occluders = Float32Array

const box      = new Box3()
const instance = new Matrix4()
const world    = new Matrix4()
const centre   = new Vector3()
const size     = new Vector3()
const column   = new Vector3()

function isInstanced (mesh: Mesh): mesh is InstancedMesh {
  return (mesh as InstancedMesh).isInstancedMesh === true
}

/** The ball a box stands for under `matrix` — a caster of no length: its centre, and half its largest extent. */
function sphereOf (matrix: Matrix4, out: number[]): void {
  box.getCenter(centre).applyMatrix4(matrix)
  box.getSize(size)

  const e  = matrix.elements
  const sx = size.x * column.set(e[0], e[1], e[2]).length()
  const sy = size.y * column.set(e[4], e[5], e[6]).length()
  const sz = size.z * column.set(e[8], e[9], e[10]).length()

  // The sphere stands for the solid's bulk: half its footprint, but never
  // much taller than it is — a flat slab is not a ball.
  const r = Math.min(Math.max(sx, sz) * 0.5, sy * 0.75 + Math.min(sx, sz) * 0.2)

  out.push(...caster(centre.toArray(), centre.toArray(), r))
}

/**
 * Every small solid among these meshes as a caster — the sky bake's own
 * `collectSolids`, so a scattered family counts once however many tiles share
 * it. A mesh that carries its own casters (the steading: every fence span,
 * dyke course and placed prop merged into it) gives those; any other is its
 * bounding ball, which a large merged mesh is too big to be. Moving families
 * (a dynamic instance buffer: the flock) are left out — their casters would
 * stay where they were baked.
 */
export function gatherOccluders (meshes: readonly Mesh[]): Occluders {
  const out: number[]   = []
  const balls: number[] = []

  for (const mesh of meshes) {
    // A mesh's own casters are the steading's; a geometry's are one plant's, and every instance's.
    const own = (mesh.userData.casters ?? mesh.geometry.userData.casters) as ArrayLike<number> | undefined

    if (isInstanced(mesh) && mesh.instanceMatrix.usage === DynamicDrawUsage)
      continue

    if (!mesh.geometry.boundingBox)
      mesh.geometry.computeBoundingBox()

    box.copy(mesh.geometry.boundingBox as Box3)

    for (let index = 0; index < (isInstanced(mesh) ? mesh.count : 1); index += 1) {
      world.copy(mesh.matrixWorld)

      if (isInstanced(mesh)) {
        mesh.getMatrixAt(index, instance)
        world.multiply(instance)
      }

      if (own)
        for (let at = 0; at + CASTER_STRIDE <= own.length; at += CASTER_STRIDE)
          out.push(...moveCaster(own, at, world))
      else
        sphereOf(world, balls)
    }
  }

  // Only a guessed ball is held to a size: what declares its casters means them.
  for (let at = 0; at < balls.length; at += CASTER_STRIDE)
    if (balls[at + 3] >= CONTACT_RADIUS[0] && balls[at + 3] <= CONTACT_RADIUS[1])
      out.push(...balls.slice(at, at + CASTER_STRIDE))

  return new Float32Array(out)
}

/** How far past its radius a caster reaches, in radii: its shade has faded to a few percent, and its shadow mostly ended. */
export const CONTACT_REACH = 3.2

/** Where the bins lie: the window's corner (x, z) and its cell size, metres. */
export interface ContactWindow {
  x:    number
  z:    number
  cell: number
}

/** The window round a focus for a frame `viewSize` metres tall, its corner snapped to whole cells so a pan does not shimmer. */
export function contactWindow (x: number, z: number, viewSize: number): ContactWindow {
  const cell = viewSize * CONTACT_WINDOW / CONTACT_CELLS
  const half = CONTACT_CELLS / 2

  return { x: (Math.round(x / cell) - half) * cell, z: (Math.round(z / cell) - half) * cell, cell }
}

/** A caster's reach on the ground: everything within `radius` of the segment from (ax, az) to (bx, bz). */
interface Reach {
  ax:     number
  az:     number
  bx:     number
  bz:     number
  radius: number
}

/** Metres a crown's shadow runs on the level for each metre it stands, as (x, z); nothing with the sun down. */
export type Sweep = readonly [x: number, z: number]

/**
 * The sweep toward unit `toSun`, on a grid coarse enough that a day's clock
 * rebins a few times an hour of it and not every frame.
 */
export function sweepOf (toSun: readonly number[]): Sweep {
  const level = hypot(toSun[0], toSun[2])

  if (toSun[1] <= 0 || level < 1e-4)
    return [ 0, 0 ]

  const run  = Math.min(CROWN_RUN, level / toSun[1])
  const snap = (value: number): number => Math.round(value * 8) / 8

  return [ snap(-toSun[0] / level * run), snap(-toSun[2] / level * run) ]
}

/**
 * Where a caster can be felt. A crown stands high and its shadow lies to one
 * side, so it is binned along the shadow alone: binned as a disc of that
 * length, every tree of a stand would claim every cell of it and the slots
 * would run out on the ones that shade nothing there.
 */
function reachOf (all: Occluders, at: number, sweep: Sweep): Reach {
  const [ ax, az ] = [ all[at], all[at + 2] ]

  if (isBlock(all, at))
    return { ax, az, bx: ax, bz: az, radius: hypot(all[at + 4], all[at + 5]) + all[at + 3] * CONTACT_REACH }

  if (!isCrown(all, at))
    return { ax, az, bx: all[at + 4], bz: all[at + 6], radius: all[at + 3] * CONTACT_REACH }

  // A metre and a half more than it stands: the ground may fall away under the shadow.
  const tall = all[at + 5] - all[at + 1] + 1.5

  return { ax, az, bx: ax + sweep[0] * tall, bz: az + sweep[1] * tall, radius: all[at + 3] * 1.3 + 0.4 }
}

/**
 * Bin every caster into each cell it reaches, up to {@link CONTACT_SLOTS} a
 * cell, largest first, into `into` ({@link CASTER_STRIDE} floats a slot;
 * `CONTACT_CELLS` rows of `CONTACT_CELLS * CONTACT_SLOTS * SLOT_TEXELS`
 * texels). An empty slot has radius 0, which ends the read. Returns how many
 * casters were binned.
 */
export function binOccluders (all: Occluders, window: ContactWindow, sweep: Sweep, into: Float32Array): number {
  into.fill(0)

  const span                                               = CONTACT_CELLS * window.cell
  const held: { at: number; rank: number; reach: Reach }[] = []

  for (let at = 0; at < all.length; at += CASTER_STRIDE) {
    const reach                      = reachOf(all, at, sweep)
    const { ax, az, bx, bz, radius } = reach

    // Blocks, then the largest, then the order they were gathered in: deterministic.
    if (Math.max(ax, bx) + radius > window.x && Math.min(ax, bx) - radius < window.x + span &&
      Math.max(az, bz) + radius > window.z && Math.min(az, bz) - radius < window.z + span)
      held.push({ at, reach, rank: isBlock(all, at) ? 1e3 + radius : all[at + 3] })
  }

  held.sort((a, b) => b.rank - a.rank || a.at - b.at)

  const filled = new Uint8Array(CONTACT_CELLS * CONTACT_CELLS)
  const cellOf = (value: number, origin: number): number =>
    Math.min(CONTACT_CELLS - 1, Math.max(0, Math.floor((value - origin) / window.cell)))

  for (const { at, reach: { ax, az, bx, bz, radius }} of held) {
    const line  = [ ax, 0, az, 0, bx, 0, bz, 0 ]
    const right = cellOf(Math.max(ax, bx) + radius, window.x)
    const top   = cellOf(Math.max(az, bz) + radius, window.z)

    for (let row = cellOf(Math.min(az, bz) - radius, window.z); row <= top; row += 1)
      for (let col = cellOf(Math.min(ax, bx) - radius, window.x); col <= right; col += 1) {
        const cell = row * CONTACT_CELLS + col

        if (filled[cell] >= CONTACT_SLOTS)
          continue

        const x = window.x + (col + 0.5) * window.cell
        const z = window.z + (row + 0.5) * window.cell
        const n = nearest([ x, 0, z ], line)

        // Within reach of the cell's middle, and half its diagonal.
        if (hypot(n[0] - x, n[2] - z) > radius + window.cell * 0.71)
          continue

        into.set(all.subarray(at, at + CASTER_STRIDE), (cell * CONTACT_SLOTS + filled[cell]) * CASTER_STRIDE)
        filled[cell] += 1
      }
  }

  return held.length
}

export interface Contact {
  uniforms: Record<string, IUniform>
  glsl:     string

  /** Take the candidates from these meshes. Replaces any earlier set, and returns it. */
  gather(meshes: readonly Mesh[]): Occluders

  /** Follow the camera's focus and frame, and the sun; rebins only when the window or the shadows moved. Whether the casters are in the frame. */
  aim(camera: Camera | undefined, sun: Vector3, on: boolean): boolean
  dispose(): void
}

/** The contact shade; `sun` adds the casters' shadows (tiers with no shadow map). */
export function createContact (sun: boolean): Contact {
  const data     = new Float32Array(CONTACT_CELLS * CONTACT_SLOTS * CONTACT_CELLS * CASTER_STRIDE)
  const map      = new DataTexture(data, CONTACT_CELLS * CONTACT_SLOTS * SLOT_TEXELS, CONTACT_CELLS, RGBAFormat, FloatType)
  const rect     = new Vector4(0, 0, 0, 0)
  const uniforms = { uContactMap: { value: map }, uContactRect: { value: rect }}
  const toSun    = new Vector3()
  let occluders: Occluders = new Float32Array(0)
  let binned               = ''

  map.minFilter   = NearestFilter
  map.magFilter   = NearestFilter
  map.needsUpdate = true

  return {
    uniforms,
    glsl: contactGlsl(sun),

    gather (meshes) {
      occluders = gatherOccluders(meshes)
      binned    = ''

      return occluders
    },

    aim (camera, at, on) {
      const target   = camera?.userData.target as readonly number[] | undefined
      const viewSize = camera?.userData.viewSize as number | undefined

      if (!on || !target || viewSize === undefined || viewSize >= CONTACT_FRAME || occluders.length === 0) {
        rect.z = 0
        return false
      }

      const window = contactWindow(target[0], target[2], viewSize)
      const sweep  = sweepOf(toSun.set(at.x - target[0], at.y, at.z - target[2]).normalize()
        .toArray())
      const key    = `${window.x}:${window.z}:${window.cell}:${sweep}`

      if (key !== binned) {
        binOccluders(occluders, window, sweep, data)
        map.needsUpdate = true
        binned          = key
      }

      rect.set(window.x, window.z, 1 / window.cell, CONTACT_CELLS)
      return true
    },

    dispose () {
      map.dispose()
    },
  }
}
