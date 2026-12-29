import type { BufferGeometry, InstancedMesh, Material, Matrix4, Mesh, Object3D } from 'three'
import { crownTop } from './props/caster-light.ts'
import { CASTER_STRIDE, isCrown } from './props/casters.ts'
import type { Occluders } from './contact.ts'

/**
 * The world drawn from above on the cpu: solids into grids of heights, and the
 * box mean both of the scape's baked maps (`sky-bake.ts`, `place-light.ts`)
 * blur with. No texture and no shader is here.
 */

/** The square of the world the map covers: its corner and its edge, in metres, and its texels a side. */
export interface SkyGrid {
  minX: number
  minZ: number
  span: number
  size: number
}

/** The square the map covers: the whole world, which is where every island is. */
export function skyGrid (worldSize: number, size: number): SkyGrid {
  return { minX: -worldSize / 2, minZ: -worldSize / 2, span: worldSize, size }
}

/** What the rasteriser should treat as solid: the scape's own two materials, and nothing see-through. */
export type SolidTest = (material: Material) => boolean

/**
 * What a rasterised solid is written into.
 *
 * `top` is raised to every surface a texel wide or wider. `cover` is where the
 * smaller ones go — nearly every triangle in a tree, a tuft or a fence — and
 * it is what keeps them honest: a 5 cm grass blade splatted as the highest
 * point over a square metre stands up as a metre-wide column, and a meadow of
 * them shades itself like a forest. So a small triangle adds only the ground
 * it actually covers from above (`area`, texels², up-facing faces only, so a
 * closed solid counts its footprint once) and that area times its height
 * (`volume`). {@link settle} folds the two in.
 */
export interface Heights {
  top:    Float32Array
  cover?: { area: Float32Array; volume: Float32Array }
}

/**
 * Write every triangle of a geometry under `matrix` into `into`. A larger
 * triangle is scanned over its box and interpolated, so a roof plane or a
 * terrain facet is a surface rather than three dots.
 */
export function rasterise (grid: SkyGrid, geometry: BufferGeometry, matrix: Matrix4, into: Heights): void {
  const position = geometry.getAttribute('position')
  const index    = geometry.getIndex()
  const count    = index ? index.count : position.count
  const m        = matrix.elements
  const scale    = grid.size / grid.span
  const xs       = [ 0, 0, 0 ]
  const ys       = [ 0, 0, 0 ]
  const zs       = [ 0, 0, 0 ]

  // The arrays themselves where they are plain, which is every mesh the scape
  // builds: `getX` per corner was most of the bake.
  const flat    = 'isInterleavedBufferAttribute' in position ? null : position.array
  const corners = index?.array

  for (let tri = 0; tri + 2 < count; tri += 3) {
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = corners ? corners[tri + corner] : tri + corner
      const x      = flat ? flat[vertex * 3] : position.getX(vertex)
      const y      = flat ? flat[vertex * 3 + 1] : position.getY(vertex)
      const z      = flat ? flat[vertex * 3 + 2] : position.getZ(vertex)

      xs[corner] = (m[0] * x + m[4] * y + m[8] * z + m[12] - grid.minX) * scale - 0.5
      ys[corner] = m[1] * x + m[5] * y + m[9] * z + m[13]
      zs[corner] = (m[2] * x + m[6] * y + m[10] * z + m[14] - grid.minZ) * scale - 0.5
    }

    scanTriangle(grid.size, xs, ys, zs, into)
  }
}

function raise (size: number, column: number, row: number, height: number, target: Float32Array): void {
  if (column < 0 || row < 0 || column >= size || row >= size)
    return

  const at = row * size + column

  if (height > target[at])
    target[at] = height
}

