import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import type { ColorRepresentation } from 'three'
import type { SeededRng } from 'threejs-scene'


/**
 * Everything that grows as leaf: the spray, the one shape every crown is made of.
 *
 * A spruce was four paper cones, a birch four balls, a juniper five: closed
 * solids with a crisp outline and nothing between their faces, which is what a
 * toy tree is. A crown is a few hundred sprays (a bough of needles, a twig of
 * leaves) with shade between them. A spray here is a folded kite of four
 * triangles lying on the crown, carrying its own coordinates in `uv`, and the
 * foliage program cuts the needles or the leaves out of it
 * ({@link SPRAY_FRAGMENT}): the outline is ragged at every zoom that resolves
 * it, and past that the cut closes and the kite stands for its mean.
 *
 * The depth of a crown is in the colour: a spray is dark at its root, where the
 * crown hides the sky, and full at its tip.
 */

/** A flat bough of needles, a twig of leaves, or needles fanned out of a shoot. */
export type SprayKind = 'needle' | 'leaf' | 'tuft'

export interface Spray {

  /** Where it leaves the crown, metres. */
  root: Vector3

  /** The way it grows; need not be unit. */
  grow: Vector3

  /** The way its upper face looks; made square to `grow`. */
  face: Vector3

  length: number
  width:  number

  /** How far the tip hangs under the straight line, as a share of the length. */
  droop: number

  color: ColorRepresentation

  /** The light the root keeps of the tip's: the crown's own shade. */
  depth: number
}

/** Where along a spray it is widest. */
export const SPRAY_WAIST = 0.38

/** How far the two halves fold down off the rib, as a share of the half width. */
const SPRAY_FOLD = 0.3

/**
 * `uv.y` a spray's own length starts at, by kind. A solid part's uv runs 0..1,
 * so anything over one and a half is a spray and no other prop needs a flag.
 */
export const SPRAY_BASE: Record<SprayKind, number> = { needle: 2, leaf: 4, tuft: 6 }

/** Whole steps `uv.x` is moved by per seed, so side −1..1 and the seed share a channel. */
export const SEED_STEP = 4

const SEEDS            = 16

/** The kite's corners as (side, along): root, waist left, rib, right, tip. */
const CORNERS = [[ 0, 0 ], [ -1, SPRAY_WAIST ], [ 0, SPRAY_WAIST ], [ 1, SPRAY_WAIST ], [ 0, 1 ]] as const

/** Four triangles, wound so the upper face is the front. */
const FACES = [ 0, 3, 2, 0, 2, 1, 1, 2, 4, 2, 3, 4 ] as const

/** Triangles one spray costs. */
export const SPRAY_TRIANGLES = FACES.length / 3

/**
 * The sprays of one crown as a triangle soup with position, normal, uv and
 * colour — what `part()` makes, so it merges with trunks and cores.
 *
 * `out` is the crown's own outward direction at a point: a spray is lit half by
 * its face and half by the crown's round, so a crown shades as a mass and its
 * sprays still separate.
 */
export function sprays (
  rng:    SeededRng,
  kind:   SprayKind,
  list:   readonly Spray[],
  out:    (at: Vector3) => Vector3,
  jitter = 0.14,
): BufferGeometry {
  const count    = list.length * FACES.length
  const position = new Float32Array(count * 3)
  const normal   = new Float32Array(count * 3)
  const uv       = new Float32Array(count * 2)
  const color    = new Float32Array(count * 3)
  const tint     = new Color()
  let slot     = 0

  for (const spray of list) {
    const along = spray.grow.clone().normalize()
    const side  = along.clone().cross(spray.face)
      .normalize()
    const up    = side.clone().cross(along)
    const seed  = Math.floor(rng.next() * SEEDS) * SEED_STEP
    const shade = 1 + rng.range(-jitter, jitter)

    tint.set(spray.color)

    const corners = CORNERS.map(([ across, reach ]) => {
      const at = spray.root.clone()
        .addScaledVector(along, reach * spray.length)
        .addScaledVector(side, across * spray.width / 2)
        .addScaledVector(up, -Math.abs(across) * spray.width / 2 * SPRAY_FOLD)

      at.y -= spray.droop * spray.length * reach * reach

      const lit = up.clone().addScaledVector(side, across * 0.45)
        .add(out(at).normalize())
        .normalize()

      return { at, lit, across, reach, shade: shade * (spray.depth + (1 - spray.depth) * Math.min(1, reach * 1.25)) }
    })

    for (const index of FACES) {
      const { at, lit, across, reach, shade: tone } = corners[index]

      position.set([ at.x, at.y, at.z ], slot * 3)
      normal.set([ lit.x, lit.y, lit.z ], slot * 3)
      uv.set([ across + seed, SPRAY_BASE[kind] + reach ], slot * 2)
      color.set([ tint.r * tone, tint.g * tone, tint.b * tone ], slot * 3)
      slot += 1
    }
  }

  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2))
    .setAttribute('color', new BufferAttribute(color, 3))
}

/** Declared ahead of `main` in the foliage program's vertex stage; three declares `uv` itself. */
export const SPRAY_PARS_VERTEX = /* glsl */`
  varying vec2 vScapeSpray;
`

