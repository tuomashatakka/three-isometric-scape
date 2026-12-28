import { hypot } from '../hypot.ts'
import { ROUND_CROWN, isBlock, isCrown } from './casters.ts'

/**
 * What each kind of caster (`casters.ts`) does to the light at a point: the
 * capsule, the block and the crown, each as a share of the sky and of the sun
 * it leaves. The typescript is the arithmetic the tests state their claims
 * about; {@link contactGlsl} is the same thing for a fragment. Which casters a
 * fragment asks is the bins' business (`contact.ts`).
 */

/** Casters a cell of the bins holds, and so the most a fragment reads: a stand's edge is three crowns, a trunk and a fence. */
export const CONTACT_SLOTS = 6

/** Cells a side of the window the casters are binned into. */
export const CONTACT_CELLS = 96

/** Texels a slot takes: the segment's `a` and radius, then `b` and density. */
export const SLOT_TEXELS = 2

/**
 * The square of ground the bins cover, as a multiple of the view height. A
 * camera 20–35° up sees ground two to three view heights deep, and the focus
 * is where its axis meets the *mean* level: a yard on a mound is ten metres
 * nearer the lens than the focus of a ten-metre frame.
 */
export const CONTACT_WINDOW = 4.5

/** The most of the sky a surface touching a caster gives up. */
export const CONTACT_DEPTH = 0.8

/** The point of a caster's segment nearest `p`. */
export function nearest (p: readonly number[], c: ArrayLike<number>): number[] {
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
export const CONTACT_PENUMBRA = 0.06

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
 * fence is mostly air and a crown is off the ground, so theirs is a line and never negative.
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

  return all[at + 7] < SOLID_FILL || isCrown(all, at) ? line : line - all[at + 3]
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

/**
 * The leaf a beam crosses in the thickest part of a full crown, as an optical
 * depth. A spruce lets through a few hundredths of the sun at its axis.
 */
export const CROWN_DEPTH = 3

/** The share of that depth a crown spends on its own sprays: light scattered on inside it reaches the far side, and only the direct beam reaches the ground. */
export const CROWN_KEEP = 0.35

/** How far a crown's shadow runs, in metres a metre of height. Past it the sun is under 14° and the shadow is lost in the relief's. */
export const CROWN_RUN = 4

/** Radius left at a spire's tip, as a share of its foot's. */
const SPIRE_TIP = 0.12

/** Boughs a spire's outline is cut into, and how far between two of them it falls back. */
const SPIRE_BOUGHS = 9
const SPIRE_NOTCH  = 0.34

/** A crown's radius a share `t` of the way up it: a round head's ellipse, or a spire's cone with a notch over every whorl. */
export function crownRadius (t: number, c: ArrayLike<number>): number {
  if (c[7] >= ROUND_CROWN)
    return c[3] * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))

  return c[3] * (1 - (1 - SPIRE_TIP) * t) * (1 + SPIRE_NOTCH * (0.5 - t * SPIRE_BOUGHS % 1))
}

/**
 * How high a crown stands over (x, z), the inverse of {@link crownRadius} with
 * the boughs' notches left out: the top of its ellipse or its cone, or
 * -Infinity clear of it. What the sky map's sun walk meets at a wide frame.
 */
export function crownTop (x: number, z: number, c: ArrayLike<number>, at = 0): number {
  const out  = hypot(x - c[at], z - c[at + 2]) / c[at + 3]
  const tall = c[at + 5] - c[at + 1]

  if (out >= 1)
    return -Infinity

  return c[at + 1] + tall * (c[at + 7] >= ROUND_CROWN ? (1 + Math.sqrt(1 - out * out)) / 2 : Math.min(1, (1 - out) / (1 - SPIRE_TIP)))
}

