import { smoothstep } from 'threejs-scene'
import { MAX_DEPTH } from './shore-mask.ts'
import { SHELF_FOOT } from './shelf.ts'
import { breakerDepth } from './swell.ts'


/**
 * The surf: lines of breaking water that lie along the bank.
 *
 * It was a band. Everything shallower than the breaker depth was a share white,
 * and since the islands stand on wide shelves that was a hundred metres of milk
 * round every rock: the grey sheen that lay over the sound in every wide frame.
 * A surf zone from the air is dark water with a few white lines on it.
 *
 * **Where a crest stands** is the swell's business until it feels the bed, and
 * then the depth's. A wave in shallow water runs
 * at `sqrt(g d)`, so it slows as it comes in and its inshore end waits for its
 * offshore one: crests turn until they lie along the contours. So the phase of
 * the train is the swell's own run plus a function of the depth, which the shore
 * mask already holds ({@link surfTrain}): lines across the wind out on the bank
 * that swing into every bay, with no distance field.
 *
 * **What stands up** is a wave: a dark face the eye sees into, then the roller,
 * then a long back ({@link surfSlope}). It stands before it breaks and between
 * the places where it has, so the white is a part of a crest and not a comma.
 *
 * **How white it is** is its age: a roller at the front, then lace that the
 * water behind it tears open and lets go of.
 *
 * **Which crests break** is their height. Each is higher in some places than in
 * others, so the outer lines are short lengths and the inner ones join up, and
 * a coast with its back to the swell breaks later and smaller.
 */

/** Crests between the waterline and the shelf's foot, where the bed drops a metre in ten. */
const SURF_INNER = 1.3

/** Crests per metre of depth out on the shelf, where a metre is some fifty across: a line every score of metres. */
const SURF_OUTER = 2.6

/**
 * Metres between the crests the swell brings with it, before the bed has turned
 * them. The phase was the depth's alone, so every skerry wore concentric rings:
 * a wave that has not yet felt the bank still lies across its own run, and only
 * the shallows bend it to the contour.
 */
const SURF_RUN_LENGTH = 24

/** How far a coast with its back to the swell is spared the break, 0..1: what is left has bent round the headland. */
export const SURF_LEE = 0.8

/** The slopes of a shoaling wave: its face, toward the bank, and the long back behind it. */
export const SURF_FACE = 0.42
export const SURF_BACK = 0.2

/** The share of a crest spacing the face takes, ahead of the roller. */
export const SURF_FRONT = 0.2

/** Radians the wave train advances per metre of `wind.travel`: a rate, so a still holds it. */
export const SURGE_RATE = 0.22

/** The breakers' own clock, in turns of the surge's: the windrows drift, a breaker runs. */
const SURF_RUN = 5

/** The foam a breaker leaves, averaged over one crest spacing: what a frame that cannot hold the lines draws. */
export const SURF_MEAN = 0.2

/** Metres a tile of the lace covers, coarse and fine; the map has five cells to a tile. */
const LACE_TILES = [ 13, 4.7 ] as const

/**
 * Metres a tile of the wide tear covers. The lace is under the pixel from two
 * hundred metres of view, and a crest it had let go of printed as one even
 * stroke with round ends: a white worm. This one still holds at the archipelago.
 */
const TEAR_TILE = 61

/** How much of a crest's length is torn open where only the wide tear shows. */
const TEAR_REACH = 0.85

/**
 * What a wave has left when it reaches the bank, as a share of the depth its
 * biggest sets break in: the ordinary set, and how rare the big one is. Every
 * second wave used to break at the depth the biggest one does, a hundred metres
 * out on these shelves, and the shore itself had nothing left to break on it:
 * white commas adrift round a bare island.
 */
export const SURF_SETS = [ 0.2, 0.42, 0.6 ] as const

/**
 * How far the wash reaches, as metres of water past the shelf's foot: on a coast
 * with its back to the swell, and at its longest on one that faces it.
 *
 * The bank drops to the foot inside two texels of the mask and the shelf then
 * falls a few centimetres in ten metres, so the first centimetres past the foot
 * are the apron the last wave runs over. Measured from the waterline, the wash
 * was a metre wide on the bank and no frame drew it.
 */
export const WASH_REACH = [ -0.35, 0.34 ] as const

/**
 * How much narrower a crest that has barely broken is than one in full break: a
 * crest starts to spill at a point and the white runs out both ways from it, so
 * each length is thick in the middle and drawn to a point at its ends.
 */
