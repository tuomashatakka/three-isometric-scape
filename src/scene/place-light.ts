import { Color, DataTexture, LinearFilter, Matrix4, RGBAFormat, UnsignedByteType, Vector4 } from 'three'
import type { IUniform, Mesh } from 'three'
import { CARD_GREY } from './exposure.ts'
import { SNOW_SHARE } from './ground-bounce.ts'
import { hypot } from './hypot.ts'
import { boxMean, isInstanced } from './height-raster.ts'
import type { SkyGrid } from './height-raster.ts'

/**
 * What colour a place is, baked once.
 *
 * The light coming up off the ground was one colour for the whole archipelago
 * (`ground-bounce.ts`: the meadow's), and what stands beside a surface was the
 * grey card. A white chapel took the same olive whether it stood in barley, on
 * rock or over the sea. This is that light's other half, off two coarse maps of
 * the colours the meshes already carry:
 *
 * - **the floor** — the ground's own albedo, seen from above, over a few
 *   metres. A face reads it out in front of itself and scales the hemisphere's
 *   floor by it over the mean the rig was lit with ({@link PLACE_GLSL},
 *   `scapeFloor` in `sky-light.ts`). Where there is no land it is the sea's,
 *   which is dark. Lying snow goes over it live, on the land's share (alpha).
 * - **the neighbours** — the mean albedo of the upright faces that stand here,
 *   sinking to the grey card where little does. It is what fills a hollow, so
 *   a red gable reddens the wall and the turf it stands close to.
 *
 * Both lie in one texture, one half over the other: one sampler, two fetches.
 */
export interface PlaceBake {
  data: Uint8Array
  size: number
}

/** Metres a cell. A floor's colour is a few metres' mean, so a metre's map would only be blurred back to this. */
export const PLACE_CELL = 3

/** Metres out from an upright face its sky and its floor are read: clear of its own building's share of the widest near blur. */
export const PLACE_AHEAD = 4

/** Open water from above: what little comes back up out of it. */
const SEA = [ 0.02, 0.045, 0.055 ] as const

/** Upright area on a square metre of ground at which a place is wholly its own walls' colour. */
const STANDING = 0.5

/** Weighted colour a cell: r, g and b by area, then the area. */
type Channels = readonly [Float32Array, Float32Array, Float32Array, Float32Array]

/** Which way a triangle has to face to count: at the sky, or at the horizon. */
type Facing = 'flat' | 'upright'

function channels (cells: number): Channels {
  return [ new Float32Array(cells), new Float32Array(cells), new Float32Array(cells), new Float32Array(cells) ]
}

const edge = new Float64Array(6)

/** Add one triangle's colour to `out` (r, g, b by area, then the area), its area the part that faces `facing` under `m`. */
function addTriangle (at: ArrayLike<number>, paint: ArrayLike<number>, stride: number, a: number, b: number, c: number, m: ArrayLike<number>, facing: Facing, out: Float64Array): void {
  for (let axis = 0; axis < 3; axis += 1) {
    edge[axis]     = m[axis] * (at[b * 3] - at[a * 3]) + m[4 + axis] * (at[b * 3 + 1] - at[a * 3 + 1]) + m[8 + axis] * (at[b * 3 + 2] - at[a * 3 + 2])
    edge[axis + 3] = m[axis] * (at[c * 3] - at[a * 3]) + m[4 + axis] * (at[c * 3 + 1] - at[a * 3 + 1]) + m[8 + axis] * (at[c * 3 + 2] - at[a * 3 + 2])
  }

  const area = facing === 'flat'
    ? Math.max(0, edge[2] * edge[3] - edge[0] * edge[5]) / 2
    : hypot(edge[1] * edge[5] - edge[2] * edge[4], edge[0] * edge[4] - edge[1] * edge[3]) / 2

  for (let channel = 0; channel < 3; channel += 1)
    out[channel] += (paint[a * stride + channel] + paint[b * stride + channel] + paint[c * stride + channel]) / 3 * area
  out[3] += area
}

