/**
 * The bedrock: the granite the islands are made of, where the sea and the ice
 * have left it bare.
 *
 * A nordic island is not a heap of sand with a lawn on it. It is one ice-worn
 * rock, and the soil is what has collected in its hollows since. Every shore
 * was the strand's sand from the waterline to the turf, so an island seen whole
 * was a cake with pale icing.
 *
 * **Where** is the painter's (`terrain.ts`, `bedrockShare`): it lays the
 * palette's granite on the open shores and leaves the coves their sand. This
 * term finds the rock by what the albedo already is, a neutral ({@link rockShare}), so the
 * skerries, the crags' feet and the scraped crests are the same stone with no
 * flag and no channel of their own. A vertex stands a metre or two from the
 * next, so the share arrives as a gradient; the fragment cuts it to an edge.
 *
 * **What** it draws:
 *
 * - **joints** in two sets ({@link JOINTS}): granite parts along planes, long ones on one
 *   strike and short ones across it. The ice rounded their shoulders, so each
 *   slab is a low pillow and the light finds its edge. A joint narrower than a
 *   pixel keeps its light, not its width, and the small set goes before the large;
 * - **banding** along the strike, the gneiss in it;
 * - **turf in the joints** above the reach of the spray, where soil holds;
 * - **the zones of a salt shore** ({@link LICHEN_ZONES}), by height over the sea: a black crust
 *   of *verrucaria* where every tide wets it, rock scoured pale, the orange of
 *   *xanthoria*, then grey-green crust. They are the first thing a photograph
 *   of this coast shows, and a level line of them is what says *sea*;
 * - **pools** where the rock lies level within reach of the spray.
 *
 * On the terrain only (the `USE_COLOR_ALPHA` variant, and not the far coast's
 * share of it). Every tier, no texture, no draw, no program, one uniform: the
 * height of the sea. After the breakup, before the wet and the year, so rain
 * darkens it and the snow lies on it.
 */

/** A number, as glsl reads it: always with a point. */
const f    = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)
const vec3 = (v: readonly number[]): string => `vec3(${v.map(f).join(', ')})`

/** The chroma (spread over max, linear) under which ground is rock, and over which it is soil, sand or leaf. */
export const ROCK_CHROMA = [ 0.22, 0.44 ] as const

/** How far the edge noise moves the line between rock and turf, in share. */
export const ROCK_FRAY = 0.34

/** How far the ground is unrolled down its slope before anything is drawn on it: the length a bank of some 50° has over its plan. */
export const ROCK_LAY = 0.7

/** The strike the long joints run on, radians: one for the whole coast, as the ice and the stress had one. */
export const ROCK_STRIKE = 0.62

export interface JointSet {

  /** A slab, metres: along the strike and across it. */
  slab: readonly [number, number]

  /** The open width of a joint, metres. */
  gap: number

  /** How far in from the joint the ice rounded the slab, metres, and the slope it left. */
  shoulder: number
  slope:    number
}

/** The large slabs, and the small ones that part them. */
export const JOINTS: readonly [JointSet, JointSet] = [
  { slab: [ 11, 4.2 ], gap: 0.26, shoulder: 1.3, slope: 0.75 },
  { slab: [ 3.1, 1.3 ], gap: 0.07, shoulder: 0.3, slope: 0.5 },
]

/** Pixels a slab must span across the strike before its joints show, and where they are whole. */
export const JOINT_PIXELS = [ 3, 8 ] as const

/** Metres over the sea: where the black crust ends, where the orange lies, where the grey crust begins. */
export const LICHEN_ZONES = { black: [ 0.25, 0.75 ], orange: [ 0.9, 2.4 ], grey: [ 1.3, 2.8 ]} as const

/** How much lighter the rock is where the spray keeps it bare: what an island's rim is, seen from a kilometre off. */
export const SCOUR_PALE = 0.2

const BLACK_CRUST  = [ 0.2, 0.2, 0.19 ] as const
const ORANGE_CRUST = [ 1.5, 0.92, 0.3 ] as const
const GREY_CRUST   = [ 0.7, 0.76, 0.62 ] as const

/** What fills a joint above the spray, and a pool within it: linear albedos. */
const JOINT_TURF = [ 0.07, 0.085, 0.028 ] as const
const POOL_BODY  = [ 0.022, 0.03, 0.03 ] as const

