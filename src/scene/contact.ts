import { Box3, DataTexture, DynamicDrawUsage, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector3, Vector4 } from 'three'
import type { Camera, IUniform, InstancedMesh, Mesh } from 'three'
import { hypot } from './hypot.ts'
import { CASTER_STRIDE, caster, isBlock, moveCaster } from './props/casters.ts'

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

/** The most of the sky a surface touching a caster gives up. */
export const CONTACT_DEPTH = 0.8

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

/** A mesh's own casters (`userData.casters`, in its geometry's space) moved into the world. */
function castersOfMesh (mesh: Mesh, casters: ArrayLike<number>, out: number[]): void {
  for (let at = 0; at + CASTER_STRIDE <= casters.length; at += CASTER_STRIDE)
    out.push(...moveCaster(casters, at, mesh.matrixWorld))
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
  const out: number[] = []

  for (const mesh of meshes) {
    const own = mesh.userData.casters as ArrayLike<number> | undefined

    if (own) {
      castersOfMesh(mesh, own, out)
      continue
    }

    if (!mesh.geometry.boundingBox)
      mesh.geometry.computeBoundingBox()

    box.copy(mesh.geometry.boundingBox as Box3)

    if (!isInstanced(mesh)) {
      sphereOf(mesh.matrixWorld, out)
      continue
    }

    if (mesh.instanceMatrix.usage === DynamicDrawUsage)
      continue

    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, instance)
      sphereOf(world.multiplyMatrices(mesh.matrixWorld, instance), out)
    }
  }

  const kept: number[] = []

  // A block is a building, placed on purpose: no size bound holds it out.
  for (let at = 0; at < out.length; at += CASTER_STRIDE)
    if (isBlock(out, at) || out[at + 3] >= CONTACT_RADIUS[0] && out[at + 3] <= CONTACT_RADIUS[1] && out[at + 7] > 0)
      kept.push(...out.slice(at, at + CASTER_STRIDE))

  return new Float32Array(kept)
}

/** The point of a caster's segment nearest `p`. */
function nearest (p: readonly number[], c: ArrayLike<number>): number[] {
  const v  = [ c[4] - c[0], c[5] - c[1], c[6] - c[2] ]
  const vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
  const t  = vv > 0 ? Math.min(1, Math.max(0, ((p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1] + (p[2] - c[2]) * v[2]) / vv)) : 0

  return [ c[0] + v[0] * t, c[1] + v[1] * t, c[2] + v[2] * t ]
}

/**
 * What a caster leaves of the sky at `point` with unit `normal`: the ball at
 * the nearest point of its segment, taking `cos θ · r² / l²` (the solid angle
 * it covers, cosine-weighted — exact for a ball, close for a capsule) times its
 * density. A surface turned away takes nothing, which keeps a stone from
 * shading itself.
 */
export function capsuleShade (point: readonly number[], normal: readonly number[], c: ArrayLike<number>): number {
  const n  = nearest(point, c)
  const d  = [ n[0] - point[0], n[1] - point[1], n[2] - point[2] ]
  const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
  const r2 = c[3] * c[3]

  if (l2 <= r2 * 1.02)
    return 1

  const l      = Math.sqrt(l2)
  const facing = Math.max(0, (normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2]) / l)

  return 1 - CONTACT_DEPTH * c[7] * facing * r2 / l2
}

/**
 * What a caster leaves of the sun at `point`, toward unit `toSun`: the ray's
 * closest pass by the segment (the segment's parameter at the ray's nearest
 * approach, clamped to its ends — a sphere's is its centre), the penumbra
 * widening with the distance the light has to travel past it
 * (`CONTACT_PENUMBRA` of a metre per metre), so a shadow is crisp at a foot
 * and soft a stride away, as the sun's half-degree disc and the sky round it
 * make every shadow. A fence's rails let the rest of the light through.
 */
export const CONTACT_PENUMBRA = 0.18