function deposit (grid: SkyGrid, x: number, z: number, tint: Float64Array, scale: number, into: Channels): void {
  const column = Math.floor((x - grid.minX) / grid.span * grid.size)
  const row    = Math.floor((z - grid.minZ) / grid.span * grid.size)

  if (column < 0 || row < 0 || column >= grid.size || row >= grid.size)
    return

  for (let channel = 0; channel < 4; channel += 1)
    into[channel][row * grid.size + column] += tint[channel] * scale
}

const placed   = new Matrix4()
const IDENTITY = new Matrix4().elements

/**
 * Write one mesh's colours. A merged one goes in triangle by triangle where it
 * stands and only over `level`; an instanced one is measured once and dealt out
 * whole, at its instance's size. A mesh with no colours of its own has none to give.
 */
export function tintMesh (grid: SkyGrid, mesh: Mesh, level: number, facing: Facing, into: Channels): void {
  const paint = mesh.geometry.getAttribute('color')

  if (!paint)
    return

  const at        = mesh.geometry.getAttribute('position').array
  const index     = mesh.geometry.getIndex()?.array
  const count     = index ? index.length : at.length / 3
  const instanced = isInstanced(mesh)
  const m         = instanced ? IDENTITY : mesh.matrixWorld.elements
  const sum       = new Float64Array(4)

  for (let corner = 0; corner + 2 < count; corner += 3) {
    const a = index ? index[corner] : corner

    if (!instanced) {
      const [ x, y, z ] = [ at[a * 3], at[a * 3 + 1], at[a * 3 + 2] ]

      if (m[1] * x + m[5] * y + m[9] * z + m[13] <= level)
        continue
    }

    addTriangle(at, paint.array, paint.itemSize, a, index ? index[corner + 1] : corner + 1, index ? index[corner + 2] : corner + 2, m, facing, sum)

    if (!instanced) {
      deposit(grid, m[0] * at[a * 3] + m[4] * at[a * 3 + 1] + m[8] * at[a * 3 + 2] + m[12], m[2] * at[a * 3] + m[6] * at[a * 3 + 1] + m[10] * at[a * 3 + 2] + m[14], sum, 1, into)
      sum.fill(0)
    }
  }

  for (let instance = 0; instanced && instance < mesh.count; instance += 1) {
    mesh.getMatrixAt(instance, placed)
    placed.premultiply(mesh.matrixWorld)
    deposit(grid, placed.elements[12], placed.elements[14], sum, Math.abs(placed.determinant()) ** (2 / 3), into)
  }
}

const encode = (albedo: number): number => Math.round(Math.sqrt(Math.min(1, Math.max(0, albedo))) * 255)

/** The bake: the land's meshes over the water at `level`, and what stands on them. */
export function bakePlace (grid: SkyGrid, land: readonly Mesh[], standing: readonly Mesh[], level: number): PlaceBake {
  const cells   = grid.size * grid.size
  const area    = (grid.span / grid.size) ** 2
  const floor   = channels(cells)
  const walls   = channels(cells)
  const scratch = new Float32Array(cells)
  const mean    = new Float32Array(cells)
  const data    = new Uint8Array(cells * 8)

  for (const mesh of land)
    tintMesh(grid, mesh, level, 'flat', floor)
  for (const mesh of standing)
    tintMesh(grid, mesh, level, 'upright', walls)

  for (const channel of [ ...floor, ...walls ]) {
    boxMean(channel, grid.size, 1, scratch, mean)
    channel.set(mean)
  }

  for (let cell = 0; cell < cells; cell += 1) {
    const dry   = Math.min(1, floor[3][cell] / area)
    const stood = Math.min(1, walls[3][cell] / (area * STANDING))

    for (let channel = 0; channel < 3; channel += 1) {
      const soil = floor[channel][cell] / Math.max(floor[3][cell], 1e-6)
      const wall = walls[channel][cell] / Math.max(walls[3][cell], 1e-6)

      data[cell * 4 + channel]           = encode(SEA[channel] + (soil - SEA[channel]) * dry)
      data[(cells + cell) * 4 + channel] = encode(CARD_GREY + (wall - CARD_GREY) * stood)
    }
    data[cell * 4 + 3]           = Math.round(dry * 255)
    data[(cells + cell) * 4 + 3] = 255
  }

  return { data, size: grid.size }
}