/** How much of a ground colour is rock: the cpu twin of the fragment's `share`. */
export function rockShare (r: number, g: number, b: number): number {
  const hi = Math.max(r, g, b)
  const t  = Math.min(1, Math.max(0, ((hi - Math.min(r, g, b)) / (hi + 0.02) - ROCK_CHROMA[0]) / (ROCK_CHROMA[1] - ROCK_CHROMA[0])))

  return 1 - t * t * (3 - 2 * t)
}

/** How a joint `gap` metres wide is drawn where a pixel is `pixel` metres: never under one, and never more dark than it is. */
type JointInkReturnType = { width: number, ink: number }

export function jointInk (gap: number, pixel: number): JointInkReturnType {
  const width = Math.max(gap, pixel)

  return { width, ink: gap / width }
}

export const BEDROCK_PARS_FRAGMENT = /* glsl */`
  uniform float uBedrockSea;

  // One joint set at a point in the strike's frame: the slope its shoulders
  // lean by in xy, the crack in z, the slab's own number in w.
  vec4 scapeJoint (vec2 q, vec2 slab, float gap, float shoulder, float slope, float mpp) {
    float row  = floor(q.y / slab.y);
    float u    = q.x / slab.x + scapeMottleHash(vec2(row, 7.3)) * 3.0;
    float col  = floor(u);
    vec2 at    = vec2(u - col, q.y / slab.y - row) - 0.5;
    vec2 edge  = (0.5 - abs(at)) * slab;

    // Half of them never opened, so slabs come in every size.
    float near = scapeMottleHash(vec2(at.x > 0.0 ? col + 1.0 : col, row * 1.7 + 3.1));
    float side = scapeMottleHash(vec2(floor(q.x / slab.x * 1.3), (at.y > 0.0 ? row + 1.0 : row) + 5.9));
    edge      += slab * step(vec2(0.5, 0.6), vec2(near, side));

    float width = max(gap, mpp);
    float crack = (1.0 - smoothstep(width * 0.35, width, min(edge.x, edge.y))) * gap / width;
    vec2 lean   = sign(at) * (1.0 - smoothstep(vec2(0.0), vec2(shoulder), edge)) * slope;
    return vec4(lean, crack, scapeMottleHash(vec2(col, row) + 11.7));
  }
`

const joint = ({ slab, gap, shoulder, slope }: JointSet): string =>
  `scapeJoint(q, vec2(${f(slab[0])}, ${f(slab[1])}), ${f(gap)}, ${f(shoulder)}, ${f(slope)}, mpp) * smoothstep(${f(JOINT_PIXELS[0])}, ${f(JOINT_PIXELS[1])}, ${f(slab[1])} / mpp)`

