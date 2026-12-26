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
 * **Where a crest stands** is the depth's business. A wave in shallow water runs
 * at `sqrt(g d)`, so it slows as it comes in and its inshore end waits for its
 * offshore one: crests turn until they lie along the contours. So the phase of
 * the train is a function of the depth alone, which is the one thing the shore
 * mask already holds, and the lines follow every bay and round every skerry
 * with no distance field ({@link surfTrain}).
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

/** Crests per metre of depth out on the shelf, where a metre is some fifty across: a line every dozen metres. */
const SURF_OUTER = 4.2

/** Radians the wave train advances per metre of `wind.travel`: a rate, so a still holds it. */
export const SURGE_RATE = 0.22

/** The breakers' own clock, in turns of the surge's: the windrows drift, a breaker runs. */
const SURF_RUN = 5

/** The foam a breaker leaves, averaged over one crest spacing: what a frame that cannot hold the lines draws. */
export const SURF_MEAN = 0.2

/** Metres a tile of the lace covers, coarse and fine; the map has five cells to a tile. */
const LACE_TILES = [ 13, 4.7 ] as const

/** Crests between the waterline and `metres` of water: the bed's two slopes (`shelf.ts`), one after the other. */
export function surfTrain (metres: number): number {
  return SURF_INNER / SHELF_FOOT * Math.min(metres, SHELF_FOOT) + SURF_OUTER * Math.max(0, metres - SHELF_FOOT)
}

/** How white a breaker of `age` 0..1 of a crest spacing is: a roller, then what it leaves. */
export function surfFoam (age: number): number {
  return 0.75 * Math.exp(-age * 11) + 0.4 * Math.exp(-age * 3.4)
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
 * The surf reads the shore fetch the lake has made, and the lace's one read
 * only where there is surf.
 */
export const WATER_SURF_GLSL = /* glsl */`
  uniform vec2 uSwell;
  uniform float uSurf;
  uniform float uSurfDepth;
  uniform float uSurfExposure;
  uniform float uSurgePhase;

  /** How white the breaking is here, 0..1. */
  float scapeSurf (vec2 ground, vec4 shore, float depth) {
    float metres = depth * ${MAX_DEPTH.toFixed(2)};
    float train  = ${(SURF_INNER / SHELF_FOOT).toFixed(4)} * min(metres, ${SHELF_FOOT.toFixed(2)}) + ${SURF_OUTER.toFixed(2)} * max(metres - ${SHELF_FOOT.toFixed(2)}, 0.0)
      + 0.7 * floorNoise(ground * 0.023) + uSurgePhase * ${(SURF_RUN / (Math.PI * 2)).toFixed(5)};
    float width  = fwidth(train);

    if (uSurf <= 0.001 || depth <= 0.0 || depth > uSurfDepth * 1.35)
      return 0.0;

    // The swell bends round a headland, so a coast side-on to it still takes
    // half of it and only a back turned square to it lies in its lee.
    vec2 seaward   = shore.gb * 2.0 - 1.0;
    float facing   = 0.5 - 0.5 * dot(seaward, uSwell);
    float exposure = mix(1.0, facing, uSurfExposure);

    float crest  = floor(train);
    float age    = train - crest;
    float height = smoothstep(0.25, 0.75, floorNoise(ground * 0.034 + mod(crest, 64.0) * 7.31));
    float trips  = uSurfDepth * exposure * mix(0.3, 1.35, height);
    float broken = smoothstep(trips, trips * 0.7, depth);

    float front = smoothstep(0.0, max(width, 0.02), age);
    float foam  = front * (0.75 * exp(-age * 11.0) + 0.4 * exp(-age * 3.4));
    foam = mix(foam, ${SURF_MEAN.toFixed(2)}, smoothstep(0.3, 0.8, width)) * broken;

    // The wash: what every waterline has, lee or not.
    foam = max(foam, 0.5 * smoothstep(0.03, 0.006, depth) * mix(0.5, 1.0, exposure));

    // Nothing on the last centimetre, where the plane fades into the sand.
    return min(scapeLace(ground, foam) * uSurf, 1.0) * smoothstep(0.0, 0.006, depth);
  }
`