export function capsuleSun (point: readonly number[], toSun: readonly number[], c: ArrayLike<number>): number {
  const v     = [ c[4] - c[0], c[5] - c[1], c[6] - c[2] ]
  const w     = [ point[0] - c[0], point[1] - c[1], point[2] - c[2] ]
  const vv    = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] + 1e-6
  const uv    = toSun[0] * v[0] + toSun[1] * v[1] + toSun[2] * v[2]
  const uw    = toSun[0] * w[0] + toSun[1] * w[1] + toSun[2] * w[2]
  const vw    = v[0] * w[0] + v[1] * w[1] + v[2] * w[2]
  const t     = Math.min(1, Math.max(0, (vw - uv * uw) / Math.max(vv - uv * uv, 1e-6)))
  const along = uv * t - uw

  if (along <= 0)
    return 1

  const m    = [ w[0] + toSun[0] * along - v[0] * t, w[1] + toSun[1] * along - v[1] * t, w[2] + toSun[2] * along - v[2] * t ]
  const miss = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2])
  const soft = c[3] * 0.35 + CONTACT_PENUMBRA * along
  const s    = Math.min(1, Math.max(0, (miss - c[3] + soft * 0.5) / soft))

  return 1 - c[7] * (1 - s * s * (3 - 2 * s))
}


/**
 * Metres on the level from (x, z) to the footprint of the caster at `at`, the
 * glsl's `scapeNearest` for one caster. Negative inside something solid; a
 * fence is mostly air, so its footprint is its line and never negative.
 */
export function footprintDistance (x: number, z: number, all: ArrayLike<number>, at = 0): number {
  if (isBlock(all, at)) {
    const c   = [ 0, 1, 2, 3, 4, 5, 6, 7 ].map(k => all[at + k])
    const o   = blockLocal([ x, c[1], z ], c)
    const out = [ Math.abs(o[0]) - c[4], Math.abs(o[2]) - c[5] ]

    return hypot(Math.max(out[0], 0), Math.max(out[1], 0)) + Math.min(Math.max(...out), 0)
  }

  const n    = nearest([ x, 0, z ], [ all[at], 0, all[at + 2], 0, all[at + 4], 0, all[at + 6], 0 ])
  const line = hypot(n[0] - x, n[2] - z)

  return all[at + 7] < SOLID_FILL ? line : line - all[at + 3]
}

/** The density a caster is solid at, for {@link footprintDistance}: a dyke is 1, a rail fence a third. */
const SOLID_FILL = 0.7

/** The most of the sky a block's foot gives up: half the dome, the floor of a wall. */
export const BLOCK_DEPTH = 0.5

/** A point in a block's own frame: x across its width, y above its centre, z across its depth. */
function blockLocal (p: readonly number[], c: ArrayLike<number>): number[] {
  const x   = p[0] - c[0]
  const z   = p[2] - c[2]
  const cos = Math.cos(c[6])
  const sin = Math.sin(c[6])

  return [ cos * x - sin * z, p[1] - c[1], sin * x + cos * z ]
}

/**
 * What a block leaves of the sky at `point` with unit `normal`: a wall of
 * height h seen from x away hides `(1 − x / √(x² + h²)) / 2` of a level
 * ground's cosine-weighted sky (half of it at the wall's foot), narrowed by
 * the angle the block's width subtends and turned by the surface's facing
 * toward the wall's middle height. A block shades nothing inside its own
 * footprint — its walls and eaves are lit by the sun and the bake.
 */
export function blockShade (point: readonly number[], normal: readonly number[], c: ArrayLike<number>): number {
  const l  = blockLocal(point, c)
  const nx = Math.min(c[4], Math.max(-c[4], l[0])) - l[0]
  const nz = Math.min(c[5], Math.max(-c[5], l[2])) - l[2]
  const x  = Math.sqrt(nx * nx + nz * nz)
  const h  = c[3] - l[1]

  if (x <= 0 || h <= 0)
    return 1

  const cos    = Math.cos(c[6])
  const sin    = Math.sin(c[6])
  const e      = [ cos * nx + sin * nz, h * 0.5, -sin * nx + cos * nz ]
  const facing = Math.max(0, (normal[0] * e[0] + normal[1] * e[1] + normal[2] * e[2]) / Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]))
  const wide   = Math.min(1, Math.atan(Math.max(c[4], c[5]) / x) * 2 / Math.PI * 1.4)

  return 1 - BLOCK_DEPTH * -c[7] * facing * wide * (1 - x / Math.sqrt(x * x + h * h))
}


