import { smoothstep } from 'threejs-scene'
import { MAX_DEPTH } from './shore-mask.ts'


/**
 * Where the winter shuts the water, as one answer two things read.
 *
 * Its own file rather than a chunk of `water.ts`, for the reason
 * `water-caps.ts` is its own file — and then for a second reason that file does
 * not have. The freeze is no longer only a shader effect. The sheet the lake
 * paints on itself decides where the *pack* stands: `landscape/packice.ts` puts
 * geometry on the water, and the one thing it must never do is stand a floe on
 * open sea.
 *
 * So the ice front is written once, here, in two forms of the same arithmetic —
 * {@link WATER_ICE_GLSL} for the surface and {@link iceCover} for the survey —
 * and the pair is what makes "the pack stops where the sheet stops" a fact
 * about the data rather than two numbers somebody keeps in step by hand. The
 * test beside this file holds them to it at the thresholds that matter.
 *
 * `water.ts` keeps the uniforms, because the uniforms are the lake's.
 */

/**
 * The floe field, on the cpu.
 *
 * The same three sines the chunk below carries, to the digit. Not a noise
 * lookup and not an approximation of one: a survey that agreed with the shader
 * to within a few per cent would put a plate of ice on water the surface draws
 * as open, at the one place — the edge of the pack — where the eye is looking.
 */
export function floeField (x: number, z: number, scale: number): number {
  const qx = x * scale
  const qz = z * scale

  return 0.5 + 0.34 * Math.sin(qx * 0.0545 + qz * 0.029) +
    0.26 * Math.sin(qz * 0.0788 - qx * 0.035) +
    0.16 * Math.sin((qx - qz) * 0.1394)
}

/**
 * How much of the authored pattern's world the scape is using.
 *
 * `terrain.size / archipelago.worldSize`, and it is the uniform's own
 * expression rather than a second opinion about it — see `uFloeScale` in
 * `water.ts`. Carried as a function so a caller with a config in hand cannot
 * get the ratio upside down.
 */
export function floeScale (terrainSize: number, worldSize: number): number {
  return worldSize > 0 ? terrainSize / worldSize : 1
}

/** Metres of water, as the shore mask's depth channel reads it: 0..1. */
export function depthUnit (metres: number): number {
  return Math.min(1, Math.max(0, metres / MAX_DEPTH))
}

/**
 * How much ice is lying on the water at a point, 0..1.
 *
 * The mirror of `scapeIce`, and the reason both are in this file. Depth is the
 * whole physics of it: a bank a foot deep gives its heat up in a week and a
 * sound five metres deep takes the season, so the freeze starts at the
 * shoreline and walks outward as the year deepens rather than arriving
 * everywhere at once.
 *
 * Monotone in `freeze` and nowhere else — which is what lets
 * {@link freezeToClose} run a bisection over it rather than a search.
 *
 * @param depth Water over the bed, 0..1, through {@link depthUnit}. The tide
 *   goes in here on the shader side; the survey asks about mean water, because
 *   a pack that reshuffled itself twice a day is not a survey.
 */
export function iceCover (
  x:      number,
  z:      number,
  depth:  number,
  freeze: number,
  reach:  number,
  broken: number,
  scale:  number,
): number {
  const shelter = 1 - reach * smoothstep(0, 0.55, depth)
  const local   = freeze * shelter * 1.7 + (floeField(x, z, scale) - 0.5) * broken

  return smoothstep(0.45, 0.85, local)
}

/**
 * The week of the winter at which the sheet over a point reaches a cover.
 *
 * Returned as a freeze, 0..1, because that is the quantity the year publishes
 * and the quantity every consumer of this already holds — and `Infinity` where
 * even a fully committed winter never gets there, which is the pack's own
 * refusal. Water too deep and too broken for the sheet to close is water no
 * floe stands on, at any week, and there is no flag anywhere saying so.
 *
 * Bisected rather than solved. `smoothstep` is invertible and the shelter term
 * is not the interesting part; twenty-four halvings land inside a ten-thousandth
 * of a year, which is finer than the season clock is ever sampled at, and the
 * whole search runs once at build.
 */