/** The ground the rig was lit with, and the snow on it: what `scapeFloor` is a share of. */
export interface FloorState {

  /** The mean floor's linear albedo, snow and all. */
  mean: Color

  /** The snow's linear albedo, and its cover 0..1. */
  snow: Vector4
}

export interface PlaceLight {
  uniforms: Record<string, IUniform>

  /** Take the rig's floor from here, every frame. */
  follow(floor: FloorState): void
  bake(grid: SkyGrid, land: readonly Mesh[], standing: readonly Mesh[], level: number): void
  dispose(): void
}

function textureOf ({ data, size }: PlaceBake): DataTexture {
  const texture = new DataTexture(data, size, size * 2, RGBAFormat, UnsignedByteType)

  texture.magFilter   = LinearFilter
  texture.minFilter   = LinearFilter
  texture.needsUpdate = true

  return texture
}

/** The grey card, both halves: a place nobody has baked throws back the mean. */
function blank (): DataTexture {
  const card = encode(CARD_GREY)

  return textureOf({ data: new Uint8Array([ card, card, card, 0, card, card, card, 255 ]), size: 1 })
}

export function createPlaceLight (): PlaceLight {
  const uniforms = {
    uPlaceMap:  { value: blank() },
    uFloorMean: { value: new Color(CARD_GREY, CARD_GREY, CARD_GREY) },
    uFloorSnow: { value: new Vector4(1, 1, 1, 0) },
  }

  return {
    uniforms,

    follow (floor) {
      uniforms.uFloorMean.value = floor.mean
      uniforms.uFloorSnow.value = floor.snow
    },

    bake (grid, land, standing, level) {
      uniforms.uPlaceMap.value.dispose()
      uniforms.uPlaceMap.value = textureOf(bakePlace({ ...grid, size: Math.round(grid.span / PLACE_CELL) }, land, standing, level))
    },

    dispose () {
      uniforms.uPlaceMap.value.dispose()
      uniforms.uPlaceMap.value = blank()
    },
  }
}

/** The two reads. `uSkyRect` is the sky map's: both maps cover the same square. */
export const PLACE_GLSL = /* glsl */`
  uniform sampler2D uPlaceMap;
  uniform vec3 uFloorMean;
  uniform vec4 uFloorSnow;

  // The halves are kept half a texel apart, or the sea would bleed into the walls.
  vec4 scapePlace (vec3 world, float which) {
    vec2 at    = clamp((world.xz - uSkyRect.xy) * uSkyRect.zw, 0.001, 0.999);
    vec4 place = texture2D(uPlaceMap, vec2(at.x, (at.y + which) * 0.5));
    return vec4(place.rgb * place.rgb, place.a);
  }

  // The floor here over the mean floor the rig's hemisphere was lit with.
  vec3 scapeFloorHere (vec3 world) {
    vec4 bare = scapePlace(world, 0.0);
    return mix(bare.rgb, uFloorSnow.rgb, uFloorSnow.a * ${SNOW_SHARE.toFixed(2)} * bare.a) / max(uFloorMean, vec3(0.01));
  }

  // Out in front of an upright face: a wall sees the yard before it, not the
  // building it belongs to. A slope barely moves, and level ground not at all.
  vec3 scapeAhead (vec3 world, vec3 face) {
    float lean = dot(face.xz, face.xz);
    return world + vec3(face.x, 0.0, face.z) * lean * ${PLACE_AHEAD.toFixed(1)};
  }
`

// perf: two fetches a fragment of a two-megabyte map; no pass, no program, no
// draw. The bake is one walk over the triangles, no allocation.