/**
 * What a block leaves of the sun at `point` toward unit `toSun`. The ray is cut
 * against the box grown by half its penumbra (a slab test in the block's own
 * frame), and the box's signed distance at the middle of that chord says how
 * deep the ray passed: through the walls is shadow, a graze is half, a near
 * miss the soft side of the edge — the same penumbra a capsule's takes, on
 * every side. A point inside its footprint is the block's own wall or eave,
 * and takes nothing from it.
 */
export function blockSun (point: readonly number[], toSun: readonly number[], c: ArrayLike<number>): number {
  const o    = blockLocal(point, c)
  const cos  = Math.cos(c[6])
  const sin  = Math.sin(c[6])
  const d    = [ cos * toSun[0] - sin * toSun[2], toSun[1], sin * toSun[0] + cos * toSun[2] ]
  const half = [ c[4], c[3], c[5] ]

  if (Math.abs(o[0]) <= half[0] && Math.abs(o[2]) <= half[2])
    return 1

  const soft = 0.1 + CONTACT_PENUMBRA * Math.max(0, -(o[0] * d[0] + o[1] * d[1] + o[2] * d[2]))
  let enter = -Infinity
  let exit  = Infinity

  for (let axis = 0; axis < 3; axis += 1) {
    const inv = 1 / (Math.abs(d[axis]) > 1e-6 ? d[axis] : 1e-6)
    const t0  = (-half[axis] - soft * 0.5 - o[axis]) * inv
    const t1  = (half[axis] + soft * 0.5 - o[axis]) * inv

    enter = Math.max(enter, Math.min(t0, t1))
    exit  = Math.min(exit, Math.max(t0, t1))
  }

  if (exit <= Math.max(enter, 0))
    return 1

  const t     = (Math.max(enter, 0) + exit) / 2
  const q     = [ 0, 1, 2 ].map(axis => Math.abs(o[axis] + d[axis] * t) - half[axis])
  const out   = Math.sqrt(q.reduce((sum, v) => sum + Math.max(v, 0) ** 2, 0))
  const depth = out + Math.min(Math.max(...q), 0)
  const s     = Math.min(1, Math.max(0, 0.5 - depth / soft))

  return 1 + c[7] * s * s * (3 - 2 * s)
}

/** Cells a side of the window the casters are binned into. */
export const CONTACT_CELLS = 96

/** How far past its radius a caster reaches, in radii: its shade has faded to a few percent, and its shadow mostly ended. */
export const CONTACT_REACH = 3.2

/** Texels a slot takes: the segment's `a` and radius, then `b` and density. */
export const SLOT_TEXELS = 2

/**
 * The square of ground the bins cover, as a multiple of the view height. A
 * camera 20–35° up sees ground two to three view heights deep, and the focus
 * is where its axis meets the *mean* level: a yard on a mound is ten metres
 * nearer the lens than the focus of a ten-metre frame.
 */
export const CONTACT_WINDOW = 4.5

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

/**
 * Bin every caster into each cell it reaches, up to `slots` a cell, largest
 * first, into `into` ({@link CASTER_STRIDE} floats a slot; `CONTACT_CELLS *
 * slots * SLOT_TEXELS` texels a row, `CONTACT_CELLS` rows). An empty slot has
 * radius 0, which ends the read. Returns how many casters were binned.
 */
