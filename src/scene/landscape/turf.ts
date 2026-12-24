import { DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere } from 'three'
import type { BufferAttribute, BufferGeometry, Camera, InterleavedBufferAttribute, Material } from 'three'
import { createSeededRng } from 'threejs-scene'
import type { SeededRng } from 'threejs-scene'
import type { Occluders } from '../contact.ts'
import { footprintDistance } from '../props/caster-light.ts'
import { hypot } from '../hypot.ts'
import { bladeTuft } from '../props/blades.ts'
import { CASTER_STRIDE, isBlock } from '../props/casters.ts'
import { leafiness } from '../props/sward.ts'
import { bareness } from '../props/tread.ts'
import { viewHeight } from './scatter-lod.ts'


/**
 * The turf: grass that stands, under the camera and nowhere else.
 *
 * The ground program draws a sward (`props/sward.ts`), and from a yard's
 * distance it was still a sheet of felt with a few tussocks scattered over six
 * islands on it. A field is blades. There are too many to scatter over an
 * archipelago, and a frame only ever shows a few hundred square metres of one,
 * so the budget follows the camera: one instanced draw, sown from the terrain's
 * own triangles wherever the frame is.
 *
 * - **sown off the mesh.** A tuft takes its height, slope and colour from the
 *   triangle it stands on, so it cannot float over a chord or be a different
 *   green from its own ground. Where the ground is not green nothing grows.
 * - **rank at the foot of things.** Grass is short where it is grazed and
 *   trodden, and long where neither reaches: along a fence, a wall, a boulder.
 *   The contact shade's casters know where all of those are.
 * - **the same tuft every time.** A cell's tufts are a sequence fixed by the
 *   seed and the cell; the frame's budget decides only how long a prefix of it
 *   is drawn, so panning away and back finds the same blades.
 */

/** Edge of a cell, metres. */
export const TURF_CELL = 4

/** The most tufts a square metre is offered; past it a closer frame buys nothing. */
export const TURF_DENSITY = 22

/** Metres of view over which the turf thins to nothing: a blade is under half a pixel. */
export const TURF_FRAME = [ 34, 64 ] as const

/** Metres over still water under which nothing stands. */
export const TURF_SHORE = 0.55

/** Metres from a footprint over which the grass is rank. */
export const RANK_REACH = 0.8

/** A tuft's height, metres: grazed, in a tussocky patch, and rank. */
export const GRAZED = 0.2
export const PATCHY = 0.2
export const RANK   = 0.42

/** A tuft's radius, metres. */
const SPREAD = 0.2

/** A living blade, as a tint on the ground's own lightness, and its share of the ground's colour. */
const LIVE       = [ 0.72, 1.1, 0.2 ] as const
const LIVE_SHARE = 0.75

/** Bleached grass, as a tint on the ground's own lightness. */
const STRAW = [ 1.45, 1.2, 0.42 ] as const

/** Metres of guard round the frame: how far the camera moves before the cells are dealt again. */
const GUARD = 2

/** Floats of a matrix and a colour. */
const MATRIX = 16
const COLOR  = 3

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** A field of height and straw over the ground, −1..1, a few metres across. Smooth and cheap; no two waves share a period. */
function patches (x: number, z: number): number {
  return (Math.sin(x * 0.71 + Math.sin(z * 0.43) * 1.7) + Math.sin(z * 0.93 - x * 0.31 + Math.sin(x * 0.27) * 2.1)) / 2
}

/** How rank the grass is at `distance` metres from the nearest footprint: 1 at its foot, 0 out of reach. */
export function rankness (distance: number): number {
  const t = clamp01(1 - distance / RANK_REACH)

  return t * t * (3 - 2 * t)
}

/** A tuft's height in metres, for how green the ground is, how rank, its patch (−1..1) and its own roll (0..1). */
export function tuftHeight (leaf: number, rank: number, patch: number, roll: number): number {
  const open = (GRAZED + PATCHY * clamp01(patch) * leaf) * (0.45 + 0.55 * leaf)

  return Math.max(open, RANK * rank) * (0.7 + 0.6 * roll)
}

/** The first slot of an ascending list whose value passes `aim`. */
function below (sums: readonly number[], aim: number): number {
  let [ low, high ] = [ 0, sums.length - 1 ]

  while (low < high) {
    const middle = low + high >> 1

    if (sums[middle] < aim)
      low = middle + 1
    else
      high = middle
  }

  return low
}

/** The ground of one cell: its triangles, and the running sum of their areas. */
interface Cell {
  triangles: number[]
  sums:      number[]
  sphere:    Sphere

  /** What stands near enough to matter, as offsets into the casters. */
  casters: number[]

  rng: SeededRng

  /** Accepted tufts after each candidate, so a prefix of candidates is a prefix of tufts. */
  kept:    number[]
  matrix:  number[]
  color:   number[]
  offered: number
}

export interface Turf {
  mesh: InstancedMesh