export const SPRAY_VERTEX = /* glsl */`
  vScapeSpray = uv;
`

/** Branchlets a bough of needles carries down each side. */
const BRANCHLETS = 11

/** Needles fanned across a tuft. */
const FAN = 9

/** Leaves along a twig, and across its width. */
const LEAVES_ALONG  = 6
const LEAVES_ACROSS = 2.4

export const SPRAY_PARS_FRAGMENT = /* glsl */`
  varying vec2 vScapeSpray;

  float sprayHash (vec2 p) {
    p = fract(p * vec2(0.1031, 0.1137));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x * 7.13);
  }

  // x: how far inside a needle or a leaf the fragment is, cut below zero.
  // y: the light it keeps.
  vec2 sprayNeedles (float side, float v, float edge, float seed, float soft) {
    float reach = abs(side) / max(edge, 1e-3);
    float q     = (v - abs(side) * 0.3) * ${BRANCHLETS.toFixed(1)} + seed * 0.37 + step(0.0, side) * 0.5;
    float ridge = 1.0 - abs(fract(q) * 2.0 - 1.0);
    float roll  = sprayHash(vec2(floor(q) + seed * 17.0, step(0.0, side) + 3.0));
    float tooth = abs(fract(abs(side) * 13.0 + ridge * 1.5) * 2.0 - 1.0) * 0.2;
    float gap   = mix(-0.2, 0.62, reach) + tooth + max(0.0, reach - 0.72 - roll * 0.28) * 6.0;
    float kept  = max(ridge - gap, 0.07 - abs(side));
    return vec2(mix(kept, 1.0, soft), mix(0.62 + 0.62 * ridge, 0.95, soft));
  }

  // Rays out of the root, each its own length: a pine's shoot, a juniper's, a heather's.
  vec2 sprayTuft (float side, float v, float seed, float soft) {
    float ray   = side * ${SPRAY_WAIST.toFixed(2)} / max(v, 0.02) * ${(FAN / 2).toFixed(1)} + seed * 0.31;
    float ridge = 1.0 - abs(fract(ray) * 2.0 - 1.0);
    float roll  = sprayHash(vec2(floor(ray) + seed * 23.0, 5.0));
    float kept  = min(ridge - 0.15 - 0.45 * v, 0.55 + 0.45 * roll - v);
    return vec2(mix(kept, 0.8 + 0.2 * roll - v, soft), mix(0.6 + 0.6 * ridge, 0.95, soft));
  }

  vec2 sprayLeaves (float side, float v, float seed, float soft) {
    vec2  g    = vec2(side * ${LEAVES_ACROSS.toFixed(1)} + 0.5, v * ${LEAVES_ALONG.toFixed(1)});
    g.x       += 0.5 * mod(floor(g.y), 2.0);
    vec2  cell = floor(g);
    float roll = sprayHash(cell + seed * 19.0);
    vec2  p    = fract(g) - 0.5 - (vec2(roll, fract(roll * 7.7)) - 0.5) * 0.24;
    float turn = (roll - 0.5) * 2.6;
    p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
    float kept = 0.46 - length(p * vec2(1.35, 0.95));
    return vec2(mix(max(kept, 0.04 - abs(side)), 1.0, soft), mix(0.74 + 0.52 * fract(roll * 5.3), 0.95, soft));
  }
`

/**
 * Cuts the spray and shades what is left. Runs ahead of everything else the
 * foliage program does. The derivative is taken outside the branch, and the
 * cut closes as a branchlet or a leaf goes under two pixels, so a wood at the
 * archipelago frame does not sparkle.
 */
export const SPRAY_FRAGMENT = /* glsl */`
  float sprayPitch = fwidth(vScapeSpray.y);
  if (vScapeSpray.y > 1.5) {
    float kind  = floor(vScapeSpray.y * 0.5 - 1.0 + 1e-3);
    float v     = vScapeSpray.y - 2.0 - 2.0 * kind;
    float seed  = floor(vScapeSpray.x / ${SEED_STEP.toFixed(1)} + 0.5);
    float side  = vScapeSpray.x - seed * ${SEED_STEP.toFixed(1)};
    float edge  = min(v / ${SPRAY_WAIST.toFixed(2)}, (1.0 - v) / ${(1 - SPRAY_WAIST).toFixed(2)});
    float cells = kind < 0.5 ? ${BRANCHLETS.toFixed(1)} : ${LEAVES_ALONG.toFixed(1)};
    float soft  = smoothstep(0.45, 0.95, sprayPitch * cells);
    vec2  cut   = kind < 0.5 ? sprayNeedles(side, v, edge, seed, soft)
                : kind < 1.5 ? sprayLeaves(side, v, seed, soft)
                : sprayTuft(side, v, seed, soft);
    if (cut.x < 0.0)
      discard;
    diffuseColor.rgb *= cut.y;
  }
`

// perf: no texture, no uniform, one vec2 varying; ~30 scalar operations on a
// spray's fragments and one compare on every other leaf's. The program discards,
// so a tile renderer resolves its depth late: the crowns are the only thing that
// pays, and the solid core under them keeps the overdraw to about two.