export const SURF_TAPER = 2.5

/** Crests between the waterline and `metres` of water: the bed's two slopes (`shelf.ts`), one after the other. */
export function surfTrain (metres: number): number {
  return SURF_INNER / SHELF_FOOT * Math.min(metres, SHELF_FOOT) + SURF_OUTER * Math.max(0, metres - SHELF_FOOT)
}

/**
 * How white a breaker of `age` 0..1 of a crest spacing is, `broken` 0..1 of the
 * way into its break: a roller, then what it leaves, both narrower the less it
 * has broken ({@link SURF_TAPER}).
 */
export function surfFoam (age: number, broken = 1): number {
  const worn = age * (1 + SURF_TAPER * (1 - broken))

  return broken * (0.75 * Math.exp(-worn * 11) + 0.4 * Math.exp(-worn * 3.4))
}

/**
 * The slope of the water, toward the sea, at `age` 0..1 of a crest spacing out
 * from a roller: down the long back behind it, level, then up the steep face of
 * the next one. The light finds the wave by it, broken or not.
 */
export function surfSlope (age: number): number {
  const t    = Math.max(0, (age - 1 + SURF_FRONT) / SURF_FRONT)
  const face = smoothstep(0, 0.6, t) * (1 - smoothstep(0.7, 1, t))

  return SURF_FACE * face - SURF_BACK * Math.max(0, 1 - age / 0.5)
}

type SurfWater = { waveHeight: number, state: number, swellShoal: number }

/** The depth the sea's own swell breaks in, as the mask stores depth. */
export function surfReach (water: SurfWater): number {
  return breakerDepth(water.waveHeight, water.state, water.swellShoal) / MAX_DEPTH
}

/**
 * Foam, torn: `share` of the water white, cut out of the fractal map. One law
 * for everything that breaks at a bank, the surf here and the race in
 * `roost.ts`: a soft-edged lace while the frame resolves it, and the plain
 * share once it does not, so the crossover is not a step in brightness.
 */
export const WATER_LACE_GLSL = /* glsl */`
  float scapeLace (vec2 ground, float share) {
    vec2 across = dFdx(vWaterGround);
    vec2 down   = dFdy(vWaterGround);
    float torn  = 0.55 * textureGrad(uWaveMap, ground * ${(1 / LACE_TILES[0]).toFixed(5)}, across * ${(1 / LACE_TILES[0]).toFixed(5)}, down * ${(1 / LACE_TILES[0]).toFixed(5)}).r
      + 0.45 * textureGrad(uWaveMap, ground.yx * ${(1 / LACE_TILES[1]).toFixed(5)}, across.yx * ${(1 / LACE_TILES[1]).toFixed(5)}, down.yx * ${(1 / LACE_TILES[1]).toFixed(5)}).r;
    float keep  = 1.0 - smoothstep(0.4, 1.6, length(across) + length(down));
    float cut   = mix(0.8, 0.3, sqrt(clamp(share, 0.0, 1.0)));
    return mix(share, smoothstep(cut - 0.04, cut + 0.14, torn) * min(1.0, share * 1.4 + 0.12), keep);
  }
`

/**
 * The surf reads the shore fetch the lake has made, and the lace's reads only
 * where there is surf. `surfLean` is the relief it leaves for the normal and
 * `surfFace` the front of the wave, where the eye looks into the water.
 */
