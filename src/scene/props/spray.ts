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
 * it, its pieces merging as the frame widens, and past that the kite stands for
 * its mean.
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
const BRANCHLETS = 14

/** Shoots along a tuft and across it, and the needles standing round each. */
const SHOOTS_ALONG  = 3.4
const SHOOTS_ACROSS = 1.5
const FAN           = 8

/** Leaves along a twig, and across its width. */
const LEAVES_ALONG  = 6
const LEAVES_ACROSS = 2.4

/** Pixels the smallest piece drawn is wide, and the doublings a kind's pieces may merge by before the cut closes. */
export const PIECE_PIXELS = 4.2
export const COARSEST     = { needle: 2, leaf: 1 } as const

/** The tip's albedo over the bough's. */
const YOUNG = [ 1.34, 1.24, 0.92 ] as const

/** Depths of lying snow, of a full winter's 1, a broadleaf crown sheds between, and a bare birch twig's linear albedo. */
export const SHED = [ 0.02, 0.3 ] as const

const TWIG        = [ 0.12, 0.085, 0.08 ] as const

/** Plates of bark round a bole, and the metres one stands tall. */
const PLATES     = 7
const PLATE_RISE = 0.34

export const SPRAY_PARS_FRAGMENT = /* glsl */`
  varying vec2 vScapeSpray;

  // 1 on bark, 0 on leaf: wood is a rough solid to the light and passes none
  // of it (diffuse.ts). Lit as a leaf, every pine glowed orange.
  float scapeWood = 0.0;

  // How much of what falls on it stays: snow lies on the ribs and the tips, and
  // not in under them.
  float scapePerch = 1.0;

  // How far a broadleaf crown has shed, 0..1: it is bare before the snow is deep.
  float scapeShed = 0.0;

  float sprayHash (vec2 p) {
    p = fract(p * vec2(0.1031, 0.1137));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x * 7.13);
  }

  // The clumps a spray is made of, 0..1: coarse, so they still tear its outline
  // when its needles are under a pixel and the fine cut has closed.
  float sprayClump (float side, float v, float seed) {
    vec2 p    = vec2(side * 1.9 + seed * 5.0 + 60.0, v * 5.5 + seed * 3.0);
    vec2 cell = floor(p);
    vec2 f    = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(sprayHash(cell), sprayHash(cell + vec2(1.0, 0.0)), f.x),
      mix(sprayHash(cell + vec2(0.0, 1.0)), sprayHash(cell + vec2(1.0, 1.0)), f.x),
      f.y);
  }

  // Every cut returns x: how far inside a needle or a leaf the fragment is, in
  // cells and cut below zero, and y: the light it keeps. \`grain\` is how many
  // of its finest pieces one stands for (sprayCut).
  vec2 sprayNeedles (float side, float v, float edge, float seed, float grain) {
    float reach = abs(side) / max(edge, 1e-3);
    float q     = (v - abs(side) * 0.34) * ${BRANCHLETS.toFixed(1)} / grain + seed * 0.37 + step(0.0, side) * 0.5;
    float ridge = 1.0 - abs(fract(q) * 2.0 - 1.0);
    float roll  = sprayHash(vec2(floor(q) + seed * 17.0, step(0.0, side) + 3.0));
    float tooth = abs(fract(abs(side) * 13.0 / grain + ridge * 1.5) * 2.0 - 1.0) * 0.24;
    float gap   = mix(-0.12, 0.6, reach) + tooth + max(0.0, reach - 0.6 - roll * 0.4) * 5.0;
    return vec2(max(ridge - gap, 0.07 - abs(side)), 0.2 + (0.8 + 0.5 * roll) * ridge);
  }

  // One layer of shoots: a cell to each, needles standing round it.
  vec2 sprayShoots (vec2 g, float seed) {
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2  cell  = floor(g);
    float roll  = sprayHash(cell + seed * 23.0);
    vec2  p     = fract(g) - 0.5 - (vec2(roll, fract(roll * 7.7)) - 0.5) * 0.3;
    float ray   = atan(p.x, p.y + 0.12) * ${(FAN / 6.2832).toFixed(4)} + roll * 5.0;
    float ridge = 1.0 - abs(fract(ray) * 2.0 - 1.0);
    float reach = length(p) / (0.52 + 0.2 * sprayHash(vec2(floor(ray), roll * 61.0)));
    return vec2(min(ridge - 0.12 - reach * 0.72, 1.0 - reach), (0.5 + 0.7 * reach) * (0.7 + 0.6 * roll));
  }

  // Shoots of needles in two layers, the upper over the gaps of the lower:
  // a pine's, a juniper's. It was one fan of nine rays, which is a palm.
  vec2 sprayTuft (float side, float v, float seed, float grain) {
    vec2 g     = vec2(side * ${SHOOTS_ACROSS.toFixed(1)}, v * ${SHOOTS_ALONG.toFixed(1)}) / grain;
    vec2 over  = sprayShoots(g, seed);
    vec2 under = sprayShoots(g + 0.5, seed + 7.0);
    return over.x > 0.0 ? over : vec2(under.x, under.y * 0.5);
  }

  vec2 sprayLeaves (float side, float v, float seed, float grain) {
    vec2  g    = vec2(side * ${LEAVES_ACROSS.toFixed(1)}, v * ${LEAVES_ALONG.toFixed(1)}) / grain + vec2(0.5, 0.0);
    g.x       += 0.5 * mod(floor(g.y), 2.0);
    vec2  cell = floor(g);
    float roll = sprayHash(cell + seed * 19.0);
    vec2  p    = fract(g) - 0.5 - (vec2(roll, fract(roll * 7.7)) - 0.5) * 0.24;
    float turn = (roll - 0.5) * 2.6;
    p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
    float kept = 0.46 - length(p * vec2(1.35, 0.95));
    // What is left when they are down: the twig, and the side shoots off it.
    float shoot = abs(fract((v - abs(side) * 0.5) * 5.0 + step(0.0, side) * 0.5) - 0.5);
    float twig  = max(0.05 - abs(side), 0.05 - shoot);
    return vec2(max(fract(roll * 31.7) < scapeShed ? -1.0 : kept, scapeShed > 0.0 ? twig : 0.04 - abs(side)), 0.62 + 0.76 * fract(roll * 5.3));
  }

  vec2 sprayGrain (float kind, float side, float v, float edge, float seed, float grain) {
    return kind < 0.5 ? sprayNeedles(side, v, edge, seed, grain)
         : kind < 1.5 ? sprayLeaves(side, v, seed, grain)
         : sprayTuft(side, v, seed, grain);
  }

  // The cut at this fragment's own footprint, \`pitch\` in shares of the spray:
  // x the coverage of the pixel, y the light kept. Each doubling of the pitch
  // merges the pieces two by two, as twigs do to the eye, so a bough stays
  // broken where it used to close to a smooth blade. Past the coarsest it closes.
  vec2 sprayCut (float kind, float side, float v, float edge, float seed, float pitch) {
    float cells = kind < 0.5 ? ${BRANCHLETS.toFixed(1)} : kind < 1.5 ? ${LEAVES_ALONG.toFixed(1)} : ${(SHOOTS_ALONG * 3).toFixed(1)};
    float top   = kind < 0.5 ? ${COARSEST.needle.toFixed(1)} : ${COARSEST.leaf.toFixed(1)};
    float rung  = clamp(log2(max(pitch * cells, 1e-4) * ${PIECE_PIXELS.toFixed(1)}), kind < 0.5 ? -1.0 : 0.0, top);
    float low   = floor(rung);
    float over  = smoothstep(0.6, 1.0, rung - low);
    vec2  cut   = sprayGrain(kind, side, v, edge, seed, exp2(low));
    if (over > 0.0)
      cut = mix(cut, sprayGrain(kind, side, v, edge, seed, exp2(low + 1.0)), over);

    float step_ = pitch * cells * exp2(-rung);
    float soft  = smoothstep(0.5, 1.0, step_);
    return vec2(mix(clamp(cut.x / max(step_ * 1.6, 1e-3) + 0.5, 0.0, 1.0), 1.0 - 0.6 * scapeShed, soft), mix(cut.y, 0.88, soft));
  }

  // The light a bole's bark keeps, mean one: plates in broken columns with
  // fissures between them, or a pale bark's dark bands lying across it.
  float sprayBark (float around, float rise, float pale, float metres) {
    float keep   = 1.0 - smoothstep(0.012, 0.06, metres);
    float column = around * ${PLATES.toFixed(1)} + 0.22 * sin(rise * 9.0) + 0.13 * sin(rise * 23.0 + 1.7);
    float index  = mod(floor(column), ${PLATES.toFixed(1)});
    float row    = rise * ${(1 / PLATE_RISE).toFixed(3)} + sprayHash(vec2(index + 3.0, 11.0));
    vec2  cell   = abs(fract(vec2(column, row)) - 0.5) * 2.0;
    float tone   = sprayHash(vec2(index + 5.0, floor(row) + 17.0));
    float crack  = max(smoothstep(0.5, 0.95, cell.x), 0.7 * smoothstep(0.82, 1.0, cell.y));
    float plate  = (0.86 + 0.5 * tone) * (1.0 - 0.72 * crack);
    float band   = sprayHash(vec2(floor(rise * 26.0) + 5.0, floor(around * 3.0 + rise * 0.7) + 2.0));
    return mix(1.0, mix(plate, 1.0 - 0.62 * step(0.8, band), pale), keep);
  }
`