export function binOccluders (all: Occluders, window: ContactWindow, slots: number, into: Float32Array): number {
  into.fill(0)

  const reach           = CONTACT_CELLS * window.cell
  const order: number[] = []
  const bounds          = (at: number): number[] => {
    if (isBlock(all, at)) {
      const r = blockReach(all, at)

      return [ all[at] - r, all[at] + r, all[at + 2] - r, all[at + 2] + r ]
    }

    const r = all[at + 3] * CONTACT_REACH

    return [
      Math.min(all[at], all[at + 4]) - r, Math.max(all[at], all[at + 4]) + r,
      Math.min(all[at + 2], all[at + 6]) - r, Math.max(all[at + 2], all[at + 6]) + r,
    ]
  }

  for (let at = 0; at < all.length; at += CASTER_STRIDE) {
    const [ left, right, bottom, top ] = bounds(at)

    if (right > window.x && left < window.x + reach && top > window.z && bottom < window.z + reach)
      order.push(at)
  }

  // Blocks, then the largest, then the order they were gathered in: deterministic.
  const rank = (at: number): number => isBlock(all, at) ? 1e3 + blockReach(all, at) : all[at + 3]

  order.sort((a, b) => rank(b) - rank(a) || a - b)

  const filled = new Uint8Array(CONTACT_CELLS * CONTACT_CELLS)
  const cellOf = (value: number, origin: number): number => Math.floor((value - origin) / window.cell)

  for (const at of order) {
    const [ left, right, bottom, top ] = bounds(at)

    for (let row = Math.max(0, cellOf(bottom, window.z)); row <= Math.min(CONTACT_CELLS - 1, cellOf(top, window.z)); row += 1)
      for (let col = Math.max(0, cellOf(left, window.x)); col <= Math.min(CONTACT_CELLS - 1, cellOf(right, window.x)); col += 1) {
        const cell = row * CONTACT_CELLS + col

        if (filled[cell] >= slots || !reaches(all, at, window, col, row))
          continue

        into.set(all.subarray(at, at + CASTER_STRIDE), (cell * slots + filled[cell]) * CASTER_STRIDE)
        filled[cell] += 1
      }
  }

  return order.length
}

/** How far from its centre a block reaches: its half diagonal and its shadow's run at a mid sun ({@link CONTACT_REACH} of its height). */
function blockReach (all: Occluders, at: number): number {
  return hypot(all[at + 4], all[at + 5]) + all[at + 3] * CONTACT_REACH
}

/** Whether a caster's reach touches a cell: its segment's nearest point to the cell's centre, within reach and half the cell's diagonal. */
function reaches (all: Occluders, at: number, window: ContactWindow, col: number, row: number): boolean {
  const x = window.x + (col + 0.5) * window.cell
  const z = window.z + (row + 0.5) * window.cell

  if (isBlock(all, at))
    return hypot(all[at] - x, all[at + 2] - z) <= blockReach(all, at) + window.cell * 0.71

  const n = nearest([ x, 0, z ], [ all[at], 0, all[at + 2], 0, all[at + 4], 0, all[at + 6], 0 ])

  return hypot(n[0] - x, n[2] - z) <= all[at + 3] * CONTACT_REACH + window.cell * 0.71
}

/**
 * `vec2 scapeContact(vec3 world, vec3 normal, vec3 toSun)`: x is the sky the
 * point keeps, y the sun. It reads only its own cell's `slots` casters. The
 * sun's half compiles in only where `sun` is set — the tiers with no shadow
 * map, whose march reads the sky map's 1.5 m texels and so loses a stone's or
 * a fence's shadow as well as its shade.
 */