/** A triangle under a texel: its footprint and its mean height where its middle falls, or its highest corner without a `cover`. */
function splat (size: number, xs: number[], ys: number[], zs: number[], area: number, into: Heights): void {
  const column = Math.round((xs[0] + xs[1] + xs[2]) / 3)
  const row    = Math.round((zs[0] + zs[1] + zs[2]) / 3)

  if (!into.cover) {
    raise(size, column, row, Math.max(ys[0], ys[1], ys[2]), into.top)

    return
  }

  // Facing up is a negative signed area in these axes (x across, z down the rows).
  if (area >= 0 || column < 0 || row < 0 || column >= size || row >= size)
    return

  const at = row * size + column

  into.cover.area[at]   -= area / 2
  into.cover.volume[at] -= area / 2 * (ys[0] + ys[1] + ys[2]) / 3
}

function scanTriangle (size: number, xs: number[], ys: number[], zs: number[], into: Heights): void {
  const left   = Math.max(0, Math.ceil(Math.min(xs[0], xs[1], xs[2])))
  const right  = Math.min(size - 1, Math.floor(Math.max(xs[0], xs[1], xs[2])))
  const bottom = Math.max(0, Math.ceil(Math.min(zs[0], zs[1], zs[2])))
  const top    = Math.min(size - 1, Math.floor(Math.max(zs[0], zs[1], zs[2])))
  const area   = (xs[1] - xs[0]) * (zs[2] - zs[0]) - (xs[2] - xs[0]) * (zs[1] - zs[0])

  // Under half a texel of footprint — a blade, a bough, a rail, a wall seen
  // edge on — is a small thing, whatever box it happens to straddle. Not on
  // the ground pass, which has no cover to put it in and must leave no holes.
  const small = Math.abs(area) < (into.cover ? 1 : 1e-6)

  if (right < left || top < bottom || small) {
    splat(size, xs, ys, zs, area, into)

    return
  }

  for (let row = bottom; row <= top; row += 1)
    for (let column = left; column <= right; column += 1) {
      const w0 = ((xs[1] - column) * (zs[2] - row) - (xs[2] - column) * (zs[1] - row)) / area
      const w1 = ((xs[2] - column) * (zs[0] - row) - (xs[0] - column) * (zs[2] - row)) / area
      const w2 = 1 - w0 - w1

      if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4)
        raise(size, column, row, w0 * ys[0] + w1 * ys[1] + w2 * ys[2], into.top)
    }
}

/**
 * Fold the small things into the top: a texel a fifth covered by a 2 m crown
 * stands 0.4 m over its ground, one fully covered stands at the crown's mean.
 */
export function settle (ground: Float32Array, into: Required<Heights>): void {
  const { top, cover } = into

  for (let cell = 0; cell < top.length; cell += 1) {
    const area = cover.area[cell]

    if (area > 0) {
      const rise = Math.min(1, area) * (cover.volume[cell] / area - ground[cell])

      top[cell] = Math.max(top[cell], ground[cell] + Math.max(0, rise))
    }
  }
}

/**
 * Stand every crown in `all` at its full height in `top`.
 *
 * {@link settle} gives a tree the height of the leaf that *covers* a texel, and
 * a spruce covers a fifth of one: right for the light under it, but the sun met
 * a wood half a metre tall, and past the contact window's frame no tree on the
 * phone threw a shadow. A beam crosses a crown sideways, where it is not thin.
 * A crown narrower than a texel still stands on the one its trunk is in.
 */
export function standCrowns (grid: SkyGrid, all: Occluders, top: Float32Array): void {
  const texel = grid.span / grid.size

  for (let at = 0; at < all.length; at += CASTER_STRIDE) {
    if (!isCrown(all, at))
      continue

    const column = (all[at] - grid.minX) / texel - 0.5
    const row    = (all[at + 2] - grid.minZ) / texel - 0.5
    const reach  = all[at + 3] / texel

    raise(grid.size, Math.round(column), Math.round(row), (all[at + 1] + all[at + 5]) / 2, top)

    for (let z = Math.ceil(row - reach); z <= row + reach; z += 1)
      for (let x = Math.ceil(column - reach); x <= column + reach; x += 1)
        raise(grid.size, x, z, crownTop(grid.minX + (x + 0.5) * texel, grid.minZ + (z + 0.5) * texel, all, at), top)
  }
}