/**
 * Cuts the spray and shades what is left. Runs ahead of everything else the
 * foliage program does. The derivative is taken outside the branch. Where the
 * canvas holds samples the cut is a coverage and an edge is as fine as they
 * are; with one sample a pixel it is a discard at half.
 */
export const SPRAY_FRAGMENT = /* glsl */`
  float sprayPitch = fwidth(vScapeSpray.y);
  if (vScapeSpray.y > 1.5) {
    float kind  = floor(vScapeSpray.y * 0.5 - 1.0 + 1e-3);
    float v     = vScapeSpray.y - 2.0 - 2.0 * kind;
    float seed  = floor(vScapeSpray.x / ${SEED_STEP.toFixed(1)} + 0.5);
    float side  = vScapeSpray.x - seed * ${SEED_STEP.toFixed(1)};
    float edge  = min(v / ${SPRAY_WAIST.toFixed(2)}, (1.0 - v) / ${(1 - SPRAY_WAIST).toFixed(2)});
    scapeShed   = kind > 0.5 && kind < 1.5 ? smoothstep(${SHED[0].toFixed(2)}, ${SHED[1].toFixed(2)}, uYearLie.x) : 0.0;
    vec2  cut   = sprayCut(kind, side, v, edge, seed, sprayPitch);
    // Torn toward the edge, whole along the rib.
    float clump = sprayClump(side, v, seed);
    float rim   = max(abs(side) / max(edge, 1e-3), smoothstep(0.55, 1.0, v));
    cut.x      *= smoothstep(-0.06, 0.06, clump - rim * 0.9 + (kind > 1.5 ? 0.22 : 0.5));
    #ifdef ALPHA_TO_COVERAGE
      if (cut.x < 0.1)
        discard;
      diffuseColor.a = cut.x;
    #else
      if (cut.x < 0.5)
        discard;
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${TWIG.join(', ')}), scapeShed);
    // The year's growth is at the tip, paler and yellower than the bough.
    float young = smoothstep(0.5, 1.0, v);
    scapePerch  = smoothstep(0.3, 0.75, clump * 0.6 + v * 0.5) * smoothstep(0.15, 0.6, cut.y) * (1.0 - 0.7 * scapeShed);
    diffuseColor.rgb *= cut.y * (0.72 + 0.56 * clump) * mix(vec3(1.0), vec3(${YOUNG.map(v => v.toFixed(2)).join(', ')}), young);
  } else if (vScapeSpray.y < -0.5) {
    scapeWood = 1.0;
    scapePerch = 0.25;
    diffuseColor.rgb *= sprayBark(vScapeSpray.x, -1.0 - vScapeSpray.y, smoothstep(0.25, 0.5, diffuseColor.b), sprayPitch);
  }
`

// perf: no texture, no uniform, one vec2 varying; ~70 scalar operations on a
// spray's fragments (twice that where two grains cross) and one compare on every other leaf's. The program discards,
// so a tile renderer resolves its depth late: the crowns are the only thing that
// pays, and the solid core under them keeps the overdraw to about two.