export function contactGlsl (slots: number, sun: boolean): string {
  const count = Math.max(1, Math.round(slots))

  return /* glsl */`
  uniform highp sampler2D uContactMap;
  uniform vec4 uContactRect;

  // A block (\`blockShade\`, \`blockSun\`): a = centre and half height, b = half width, half depth, yaw, −density.
  vec2 scapeBlock (vec3 p, vec3 n, vec3 toSun, vec4 a, vec4 b) {
    float c   = cos(b.z);
    float s   = sin(b.z);
    vec3 o    = vec3(c * (p.x - a.x) - s * (p.z - a.z), p.y - a.y, s * (p.x - a.x) + c * (p.z - a.z));
    vec2 near = clamp(o.xz, -b.xy, b.xy) - o.xz;
    float x   = length(near);
    float h   = a.w - o.y;
    vec2 kept = vec2(1.0);

    if (x <= 0.0)
      return kept;

    if (h > 0.0) {
      vec3 e      = vec3(c * near.x + s * near.y, h * 0.5, -s * near.x + c * near.y);
      float wide  = min(1.0, atan(max(b.x, b.y) / x) * ${(2 / Math.PI * 1.4).toFixed(4)});
      kept.x      = 1.0 + ${BLOCK_DEPTH.toFixed(2)} * b.w * clamp(dot(n, normalize(e)), 0.0, 1.0) * wide * (1.0 - x * inversesqrt(x * x + h * h));
    }
    ${sun
      ? `vec3 d    = vec3(c * toSun.x - s * toSun.z, toSun.y, s * toSun.x + c * toSun.z);
    vec3 ext  = vec3(b.x, a.w, b.y);
    float soft = 0.1 + ${CONTACT_PENUMBRA.toFixed(2)} * max(0.0, -dot(o, d));
    vec3 inv  = 1.0 / mix(d, vec3(1e-6), lessThan(abs(d), vec3(1e-6)));
    vec3 t0   = (-ext - soft * 0.5 - o) * inv;
    vec3 t1   = (ext + soft * 0.5 - o) * inv;
    vec3 lo   = min(t0, t1);
    vec3 hi   = max(t0, t1);
    float enter = max(max(max(lo.x, lo.y), lo.z), 0.0);
    float exit  = min(min(hi.x, hi.y), hi.z);
    if (exit > enter) {
      vec3 q      = abs(o + d * (enter + exit) * 0.5) - ext;
      float depth = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
      kept.y      = 1.0 + b.w * smoothstep(0.0, 1.0, 0.5 - depth / soft);
    }`
      : ''}
    return kept;
  }

  // How far, metres on the level, the nearest caster's footprint stands from
  // \`xz\` — the margin's field (\`props/margin.ts\`). 1e3 with no window.
  float scapeNearest (vec2 xz) {
    float nearest = 1e3;
    vec2 cell     = floor((xz - uContactRect.xy) * uContactRect.z);

    if (uContactRect.z <= 0.0 || any(lessThan(cell, vec2(0.0))) || any(greaterThanEqual(cell, vec2(${CONTACT_CELLS}.0))))
      return nearest;

    for (int k = 0; k < ${count}; k++) {
      int col  = (int(cell.x) * ${count} + k) * ${SLOT_TEXELS};
      vec4 a   = texelFetch(uContactMap, ivec2(col, int(cell.y)), 0);
      if (a.w <= 0.0) break;
      vec4 b   = texelFetch(uContactMap, ivec2(col + 1, int(cell.y)), 0);

      if (b.w < 0.0) {
        float c = cos(b.z);
        float s = sin(b.z);
        vec2 o  = vec2(c * (xz.x - a.x) - s * (xz.y - a.z), s * (xz.x - a.x) + c * (xz.y - a.z));
        nearest = min(nearest, length(max(abs(o) - b.xy, 0.0)));
        continue;
      }

      vec2 v  = b.xz - a.xz;
      vec2 w  = xz - a.xz;
      vec2 d  = w - v * clamp(dot(w, v) / (dot(v, v) + 1e-6), 0.0, 1.0);
      nearest = min(nearest, max(0.0, length(d) - a.w));
    }
    return nearest;
  }

  vec2 scapeContact (vec3 p, vec3 n, vec3 toSun) {
    vec2 seen = vec2(1.0);
    vec2 cell = floor((p.xz - uContactRect.xy) * uContactRect.z);

    if (uContactRect.z <= 0.0 || any(lessThan(cell, vec2(0.0))) || any(greaterThanEqual(cell, vec2(${CONTACT_CELLS}.0))))
      return seen;

    for (int k = 0; k < ${count}; k++) {
      int col  = (int(cell.x) * ${count} + k) * ${SLOT_TEXELS};
      vec4 a   = texelFetch(uContactMap, ivec2(col, int(cell.y)), 0);
      if (a.w <= 0.0) break;
      vec4 b   = texelFetch(uContactMap, ivec2(col + 1, int(cell.y)), 0);

      if (b.w < 0.0) {
        seen *= scapeBlock(p, n, toSun, a, b);
        continue;
      }

      vec3 v   = b.xyz - a.xyz;
      vec3 w   = p - a.xyz;
      float vv = dot(v, v) + 1e-6;
      vec3 d   = a.xyz + v * clamp(dot(w, v) / vv, 0.0, 1.0) - p;
      float l2 = dot(d, d);
      float r2 = a.w * a.w;
      if (l2 <= r2 * 1.02) continue;
      seen.x *= 1.0 - ${CONTACT_DEPTH.toFixed(2)} * b.w * clamp(dot(n, d) * inversesqrt(l2), 0.0, 1.0) * r2 / l2;
    ${sun
      ? `float uv    = dot(toSun, v);
      float uw    = dot(toSun, w);
      float t     = clamp((dot(v, w) - uv * uw) / max(vv - uv * uv, 1e-6), 0.0, 1.0);
      float along = uv * t - uw;
      if (along > 0.0) {
        float miss = length(w + toSun * along - v * t);
        float soft = a.w * 0.35 + ${CONTACT_PENUMBRA.toFixed(2)} * along;
        seen.y *= 1.0 - b.w * (1.0 - smoothstep(0.0, 1.0, (miss - a.w + soft * 0.5) / soft));
      }`
      : ''}
    }
    return seen;
  }
`
}