export function freezeToClose (
  x:      number,
  z:      number,
  depth:  number,
  cover:  number,
  reach:  number,
  broken: number,
  scale:  number,
): number {
  const at = (freeze: number): number => iceCover(x, z, depth, freeze, reach, broken, scale)

  if (at(1) < cover)
    return Infinity

  if (at(0) >= cover)
    return 0

  let low  = 0
  let high = 1

  for (let step = 0; step < 24; step += 1) {
    const mid = (low + high) * 0.5

    if (at(mid) >= cover)
      high = mid
    else
      low = mid
  }

  return high
}

/**
 * The freeze, shared verbatim by both stages of the lake's program.
 *
 * The vertex stage needs it to stop displacing water that has stopped moving
 * and the fragment stage needs it to paint what is lying there instead; two
 * approximations of the same ice front would show up as a swell running under a
 * shelf that is not rising with it.
 *
 * The 1.7 is what lets a fully committed winter push past the upper threshold
 * in the shallows while the middle is still open. `uFloeScale` grows the
 * authored 196-metre pattern with the inhabited world; without
 * it the old lobes repeat 2.65 times more often across the archipelago and read
 * as wallpaper instead of fractured coastal ice.
 *
 * Three sines rather than a noise fetch, because the vertex stage would
 * otherwise exceed the cheap tier's texture budget.
 */
export const WATER_ICE_GLSL = /* glsl */`
  uniform float uFreeze;
  uniform float uIceReach;
  uniform float uIceBreak;
  uniform float uFloeScale;

  float scapeFloe (vec2 p) {
    vec2 q = p * uFloeScale;
    return 0.5 + 0.34 * sin(q.x * 0.0545 + q.y * 0.029) +
      0.26 * sin(q.y * 0.0788 - q.x * 0.035) +
      0.16 * sin((q.x - q.y) * 0.1394);
  }

  float scapeIce (vec2 ground, float depth) {
    float shelter = 1.0 - uIceReach * smoothstep(0.0, 0.55, depth);
    float local   = uFreeze * shelter * 1.7 + (scapeFloe(ground) - 0.5) * uIceBreak;

    return smoothstep(0.45, 0.85, local);
  }
`

/** Metres across a wide frame's floe and the brash between them. */
export const FLOE_CELLS = [ 58, 17 ] as const

/** Metres in from its edge a floe's pressure ridge runs. */
export const FLOE_RIDGE = 3.4

/** Metres of a plate's side the eye sees at this camera's pitch: half a metre of freeboard, looked at from above. */
export const FLOE_FREEBOARD = 0.75

/** Metres a floe's drowned foot shows past its edge: nine tenths of the ice is under water. */
export const FLOE_FOOT = 1.6

/** The most of the open sound drift ice covers: wind and tide keep leads open where the water is deep. */
export const DRIFT_COVER = 0.62

/** The share of a place the floes cover, 0..1, for the front's cover and the depth unit there: shut fast at the bank, drift ice off it. */
export function floeShare (cover: number, depth: number): number {
  return cover * (1 + (DRIFT_COVER - 1) * smoothstep(0.35, 0.9, depth))
}

/**
 * The sheet, broken into floes. Fragment only.
 *
 * The front above is a smooth field, and painted as one it was a blurred grey
 * veil in diamonds: three sines, from the archipelago. Ice breaks. The field
 * is read here as a *concentration*, and a floe of a voronoi stands where its
 * own number is under it, so an edge is plates with black water between them
 * and shore-fast ice is one sheet with hairline leads. The survey still reads
 * the smooth front, which is where the pack may stand.
 *
 * x the ice, 0..1; y the snow lying on this floe, 0..1; z its ridged rim. The
 * plate was painted level with the sea and outlined with a white line. It is a
 * thing with a thickness: `floeLean` tips the normal over the ridge and the
 * drifts, so the sun lights one side of a floe and leaves the other,
 * `floeWall` is its side toward the eye, and
 * `floeFoot` is the ice under the water beside it.
 */