/** What a crown leaves of the sky at a point outside it: a ball of its bulk, by {@link capsuleShade}'s law. */
export function crownShade (point: readonly number[], normal: readonly number[], c: ArrayLike<number>): number {
  const m = [ (c[0] + c[4]) / 2, (c[1] + c[5]) / 2, (c[2] + c[6]) / 2 ]

  return capsuleShade(point, normal, [ ...m, Math.sqrt(c[3] * Math.abs(c[5] - c[1]) / 2), ...m, c[7] % 1 ])
}

/**
 * The optical depth of leaf between `point` and the sun. A crown is not a solid
 * with a soft edge but a volume with holes in it: the beam is dimmed by the
 * length of it that lies inside (Beer and Lambert's law), so a shadow is deep
 * down its middle and thins to nothing at the rim, and a spray on the lit side
 * of its own tree has almost nothing before it while one on the far side has
 * the whole crown.
 */
export function crownPath (point: readonly number[], toSun: readonly number[], c: ArrayLike<number>): number {
  const v     = [ c[4] - c[0], c[5] - c[1], c[6] - c[2] ]
  const w     = [ point[0] - c[0], point[1] - c[1], point[2] - c[2] ]
  const dot   = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const vv    = dot(v, v) + 1e-6
  const uv    = dot(toSun, v)
  const uw    = dot(toSun, w)
  const t     = Math.min(1, Math.max(0, (dot(v, w) - uv * uw) / Math.max(vv - uv * uv, 1e-6)))
  const along = uv * t - uw
  const miss  = [ 0, 1, 2 ].map(k => w[k] + toSun[k] * along - v[k] * t)
  const level = hypot(toSun[0], toSun[2])
  const half  = Math.min(Math.sqrt(Math.max(0, crownRadius(t, c) ** 2 - dot(miss, miss))) / Math.max(level, 0.35), Math.sqrt(vv) / 2)
  const path  = Math.min(2 * half, Math.max(0, along + half))
  const clear = smooth((along - half) / (c[3] * 0.5))
  const run   = 1 - smooth(4 * along * level / (CROWN_RUN * Math.sqrt(vv)) - 3)

  return CROWN_DEPTH * (c[7] % 1) * path / (2 * c[3]) * (CROWN_KEEP + (1 - CROWN_KEEP) * clear) * run
}

function smooth (x: number): number {
  const t = Math.min(1, Math.max(0, x))

  return t * t * (3 - 2 * t)
}

/** What a crown leaves of the sun, flecks averaged out. */
export function crownSun (point: readonly number[], toSun: readonly number[], c: ArrayLike<number>): number {
  return Math.exp(-crownPath(point, toSun, c))
}

/** Clumps and gaps a metre across the beam, and how fast the sun's disc blurs them, per metre of throw. */
const FLECK_SCALE = 4.2
const FLECK_BLUR  = 0.04

/**
 * `scapeCrownPath`: {@link crownPath}, with the throw beside it. `scapeFleck`: how
 * the leaf is shared out over the beam, mean about one. It is a pattern on the plane
 * *across* the sun, so everything along one ray (a spray, a rail, the turf)
 * takes the same fleck, and it is stretched on the ground as the sun drops.
 * It is asked once a fragment, after every crown, and only where one is crossed.
 */