export interface Contact {
  uniforms: Record<string, IUniform>
  glsl:     string

  /** Take the candidates from these meshes. Replaces any earlier set, and returns it. */
  gather(meshes: readonly Mesh[]): Occluders

  /** Follow the camera's focus and frame; rebins only when the window moved. */
  aim(camera: Camera | undefined, on: boolean): void
  dispose(): void
}

/** Contact for `slots` casters a cell; `sun` adds their shadows (tiers with no shadow map). */
export function createContact (slots: number, sun: boolean): Contact {
  const count    = Math.max(1, Math.round(slots))
  const data     = new Float32Array(CONTACT_CELLS * count * CONTACT_CELLS * CASTER_STRIDE)
  const map      = new DataTexture(data, CONTACT_CELLS * count * SLOT_TEXELS, CONTACT_CELLS, RGBAFormat, FloatType)
  const rect     = new Vector4(0, 0, 0, 0)
  const uniforms = { uContactMap: { value: map }, uContactRect: { value: rect }}
  let occluders: Occluders = new Float32Array(0)
  let binned               = ''

  map.minFilter   = NearestFilter
  map.magFilter   = NearestFilter
  map.needsUpdate = true

  return {
    uniforms,
    glsl: contactGlsl(count, sun),

    gather (meshes) {
      occluders = slots > 0 ? gatherOccluders(meshes) : new Float32Array(0)
      binned    = ''

      return occluders
    },

    aim (camera, on) {
      const target   = camera?.userData.target as readonly number[] | undefined
      const viewSize = camera?.userData.viewSize as number | undefined

      if (!on || slots <= 0 || !target || viewSize === undefined || viewSize >= CONTACT_FRAME || occluders.length === 0) {
        rect.z = 0
        return
      }

      const window = contactWindow(target[0], target[2], viewSize)
      const key    = `${window.x}:${window.z}:${window.cell}`

      if (key !== binned) {
        binOccluders(occluders, window, count, data)
        map.needsUpdate = true
        binned          = key
      }

      rect.set(window.x, window.z, 1 / window.cell, CONTACT_CELLS)
    },

    dispose () {
      map.dispose()
    },
  }
}
