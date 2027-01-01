import { repeatKeepGlsl } from '../frame.ts'


const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/**
 * The margin: the uncropped strip at the foot of everything that stands.
 *
 * A real farmyard is not one trodden sheet from wall to wall. Hooves, boots and
 * wheels keep the middle bare, and they cannot reach the foot of a fence, the
 * angle of a wall, the lee of a boulder or the eaves of a byre — so a strip of
 * rank grass, docks and nettles runs along every one of them, and the turf
 * there stands longer and darker than the grazed sward round it. It is one of
 * the first things a photograph of a croft shows and one of the first a model
 * of one forgets: every post in the `near` yard stood straight out of bare
 * earth.
 *
 * The scape already knows where things stand. The contact shade
 * (`contact.ts`) bins every caster near the frame — each fence span and dyke
 * course as a capsule, each stone as a sphere, each building as a block — and
 * the margin asks the same slots one more question: how far, on the level, is
 * the nearest footprint (`scapeNearest`)? Every post, rail, wall, cairn, stack
 * and byre on every island, from the map every scape program already declares.
 * No prop opts in and no new uniform, texture or program is added. (The sky
 * bake's 1.5 m texels were tried first: a fence is thinner than a texel and
 * never lands in its heights.)
 *
 * What the margin does is keyed on the albedo, as every ground term is:
 *
 * - on **bare** ground (`scapeBare`) it lays a rank green over the soil, with a
 *   ragged edge — so the sward term after it combs strands and tufts into the
 *   strip, and the gravel after it finds less bare ground to pave
 * - on **turf** it is rank: darker and greener, the lee grass the sheep leave
 *
 * Not on a tread (`trail.ts`): a path's own paving would grow a strip round every
 * stone of it. Placed before the gravel and the sward in the ground program, and before the
 * season, so snow lies over it as it lies over everything else.
 */

/** The strip's width, metres from a footprint, before the ragged edge. */
export const MARGIN_WIDTH = 0.75

/** How far the edge noise moves the strip's edge, metres. */
export const MARGIN_RAG = 0.3

/**
 * The lee grass, as a tint on the soil's own lightness: a rank green at about
 * the earth's luminance, so the strip reads by its hue under any light and the
 * sward term after it (keyed on greenness, `LEAF_KEY`) combs it into blades.
 */
export const MARGIN_GRASS = [ 0.55, 1.4, 0.32 ] as const

/** How much a turf margin darkens and greens. */
export const MARGIN_RANK = 0.26

/** Metres over the still water where the margin begins and is full: nothing grows in the swash. */
export const MARGIN_SHORE = [ 0.8, 1.8 ] as const

/** Repeats of the 0.5 m edge noise over the frame at which the margin fades out. */
export const MARGIN_REPEATS = [ 90, 200 ] as const

/** The margin's weight at `distance` metres from a footprint, for an edge noise in −1..1 — the glsl's arithmetic. */
export function marginWeight (distance: number, rag: number): number {
  const t = Math.min(1, Math.max(0, 1 - (distance - MARGIN_RAG * rag) / MARGIN_WIDTH))

  return t * t * (3 - 2 * t)
}

/**
 * The term, on the terrain's variant, after the hummocks and before the gravel
 * and the sward. Needs `scapeFlat`, `uDetailStrength`, `vScapeGround`,
 * `scapeBare`, `uSwashLevel`, the contact's `scapeNearest` and the hummock's `scapeOctave` in
 * scope.
 */
export const MARGIN_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  {
    float keep = ${repeatKeepGlsl('scapeFrameMetres() * 2.0', MARGIN_REPEATS)} * scapeFlat * uDetailStrength;
    if (keep > 0.01) {
      vec2 g    = vScapeGround;
      float rag = scapeOctave(g * 2.0 + vec2(13.0, 77.0)).x + 0.5 * scapeOctave(g * 5.3 + vec2(-4.0, 29.0)).x;
      float alt = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz) - uSwashLevel;
      float m   = smoothstep(0.0, 1.0, 1.0 - (scapeNearest(g) - ${f(MARGIN_RAG)} * rag) * ${f(Number((1 / MARGIN_WIDTH).toFixed(4)))})
                * smoothstep(${f(MARGIN_SHORE[0])}, ${f(MARGIN_SHORE[1])}, alt) * keep * (1.0 - scapeTrod);
      if (m > 0.01) {
        vec3 c         = diffuseColor.rgb;
        float bare     = smoothstep(0.06, 0.4, scapeBare(c));
        float tone     = 0.8 + 0.4 * scapeOctave(g * 1.1 + vec2(50.0, 3.0)).x;
        vec3 lee       = dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(${MARGIN_GRASS.map(f).join(', ')}) * tone;
        vec3 rank      = c * vec3(${f(1 - MARGIN_RANK)}, ${f(Number((1 - MARGIN_RANK * 0.55).toFixed(3)))}, ${f(Number((1 - MARGIN_RANK * 1.2).toFixed(3)))});
        diffuseColor.rgb = mix(c, mix(rank, lee, bare), m);
        roughnessFactor  = mix(roughnessFactor, max(roughnessFactor, 0.9), m);
      }
    }
  }
#endif
`

// perf: on the ground program only, in frames narrow enough to show a 0.5 m
// edge (a uniform branch — the wide frames skip it): one walk of the contact
// cell's slots the program already declares, and three octaves of noise.