const CROWN_GLSL = /* glsl */`
  float scapeLeafGap (vec2 q) {
    vec2 i = floor(q);
    vec2 t = q - i;
    t      = t * t * (3.0 - 2.0 * t);
    vec4 h = fract(sin(mod(vec4(dot(i, vec2(12.9898, 78.233))) + vec4(0.0, 12.9898, 78.233, 91.2228), 6.2831853)) * 43758.5453);
    return mix(mix(h.x, h.y, t.x), mix(h.z, h.w, t.x), t.y);
  }

  vec2 scapeCrownPath (vec3 w, vec3 v, float vv, vec3 toSun, float radius, float kind) {
    float uv    = dot(toSun, v);
    float uw    = dot(toSun, w);
    float t     = clamp((dot(v, w) - uv * uw) / max(vv - uv * uv, 1e-6), 0.0, 1.0);
    float along = uv * t - uw;
    vec3 miss   = w + toSun * along - v * t;
    float up    = 2.0 * t - 1.0;
    float r     = radius * (kind >= ${ROUND_CROWN.toFixed(1)} ? sqrt(max(0.0, 1.0 - up * up)) : (1.0 - ${(1 - SPIRE_TIP).toFixed(2)} * t) * (1.0 + ${SPIRE_NOTCH.toFixed(2)} * (0.5 - fract(t * ${SPIRE_BOUGHS.toFixed(1)}))));
    float level = length(toSun.xz);
    float tall  = sqrt(vv);
    float chord = min(sqrt(max(0.0, r * r - dot(miss, miss))) / max(level, 0.35), tall * 0.5);
    float path  = clamp(along + chord, 0.0, 2.0 * chord);
    float self  = mix(${CROWN_KEEP.toFixed(2)}, 1.0, smoothstep(0.0, radius * 0.5, along - chord));
    float run   = 1.0 - smoothstep(0.75, 1.0, along * level / (tall * ${CROWN_RUN.toFixed(1)}));
    return vec2(${(CROWN_DEPTH / 2).toFixed(2)} * fract(kind) * path / radius * self * run, max(along, 0.0));
  }

  float scapeFleck (vec3 p, vec3 toSun, float away) {
    vec3 side   = normalize(vec3(toSun.z, 0.0, -toSun.x) + vec3(1e-4, 0.0, 0.0));
    vec2 q      = vec2(dot(p, side), dot(p, cross(toSun, side))) * ${FLECK_SCALE.toFixed(1)};
    float clump = 0.6 * scapeLeafGap(q) + 0.4 * scapeLeafGap(q * 2.3 + 17.0);
    float sharp = clamp(1.6 - ${(CONTACT_CELLS / CONTACT_WINDOW / 40).toFixed(3)} / uContactRect.z, 0.0, 1.0) / (1.0 + ${FLECK_BLUR.toFixed(2)} * away);
    return mix(1.0, 0.05 + 1.9 * smoothstep(0.32, 0.68, clump), sharp);
  }
`

/**
 * `vec2 scapeContact(vec3 world, vec3 normal, vec3 toSun)`: x is the sky the
 * point keeps, y the sun. It reads only its own cell's {@link CONTACT_SLOTS} casters. The
 * sun's half compiles in only where `sun` is set — the tiers with no shadow
 * map, whose march reads the sky map's 1.5 m texels and so loses a stone's or
 * a fence's shadow as well as its shade.
 */
export function contactGlsl (sun: boolean): string {
  const count = CONTACT_SLOTS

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
      nearest = min(nearest, max(0.0, length(d) - (b.w > 1.001 ? 0.0 : a.w)));
    }
    return nearest;
  }

${sun ? CROWN_GLSL : ''}
  vec2 scapeContact (vec3 p, vec3 n, vec3 toSun) {
    vec2 seen  = vec2(1.0);
    float leaf = 0.0;
    float away = 0.0;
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

      // A crown (\`crownShade\`, \`crownPath\`): the sky's half is a ball of its bulk, the sun's the leaf its beam crosses.
      if (b.w >= 1.0 + 1e-3) {
        d  = (a.xyz + b.xyz) * 0.5 - p;
        l2 = dot(d, d);
        r2 = a.w * abs(b.y - a.y) * 0.5;
        if (l2 > r2 * 1.02)
          seen.x *= 1.0 - ${CONTACT_DEPTH.toFixed(2)} * fract(b.w) * clamp(dot(n, d) * inversesqrt(l2), 0.0, 1.0) * r2 / l2;
        ${sun
          ? `vec2 crossed = scapeCrownPath(w, v, vv, toSun, a.w, b.w);
        leaf += crossed.x;
        away += crossed.x * crossed.y;`
          : ''}
        continue;
      }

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
    ${sun ? 'if (leaf > 0.0) seen.y *= exp(-leaf * scapeFleck(p, toSun, away / leaf));' : ''}
    return seen;
  }
`
}