export const WATER_FLOES_GLSL = /* glsl */`
  vec3 scapeFloeHash (vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }

  // x metres to the nearest lead, y the floe's own number, zw which way that lead lies.
  vec4 scapeFloeCell (vec2 ground, float cell) {
    vec2 p     = ground / cell;
    vec2 base  = floor(p);
    float near = 8.0;
    float next = 8.0;
    float own  = 0.0;
    vec2 here  = vec2(0.0);
    vec2 there = vec2(0.0);
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 at   = base + vec2(float(i), float(j));
        vec3 rand = scapeFloeHash(at);
        vec2 seat = at + 0.1 + 0.8 * rand.xy;
        float d   = distance(p, seat);
        if (d < near) {
          next  = near;
          there = here;
          near  = d;
          here  = seat;
          own   = rand.z;
        }
        else if (d < next) {
          next  = d;
          there = seat;
        }
      }
    return vec4((next - near) * 0.5 * cell, own, normalize(there - here + 1e-5));
  }

  // What the ice leaves the rest of the lake: its relief for the normal, its
  // side toward the eye, and its foot under the water.
  vec2 floeLean  = vec2(0.0);
  float floeWall = 0.0;
  float floeFoot = 0.0;

  /**
   * One size of plate: x how much of it is here, y its ridged rim. Where two
   * plates grind, the rim piles up in lengths: a steep outer face and a drift
   * of snow behind it.
   */
  vec2 scapePlate (vec4 cell, float share, float lead, float soft, float ridge, float piled) {
    float stand = smoothstep(cell.y - 0.02, cell.y + 0.02, share);
    float plate = smoothstep(lead, lead + soft, cell.x) * stand;
    float into  = cell.x - lead;
    float t     = clamp(into / ridge, 0.0, 1.0);
    float slope = piled * (t < 0.3 ? -1.1 : 0.6 * (1.0 - t)) * step(1e-3, t);

    // The side of the plate, where its edge is turned to the eye.
    vec2 eye    = normalize(vec2(viewMatrix[0][2], viewMatrix[2][2]) + 1e-5);
    float side  = ${FLOE_FREEBOARD.toFixed(2)} * max(dot(cell.zw, eye), 0.0);
    float wall  = plate * (1.0 - smoothstep(side, side + soft, into)) * smoothstep(0.05, 0.4, side);

    floeLean = mix(floeLean, cell.zw * slope, plate);
    floeWall = mix(floeWall, wall, plate);
    floeFoot = max(floeFoot, stand * smoothstep(-${FLOE_FOOT.toFixed(1)}, 0.0, into) * smoothstep(0.3, 1.0, lead)) * (1.0 - plate);
    return vec2(plate, plate * (1.0 - t) * piled);
  }

  vec3 scapeFloes (vec2 ground, float depth, float cover) {
    if (cover <= 0.004)
      return vec3(0.0);

    float share = cover * mix(1.0, ${DRIFT_COVER.toFixed(2)}, smoothstep(0.35, 0.9, depth));
    float soft  = 0.12 + scapeFrameMetres() * 0.0014;

    // A floe's outline is broken, at two sizes, and not cut with a compass.
    vec3 chewed = texture2D(uWaveMap, ground * 0.0061).rgb - 0.45;
    vec3 gnawed = texture2D(uWaveMap, ground.yx * 0.031).rgb - 0.45;
    vec2 chew   = chewed.gb * 26.0 + gnawed.gb * 7.0;
    vec4 sheet  = scapeFloeCell(ground + chew, ${FLOE_CELLS[0].toFixed(1)});
    vec4 brash  = scapeFloeCell(ground + chew * 0.4, ${FLOE_CELLS[1].toFixed(1)});
    float lead  = mix(3.2, 0.12, smoothstep(0.55, 1.0, share));
    float piled = 0.4 + 0.8 * smoothstep(-0.12, 0.1, gnawed.r);

    vec2 small  = scapePlate(brash, share * 0.8, lead * 0.4, soft, ${(FLOE_RIDGE / 2).toFixed(1)}, piled * 0.8);
    vec2 big    = scapePlate(sheet, share, lead, soft, ${FLOE_RIDGE.toFixed(1)}, piled);

    // The wind's drifts over the level.
    floeLean   += (texture2D(uWaveMap, ground * vec2(0.021, 0.034)).gb * 2.0 - 1.0) * 0.45;

    return vec3(max(big.x, small.x), big.x > small.x ? 0.72 + 0.28 * fract(sheet.y * 7.3) : 0.45 + 0.4 * brash.y, max(big.y, small.y));
  }
`