export const WATER_SURF_GLSL = /* glsl */`
  uniform float uSurf;
  uniform float uSurfDepth;
  uniform float uSurgePhase;

  vec2 surfLean  = vec2(0.0);
  float surfFace = 0.0;

  /** How far a crest has come to breaking, for its own height along the coast: x standing up, y broken. */
  vec2 scapeTrip (vec2 ground, float crest, float reach, float depth) {
    float high  = 0.7 * floorNoise(ground * 0.034 + mod(crest, 64.0) * 7.31) + 0.3 * floorNoise(ground * 0.17 - mod(crest, 64.0) * 3.17);
    float set   = smoothstep(0.3, 0.9, high);
    float trips = reach * (${SURF_SETS[0].toFixed(2)} + ${SURF_SETS[1].toFixed(2)} * set + ${SURF_SETS[2].toFixed(2)} * set * set * set * set * set);
    return vec2(smoothstep(trips * 2.2, trips, depth), smoothstep(trips, trips * 0.75, depth));
  }

  /** How white the breaking is here, 0..1. */
  float scapeSurf (vec2 ground, vec4 shore, float depth) {
    float metres = depth * ${MAX_DEPTH.toFixed(2)};
    float train  = ${(SURF_INNER / SHELF_FOOT).toFixed(4)} * min(metres, ${SHELF_FOOT.toFixed(2)}) + ${SURF_OUTER.toFixed(2)} * max(metres - ${SHELF_FOOT.toFixed(2)}, 0.0)
      - dot(ground, uSwell) * ${(1 / SURF_RUN_LENGTH).toFixed(5)}
      + 0.9 * floorNoise(ground * 0.023) + uSurgePhase * ${(SURF_RUN / (Math.PI * 2)).toFixed(5)};
    float width  = fwidth(train);

    if (uSurf <= 0.001 || depth <= 0.0 || depth > uSurfDepth * 1.35)
      return 0.0;

    vec2 seaward   = shore.gb * 2.0 - 1.0;
    float facing   = smoothstep(0.1, 0.8, 0.5 - 0.5 * dot(seaward, uSwell));
    float exposure = mix(1.0, facing, ${SURF_LEE.toFixed(2)});
    float reach    = uSurfDepth * exposure;

    float crest = floor(train);
    float age   = train - crest;
    vec2 here   = scapeTrip(ground, crest, reach, depth);

    // surfFoam. A stroke narrower than the pixel is averaged over it, not widened to it.
    float worn  = max(age, width * 0.35) * (1.0 + ${SURF_TAPER.toFixed(1)} * (1.0 - here.y));
    float foam  = 0.75 * exp(-worn * 11.0) + 0.4 * exp(-worn * 3.4);
    float drawn = 1.0 - smoothstep(0.3, 0.8, width);
    foam = mix(${SURF_MEAN.toFixed(2)}, foam, drawn) * here.y;

    // Torn along its length, where the lace is too fine to show it.
    float torn = texture2D(uWaveMap, ground * ${(1 / TEAR_TILE).toFixed(5)}).r;
    float tear = mix(1.0, smoothstep(0.36, 0.62, torn), ${TEAR_REACH.toFixed(2)} * smoothstep(0.1, 0.5, fwidth(ground.x) + fwidth(ground.y)));
    foam *= tear;

    // The wave under the white (surfSlope): the face belongs to the next crest out.
    float face = clamp((age - ${(1 - SURF_FRONT).toFixed(2)}) * ${(1 / SURF_FRONT).toFixed(2)}, 0.0, 1.0);
    float lift = drawn * min(uSurf, 1.0) * smoothstep(0.02, 0.12, depth);
    if (face > 0.0) {
      vec2 next = scapeTrip(ground, crest + 1.0, reach, depth);
      foam  = max(foam, 0.75 * next.y * tear * drawn * smoothstep(1.0 - max(width * 2.0, 0.05), 1.0, age));
      face  = smoothstep(0.0, 0.6, face) * (1.0 - smoothstep(0.7, 1.0, face)) * next.x;
    }
    surfFace = face * lift;
    surfLean = normalize(seaward - uSwell * 0.5 + 1e-4) * lift
      * (${SURF_FACE.toFixed(2)} * face - ${SURF_BACK.toFixed(2)} * here.x * max(0.0, 1.0 - age * 2.0));

    // The wash: what every waterline has, lee or not.
    // Where the coast meets the swell it runs out over the shelf's first metres,
    // in lengths of its own, off mean water: the tide moves the bank, not the shelf.
    float runs  = floorNoise(ground * 0.07 + uSurgePhase * 0.15) * 0.6 + torn * 0.55;
    float lap   = mix(${WASH_REACH[0].toFixed(2)}, ${WASH_REACH[1].toFixed(2)}, smoothstep(0.1, 0.75, exposure) * smoothstep(0.2, 0.75, runs) * min(uSurf, 1.0));
    float apron = metres - uTide * ${MAX_DEPTH.toFixed(2)} - ${SHELF_FOOT.toFixed(2)};
    foam = max(foam, 0.9 * (1.0 - smoothstep(lap - 0.24, lap, apron)) * mix(0.55, 1.0, tear));
    foam = max(foam, 0.5 * smoothstep(0.03, 0.006, depth) * mix(0.5, 1.0, exposure));

    // Nothing on the last centimetre, where the plane fades into the sand.
    return min(scapeLace(ground, foam) * uSurf, 1.0) * smoothstep(0.0, 0.006, depth);
  }
`