  /** Deal the frame's cells again if the camera has moved past the guard. */
  update(camera: Camera): void
  dispose(): void
}

export interface TurfOptions {
  seed:     number
  terrain:  BufferGeometry
  casters:  Occluders
  material: Material
  water:    number
  tufts:    number

  /** The prevailing wind, unit: the way the field is laid. */
  wind: { x: number, z: number }
}

/** Sort the terrain's dry, level enough triangles into cells. */
function cellsOf ({ terrain, water, seed }: TurfOptions): Map<string, Cell> {
  const cells    = new Map<string, Cell>()
  const position = terrain.getAttribute('position')
  const index    = terrain.getIndex()
  const count    = index ? index.count : position.count
  const root     = createSeededRng(seed).fork('turf')

  for (let k = 0; k + 2 < count; k += 3) {
    const [ a, b, c ] = [ k, k + 1, k + 2 ].map(i => index ? index.getX(i) : i)
    const y           = (position.getY(a) + position.getY(b) + position.getY(c)) / 3

    if (y < water + TURF_SHORE)
      continue

    const ux   = position.getX(b) - position.getX(a)
    const uz   = position.getZ(b) - position.getZ(a)
    const vx   = position.getX(c) - position.getX(a)
    const vz   = position.getZ(c) - position.getZ(a)
    const area = Math.abs(uz * vx - ux * vz) / 2

    if (area < 1e-4 || area > TURF_CELL * TURF_CELL)
      continue

    const x    = (position.getX(a) + position.getX(b) + position.getX(c)) / 3
    const z    = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3
    const cx   = Math.floor(x / TURF_CELL)
    const cz   = Math.floor(z / TURF_CELL)
    const key  = `${cx}:${cz}`
    const cell = cells.get(key) ?? {
      triangles: [],
      sums:      [],
      casters:   [],
      kept:      [],
      matrix:    [],
      color:     [],
      offered:   0,
      sphere:    new Sphere(),
      rng:       root.fork(key),
    }

    if (!cell.triangles.length) {
      cell.sphere.center.set((cx + 0.5) * TURF_CELL, y, (cz + 0.5) * TURF_CELL)
      cells.set(key, cell)
    }

    cell.sphere.radius = Math.max(cell.sphere.radius, Math.abs(y - cell.sphere.center.y) + TURF_CELL * 0.75)
    cell.triangles.push(a, b, c)
    cell.sums.push((cell.sums.at(-1) ?? 0) + area)
  }

  return cells
}

/** File every caster under the cells its footprint and the rank strip round it touch. */
function fileCasters (cells: ReadonlyMap<string, Cell>, casters: Occluders): void {
  const at = (v: number): number => Math.floor(v / TURF_CELL)

  for (let c = 0; c < casters.length; c += CASTER_STRIDE) {
    const block      = isBlock(casters, c)
    const reach      = RANK_REACH + (block ? hypot(casters[c + 4], casters[c + 5]) : casters[c + 3])
    const [ ax, az ] = [ casters[c], casters[c + 2] ]
    const [ bx, bz ] = block ? [ ax, az ] : [ casters[c + 4], casters[c + 6] ]

    for (let cx = at(Math.min(ax, bx) - reach); cx <= at(Math.max(ax, bx) + reach); cx += 1)
      for (let cz = at(Math.min(az, bz) - reach); cz <= at(Math.max(az, bz) + reach); cz += 1)
        cells.get(`${cx}:${cz}`)?.casters.push(c)
  }
}