/** The fragment: needs `scapeAltitude`, the massif's noise, the soil's `grain` and its keep, `uDetailStrength`, `normal` and `vScapeGround`. */
export const BEDROCK_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  // The ground laid out flat, for the rock and the heath: read straight down,
  // everything on a bank is smeared along its fall line, and these banks are the
  // steepest ground there is.
  vec3 scapeFace   = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec2 scapeLay    = vScapeGround - scapeFace.xz * (scapeAltitude - uBedrockSea) * ${f(ROCK_LAY)};
  vec2 scapeFoot   = fwidth(scapeLay);
  float scapePixel = max(max(scapeFoot.x, scapeFoot.y), 1e-3);

  {
    float hi    = max(vColor.r, max(vColor.g, vColor.b));
    float lo    = min(vColor.r, min(vColor.g, vColor.b));
    float share = (1.0 - smoothstep(${f(ROCK_CHROMA[0])}, ${f(ROCK_CHROMA[1])}, (hi - lo) / (hi + 0.02)))
                * step(vColor.a, 1.0) * smoothstep(0.0, 0.25, uDetailStrength);

    if (share > 0.01) {
      vec2 lay    = scapeLay;
      float mpp   = scapePixel;
      vec3 broad  = scapeNoised(lay * 0.21 + 5.3);
      vec3 fine   = scapeNoised(lay * 0.93 - 2.7);
      vec3 chip   = scapeNoised(lay * 3.7 + 1.9) * smoothstep(2.0, 5.0, 0.27 / mpp);
      float speck = (grain - 0.5) * scapeGrainKeep;
      float rag   = 0.6 * broad.x + 0.4 * fine.x;
      float rock  = smoothstep(0.38, 0.62, share + rag * ${f(ROCK_FRAY)} * 4.0 * share * (1.0 - share) + (share - 0.5) * 0.2);
      float over  = scapeAltitude - uBedrockSea + 0.28 * rag;
      float dry   = smoothstep(1.0, 2.0, over);
      vec3 c      = diffuseColor.rgb;

      // Bent a little off the straight, and dipping: a joint is a plane, so up a
      // bank it crosses the face rather than running on as seen from above.
      const mat2 strike = mat2(${f(Math.cos(ROCK_STRIKE))}, ${f(-Math.sin(ROCK_STRIKE))}, ${f(Math.sin(ROCK_STRIKE))}, ${f(Math.cos(ROCK_STRIKE))});
      vec2 q      = strike * lay + broad.yz * 0.22 + vec2(0.3, 0.6) * scapeAltitude;
      vec4 large  = ${joint(JOINTS[0])};
      vec4 small  = ${joint(JOINTS[1])};
      vec2 lean   = (large.xy + small.xy) * strike;
      float crack = max(large.z, small.z * 0.7);
      float band  = scapeNoised(q * vec2(0.09, 0.9)).x * 0.6 + scapeNoised(q * vec2(0.3, 3.4)).x * 0.4 * smoothstep(2.0, 6.0, 0.3 / mpp);

      // Its own albedo, not the soil's: the grit, moss and sward above were laid on
      // what they took for ground.
      vec3 stone  = vColor.rgb * (1.0 + 0.7 * speck + 0.42 * chip.x + 0.26 * fine.x) * (1.0 + 0.34 * band + 0.3 * (large.w - 0.5) + 0.16 * (small.w - 0.5)) * mix(vec3(1.0), vec3(1.07, 0.99, 0.93), 0.5 + 0.5 * band);

      // The zones of the shore, each broken by its own patches.
      float black  = 1.0 - smoothstep(${f(LICHEN_ZONES.black[0])}, ${f(LICHEN_ZONES.black[1])}, over);
      float orange = smoothstep(${f(LICHEN_ZONES.orange[0])}, ${f(LICHEN_ZONES.orange[0] + 0.4)}, over) * (1.0 - smoothstep(${f(LICHEN_ZONES.orange[1] - 0.9)}, ${f(LICHEN_ZONES.orange[1])}, over)) * smoothstep(0.2, 0.6, fine.x - 0.3 * broad.x + 0.3 * chip.x);
      float grey   = smoothstep(${f(LICHEN_ZONES.grey[0])}, ${f(LICHEN_ZONES.grey[1])}, over) * smoothstep(-0.3, 0.3, rag + 0.5 * chip.x);
      stone *= 1.0 + ${f(SCOUR_PALE)} * (1.0 - smoothstep(1.6, 3.2, over));
      stone = mix(stone, stone * ${vec3(GREY_CRUST)}, grey);
      stone = mix(stone, stone * ${vec3(ORANGE_CRUST)}, orange * 0.7);
      stone = mix(stone, stone * ${vec3(BLACK_CRUST)}, black);
      stone = mix(stone * (1.0 - 0.72 * crack), ${vec3(JOINT_TURF)}, large.z * dry * smoothstep(-0.25, 0.25, rag + 0.4 * chip.x));

      float pool = smoothstep(0.3, 0.42, broad.x) * smoothstep(0.955, 0.985, vScapeFace.x) * smoothstep(0.5, 0.8, over) * (1.0 - smoothstep(1.6, 2.1, over));
      stone = mix(stone, ${vec3(POOL_BODY)}, pool);

      // What is left between the rocks above the spray is turf, not grey paint.
      vec3 soil = mix(c, c * vec3(0.55, 0.72, 0.3), share * dry);
      diffuseColor.rgb = mix(soil, stone, rock);

      // And its own relief: the soil's was read straight down, and runs in the smear.
      lean  += broad.yz * 0.1 + fine.yz * 0.12 + chip.yz * 0.13;
      normal = normalize(mix(normal, nonPerturbedNormal, rock * mix(0.75, 1.0, pool)) + mat3(viewMatrix) * vec3(lean.x, 0.0, lean.y) * rock * (1.0 - pool));
      roughnessFactor = mix(roughnessFactor, mix(mix(0.84, 0.5, black), 0.06, pool), rock);
    }
  }
#endif
`
