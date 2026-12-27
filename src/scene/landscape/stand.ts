import type { SeasonState } from '../season.ts'
import { DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere } from 'three'
import type { BufferAttribute, BufferGeometry, Camera, InterleavedBufferAttribute, Material } from 'three'
import { createSeededRng } from 'threejs-scene'
import type { SeededRng } from 'threejs-scene'
import { viewHeight } from './scatter-lod.ts'


/**
 * A stand: plants too many to scatter over an archipelago, sown under the
 * camera and nowhere else.
 *
 * A frame shows a few hundred square metres of a field, so the budget follows
 * the camera: one instanced draw, dealt again when the frame leaves its guard.
 * What grows is the {@link Sower}'s business (the grass is `turf.ts`, the
 * barley `corn.ts`); this is only where and how many.
 *
 * - **sown off the mesh.** A plant takes its height and its ground's colour
 *   from the triangle it stands on, so it cannot float over a chord.
 * - **the same plant every time.** A cell's plants are a sequence fixed by the
 *   seed and the cell; the frame's budget decides only how long a prefix of it
 *   is drawn, so panning away and back finds the same field.
 */

/** Edge of a cell, metres. */
export const STAND_CELL = 4

/** Metres of guard round the frame: how far the camera moves before the cells are dealt again. */
const GUARD = 2

/** Floats of a matrix and a colour. */
const MATRIX = 16
const COLOR  = 3

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** A place offered to a sower: a point of the ground, its paint, and five rolls of its own (0..1). */
export interface Place {
  x:    number
  y:    number
  z:    number
  r:    number
  g:    number
  b:    number
  keep: number
  roll: number
  yaw:  number
  tint: number
  size: number
}

/** A plant: its size and lean in metres, and its colour in linear rgb. */
export interface Plant {
  tall:  number
  wide:  number
  leanX: number
  leanZ: number
  color: readonly [number, number, number]
}

/** Steps the year moves a stand's height in: each one is a deal. */
const STATURES = 24

/** What of the year a stand answers to (`season.ts`). */
export type Week = Pick<SeasonState, 'phase' | 'snow'>

/** What grows in a stand. */
export interface Sower {
  name:     string
  geometry: BufferGeometry

  /** The most plants a square metre is offered; past it a closer frame buys nothing. */
  density: number

  /** Metres of view over which the stand thins to nothing. */
  frame: readonly [number, number]

  /** Whether the triangle about this point is ground the plant can grow on. */
  grows(x: number, y: number, z: number): boolean

  /**
   * How tall it stands this week, as a share of its summer height; 0 is cut or
   * buried. The plants a frame holds thin with it.
   */
  stature(year: Week): number

  /** The plant at a place, or null where none takes. `cell` is the key of the cell it lies in. */
  sow(place: Place, cell: string): Plant | null
}

export interface StandOptions {
  seed:     number
  terrain:  BufferGeometry
  material: Material
  budget:   number
  sower:    Sower
}

export interface Stand {
  mesh: InstancedMesh

  /** Deal the frame's cells again if the camera has moved past the guard, or the year has moved the plants. */
  update(camera: Camera, year: Week): void
  dispose(): void
}

/** The ground of one cell: its triangles, and the running sum of their areas. */
interface Cell {
  key:       string
  triangles: number[]
  sums:      number[]
  sphere:    Sphere
  rng:       SeededRng

  /** Accepted plants after each candidate, so a prefix of candidates is a prefix of plants. */
  kept:   number[]
  matrix: number[]
  color:  number[]
}