export function isInstanced (mesh: Mesh): mesh is InstancedMesh {
  return (mesh as InstancedMesh).isInstancedMesh === true
}

/**
 * Every solid mesh under these roots, once.
 *
 * A scattered family is drawn as one world-wide mesh *and* as the tiles that
 * share its geometry (`scatter-lod.ts`), so the same stone would be rasterised
 * twice. Max is idempotent, so that would only cost time — but it is half the
 * bake, so a family is kept as whichever of its meshes holds the most instances.
 */
export function collectSolids (roots: readonly Object3D[], solid: SolidTest): Mesh[] {
  const singles: Mesh[]                      = []
  const families: Map<string, InstancedMesh> = new Map()
  const ids                                  = new Map<object, number>()
  const id                                   = (thing: object): number => {
    if (!ids.has(thing))
      ids.set(thing, ids.size)

    return ids.get(thing) ?? 0
  }

  for (const root of roots)
    root.traverse(object => {
      const mesh = object as Mesh

      if (!mesh.isMesh || Array.isArray(mesh.material) || !solid(mesh.material))
        return

      if (!isInstanced(mesh)) {
        singles.push(mesh)

        return
      }

      const key  = `${mesh.name}:${id(mesh.geometry)}`
      const held = families.get(key)

      if (!held || held.count < mesh.count)
        families.set(key, mesh)
    })

  return [ ...singles, ...families.values() ]
}

/** Write everything in these meshes into `into`, instances and all. World matrices must be current. */
export function rasteriseAll (grid: SkyGrid, meshes: readonly Mesh[], into: Heights, scratch: Matrix4): void {
  for (const mesh of meshes) {
    if (!isInstanced(mesh)) {
      rasterise(grid, mesh.geometry, mesh.matrixWorld, into)
      continue
    }

    for (let instance = 0; instance < mesh.count; instance += 1) {
      mesh.getMatrixAt(instance, scratch)
      scratch.premultiply(mesh.matrixWorld)
      rasterise(grid, mesh.geometry, scratch, into)
    }
  }
}

/**
 * A clamped box mean of `source` over `reach` texels each way, horizontal then
 * vertical. O(n) whatever the reach, and both passes walk memory in rows — the
 * vertical one keeps a running sum per column rather than striding down each.
 */
export function boxMean (source: Float32Array, size: number, reach: number, scratch: Float32Array, out: Float32Array): void {
  boxRows(source, size, reach, scratch)
  boxColumns(scratch, size, reach, out)
}

function boxRows (source: Float32Array, size: number, reach: number, out: Float32Array): void {
  const width = reach * 2 + 1
  const last  = size - 1

  for (let row = 0; row < size; row += 1) {
    const base = row * size
    let sum    = 0

    for (let cell = -reach; cell <= reach; cell += 1)
      sum += source[base + Math.min(last, Math.max(0, cell))]

    for (let cell = 0; cell < size; cell += 1) {
      const add    = cell + reach + 1
      const remove = cell - reach

      out[base + cell] = sum / width
      sum += source[base + (add > last ? last : add)] - source[base + (remove < 0 ? 0 : remove)]
    }
  }
}

function boxColumns (source: Float32Array, size: number, reach: number, out: Float32Array): void {
  const width = reach * 2 + 1
  const last  = size - 1
  const sums  = new Float32Array(size)

  for (let row = -reach; row <= reach; row += 1) {
    const base = Math.min(last, Math.max(0, row)) * size

    for (let cell = 0; cell < size; cell += 1)
      sums[cell] += source[base + cell]
  }

  for (let row = 0; row < size; row += 1) {
    const add    = Math.min(last, row + reach + 1) * size
    const remove = Math.max(0, row - reach) * size
    const base   = row * size

    for (let cell = 0; cell < size; cell += 1) {
      out[base + cell] = sums[cell] / width
      sums[cell] += source[add + cell] - source[remove + cell]
    }
  }
}