/** The turf for one terrain. Built once everything that stands is standing. */
export function createTurf (options: TurfOptions): Turf {
  const { terrain, casters, tufts, wind, water } = options

  const cells    = cellsOf(options)
  const position = terrain.getAttribute('position')
  const paint    = terrain.getAttribute('color')
  const mesh     = new InstancedMesh(bladeTuft(createSeededRng(options.seed).fork('blade-tuft')), options.material, tufts)
  const colors   = new InstancedBufferAttribute(new Float32Array(tufts * COLOR), COLOR)
  const frustum  = new Frustum()
  const view     = new Matrix4()
  const reach    = new Sphere()
  let dealt      = ''

  fileCasters(cells, casters)

  mesh.name             = 'turf'
  mesh.instanceColor    = colors
  mesh.count            = 0
  mesh.receiveShadow    = true
  mesh.frustumCulled    = false
  mesh.matrixAutoUpdate = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  colors.setUsage(DynamicDrawUsage)

  /** The nearest footprint, metres; negative inside something solid. */
  function nearestTo (cell: Cell, x: number, z: number): number {
    let least = Infinity

    for (const at of cell.casters)
      least = Math.min(least, footprintDistance(x, z, casters, at))

    return least
  }

  /** Offer the cell one more tuft: a place on its ground by area, kept if the ground there grows grass. */
  function offer (cell: Cell): void {
    const { rng, sums, triangles } = cell

    // Every roll is drawn whether or not the tuft is kept, so one refusal does
    // not move the tufts after it.
    const aim             = rng.next() * (sums.at(-1) ?? 0)
    const [ r1, r2 ]      = [ rng.next(), rng.next() ]
    const [ keep, roll ]  = [ rng.next(), rng.next() ]
    const [ yaw, bleach ] = [ rng.next() * Math.PI * 2, rng.next() ]
    const slot            = below(sums, aim) * 3
    const root            = Math.sqrt(r1)
    const share           = [ 1 - root, root * (1 - r2), root * r2 ]
    const read            = (from: BufferAttribute | InterleavedBufferAttribute, component: number): number =>
      share.reduce((sum, weight, corner) => sum + weight * from.getComponent(triangles[slot + corner], component), 0)

    cell.offered += 1

    const [ x, y, z ] = [ read(position, 0), read(position, 1), read(position, 2) ]
    const [ r, g, b ] = [ read(paint, 0), read(paint, 1), read(paint, 2) ]
    const near        = nearestTo(cell, x, z)
    const leaf        = leafiness(r, g, b)
    const rank        = rankness(near) * clamp01((y - water - 0.8) / 0.6)
    const bare        = bareness(r, g, b)

    if (near < 0.03 || y < water + TURF_SHORE || keep > Math.max(Math.sqrt(leaf), rank * bare)) {
      cell.kept.push(cell.color.length / COLOR)
      return
    }

    const patch = patches(x, z)
    const tall  = tuftHeight(leaf, rank, patch, roll)
    const wide  = SPREAD * (0.75 + 0.5 * r2)
    const lie   = tall * (0.15 + 0.35 * roll)

    // Columns: the tuft's width turned by its yaw, and its height laid over downwind.
    cell.matrix.push(
      Math.cos(yaw) * wide, 0, -Math.sin(yaw) * wide, 0,
      wind.x * lie, tall, wind.z * lie, 0,
      Math.sin(yaw) * wide, 0, Math.cos(yaw) * wide, 0,
      x, y - 0.015, z, 1,
    )

    // The ground's own colour leant toward a living green, rank grass greenest,
    // and straw on the tufts that have gone over.
    const lum   = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const live  = LIVE_SHARE + (1 - LIVE_SHARE) * rank
    const straw = bleach * bleach * (0.2 + 0.4 * clamp01(patch)) * (1 - rank)

    for (const [ component, ground ] of [ r, g, b ].entries()) {
      const green = ground + (lum * LIVE[component] - ground) * live

      cell.color.push(green + (lum * STRAW[component] - green) * straw)
    }
    cell.kept.push(cell.color.length / COLOR)
  }

  /** Deal the budget over the cells in view, evenly by the ground they hold. */
  function deal (budget: number): void {
    const seen = [ ...cells.values() ].filter(cell =>
      frustum.intersectsSphere(reach.set(cell.sphere.center, cell.sphere.radius + GUARD)))
    const area    = seen.reduce((sum, cell) => sum + (cell.sums.at(-1) ?? 0), 0)
    const density = Math.min(TURF_DENSITY, budget / Math.max(area, 1))
    let at        = 0

    for (const cell of seen) {
      const offers = Math.floor((cell.sums.at(-1) ?? 0) * density)

      while (cell.offered < offers)
        offer(cell)

      const kept = Math.min(tufts - at, offers > 0 ? cell.kept[offers - 1] : 0)

      for (let k = 0; k < kept * MATRIX; k += 1)
        mesh.instanceMatrix.array[at * MATRIX + k] = cell.matrix[k]
      for (let k = 0; k < kept * COLOR; k += 1)
        colors.array[at * COLOR + k] = cell.color[k]
      at += kept
    }

    mesh.count                      = at
    mesh.instanceMatrix.needsUpdate = true
    colors.needsUpdate              = true
  }

  return {
    mesh,

    update (camera) {
      const height = viewHeight(camera)
      const budget = Math.floor(tufts * (1 - clamp01((height - TURF_FRAME[0]) / (TURF_FRAME[1] - TURF_FRAME[0]))))

      mesh.visible = budget > 0
      if (!mesh.visible)
        return

      camera.updateMatrixWorld()

      const e   = camera.matrixWorld.elements
      const key = [
        Math.round(Math.log2(height) * 6),
        ...[ e[8], e[9], e[10] ].map(v => Math.round(v * 24)),
        ...[ e[12], e[13], e[14] ].map(v => Math.round(v / GUARD * 1.5)),
      ].join(':')

      if (key === dealt)
        return

      dealt = key
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      deal(budget)
    },

    dispose () {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.dispose()
      cells.clear()
    },
  }
}

// perf: one draw and one geometry of 20 triangles, on the foliage program the
// woods already compile. The count is the tier's (`quality.turfTufts`) at every
// zoom; a cell is sown once, and a move of the camera copies prefixes.