/** The cell a point lies in. */
export function standCell (x: number, z: number): string {
  return `${Math.floor(x / STAND_CELL)}:${Math.floor(z / STAND_CELL)}`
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

/** Sort the terrain's triangles the sower can use into cells. */
function cellsOf ({ terrain, seed, sower }: StandOptions): Cell[] {
  const cells    = new Map<string, Cell>()
  const position = terrain.getAttribute('position')
  const index    = terrain.getIndex()
  const count    = index ? index.count : position.count
  const root     = createSeededRng(seed).fork(sower.name)

  for (let k = 0; k + 2 < count; k += 3) {
    const [ a, b, c ] = [ k, k + 1, k + 2 ].map(i => index ? index.getX(i) : i)
    const x           = (position.getX(a) + position.getX(b) + position.getX(c)) / 3
    const y           = (position.getY(a) + position.getY(b) + position.getY(c)) / 3
    const z           = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3

    if (!sower.grows(x, y, z))
      continue

    const ux   = position.getX(b) - position.getX(a)
    const uz   = position.getZ(b) - position.getZ(a)
    const vx   = position.getX(c) - position.getX(a)
    const vz   = position.getZ(c) - position.getZ(a)
    const area = Math.abs(uz * vx - ux * vz) / 2

    if (area < 1e-4 || area > STAND_CELL * STAND_CELL)
      continue

    const key  = standCell(x, z)
    const cell = cells.get(key) ?? {
      key,
      triangles: [],
      sums:      [],
      kept:      [],
      matrix:    [],
      color:     [],
      sphere:    new Sphere(),
      rng:       root.fork(key),
    }

    if (!cell.triangles.length) {
      const middle = (v: number): number => (Math.floor(v / STAND_CELL) + 0.5) * STAND_CELL

      cell.sphere.center.set(middle(x), y, middle(z))
      cells.set(key, cell)
    }

    cell.sphere.radius = Math.max(cell.sphere.radius, Math.abs(y - cell.sphere.center.y) + STAND_CELL * 0.75)
    cell.triangles.push(a, b, c)
    cell.sums.push((cell.sums.at(-1) ?? 0) + area)
  }

  return [ ...cells.values() ]
}

/** One stand on one terrain. Built once everything that stands is standing. */
export function createStand (options: StandOptions): Stand {
  const { terrain, budget: most, sower } = options

  const cells    = cellsOf(options)
  const position = terrain.getAttribute('position')
  const paint    = terrain.getAttribute('color')
  const mesh     = new InstancedMesh(sower.geometry, options.material, most)
  const colors   = new InstancedBufferAttribute(new Float32Array(most * COLOR), COLOR)
  const frustum  = new Frustum()
  const view     = new Matrix4()
  const reach    = new Sphere()
  let dealt      = ''

  mesh.name             = sower.name
  mesh.instanceColor    = colors
  mesh.count            = 0
  mesh.receiveShadow    = true
  mesh.frustumCulled    = false
  mesh.matrixAutoUpdate = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  colors.setUsage(DynamicDrawUsage)

  /** Offer the cell one more plant, at a place on its ground dealt by area. */
  function offer (cell: Cell): void {
    const { rng, sums, triangles } = cell

    // Every roll is drawn whether or not the plant takes, so one refusal does
    // not move the plants after it.
    const aim            = rng.next() * (sums.at(-1) ?? 0)
    const [ r1, r2 ]     = [ rng.next(), rng.next() ]
    const [ keep, roll ] = [ rng.next(), rng.next() ]
    const [ yaw, tint ]  = [ rng.next() * Math.PI * 2, rng.next() ]
    const slot           = below(sums, aim) * 3
    const root           = Math.sqrt(r1)
    const share          = [ 1 - root, root * (1 - r2), root * r2 ]
    const read           = (from: BufferAttribute | InterleavedBufferAttribute, component: number): number =>
      share.reduce((sum, weight, corner) => sum + weight * from.getComponent(triangles[slot + corner], component), 0)

    const [ x, y, z ] = [ read(position, 0), read(position, 1), read(position, 2) ]
    const [ r, g, b ] = [ read(paint, 0), read(paint, 1), read(paint, 2) ]
    const plant       = sower.sow({ x, y, z, r, g, b, keep, roll, yaw, tint, size: r2 }, cell.key)

    // Columns: the plant's width turned by its yaw, and its height carried over by its lean.
    if (plant) {
      const { tall, wide, leanX, leanZ } = plant

      cell.matrix.push(
        Math.cos(yaw) * wide, 0, -Math.sin(yaw) * wide, 0,
        leanX, tall, leanZ, 0,
        Math.sin(yaw) * wide, 0, Math.cos(yaw) * wide, 0,
        x, y - 0.015, z, 1,
      )
      cell.color.push(...plant.color)
    }
    cell.kept.push(cell.color.length / COLOR)
  }

  /** Deal the budget over the cells in view, evenly by the ground they hold. */
  function deal (budget: number, stature: number): void {
    const seen = cells.filter(cell =>
      frustum.intersectsSphere(reach.set(cell.sphere.center, cell.sphere.radius + GUARD)))
    const area    = seen.reduce((sum, cell) => sum + (cell.sums.at(-1) ?? 0), 0)
    const density = Math.min(sower.density, budget / Math.max(area, 1))
    let at        = 0

    for (const cell of seen) {
      const offers = Math.floor((cell.sums.at(-1) ?? 0) * density)

      while (cell.kept.length < offers)
        offer(cell)

      const kept = Math.min(most - at, offers > 0 ? cell.kept[offers - 1] : 0)

      for (let k = 0; k < kept * MATRIX; k += 1)
        mesh.instanceMatrix.array[at * MATRIX + k] = cell.matrix[k] * (k % MATRIX >= 4 && k % MATRIX < 7 ? stature : 1)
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

    update (camera, year) {
      const stature      = Math.round(clamp01(sower.stature(year)) * STATURES) / STATURES
      const height       = viewHeight(camera)
      const [ from, to ] = sower.frame
      const budget       = Math.floor(most * (1 - clamp01((height - from) / (to - from))) * Math.sqrt(stature))

      mesh.visible = budget > 0
      if (!mesh.visible)
        return

      camera.updateMatrixWorld()

      const e   = camera.matrixWorld.elements
      const key = [
        stature,
        Math.round(Math.log2(height) * 6),
        ...[ e[8], e[9], e[10] ].map(v => Math.round(v * 24)),
        ...[ e[12], e[13], e[14] ].map(v => Math.round(v / GUARD * 1.5)),
      ].join(':')

      if (key === dealt)
        return

      dealt = key
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      deal(budget, stature)
      mesh.visible = mesh.count > 0
    },

    dispose () {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.dispose()
      cells.length = 0
    },
  }
}

// perf: one draw a stand, on the foliage program the woods already compile. A
// cell is sown once, and a move of the camera copies prefixes.
