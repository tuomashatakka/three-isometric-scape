import { smoothstep } from 'threejs-scene'
import { WAVE_RELIEF } from '../textures/normals.ts'


/**
 * The winter on the water: where it shuts, and what the ice there is.
 *
 * Its own file rather than a chunk of `water.ts`, for the reason
 * `water-caps.ts` is. `water.ts` keeps the uniforms, because they are the
 * lake's. The front is one field both stages read, and the ice is all shading:
 * a pack of four hundred rafted meshes used to lie on top of it, and from every
 * zoom that could see them they were boxes on a sheet of paper.
 */

/**
 * The freeze, shared verbatim by both stages of the lake's program.
 *
 * The vertex stage needs it to stop displacing water that has stopped moving
 * and the fragment stage needs it to paint what is lying there instead; two
 * approximations of the same ice front would show up as a swell running under a
 * shelf that is not rising with it.
 *
 * Depth is the physics: a bank a foot deep gives its heat up in a week and a
 * sound takes the season, so the freeze starts at the shore and walks out. The
 * 1.7 is what lets a fully committed winter push past the upper threshold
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
export const FLOE_CELLS = [ 74, 19 ] as const

/** How far, in cells, a floe's own size pushes its edge out: a pack is a few great floes and many small ones, never a tiling. */
export const FLOE_SPREAD = 0.42

/** Metres in from its edge a floe's pressure ridge runs. */
export const FLOE_RIDGE = 3.4

/** Metres of a plate's side the eye sees at this camera's pitch: half a metre of freeboard, looked at from above. */
export const FLOE_FREEBOARD = 0.75

/** Metres a floe's drowned foot shows past its edge: nine tenths of the ice is under water. */
export const FLOE_FOOT = 1.6

/** The most of the open sound drift ice covers: wind and tide keep leads open where the water is deep. */
export const DRIFT_COVER = 0.62

/** The shares of ice between which a lead stays open water, and has skinned over with young ice. */
export const YOUNG_SHARE = [ 0.62, 0.95 ] as const

/** The snow on the ice comes in drifts this many frame widths across, held between these metres. */
export const ICE_DRIFT      = 0.5
export const ICE_DRIFT_SPAN = [ 16, 900 ] as const

/** The slope a drift on the ice leans by, and how far its hollow darkens and goes blue. */
export const ICE_DRIFT_SLOPE = 1.5
export const ICE_DRIFT_TONE  = 0.48

/** Metres a ridge thrown up across a floe is wide, and the tile of the field whose contour it runs along. */
export const PRESSURE_WIDTH = 2.6
export const PRESSURE_TILE  = 164

/** Height a metre, per unit of slope the wave map stores for that tile (`WAVE_RELIEF`, over its 256 texels). */
const PRESSURE_GRADE = 256 / (WAVE_RELIEF * PRESSURE_TILE)

/** The share of a place the floes cover, 0..1, for the front's cover and the depth unit there: shut fast at the bank, drift ice off it. */
export function floeShare (cover: number, depth: number): number {
  return cover * (1 + (DRIFT_COVER - 1) * smoothstep(0.35, 0.9, depth))
}

/** How far a lead has skinned over with young ice, 0..1, for the share of ice round it. */
export function youngIce (share: number): number {
  return smoothstep(YOUNG_SHARE[0], YOUNG_SHARE[1], share)
}

/**
 * The sheet, broken into floes. Fragment only.
 *
 * The front above is a smooth field. It is read here as a *concentration*, and a
 * floe of a voronoi stands where its own number is under it, so an edge is
 * plates with black water between them and shore-fast ice is one sheet.
 *
 * What makes it ice and not paving is that no two pieces are the same:
 *
 * - **size.** The voronoi is weighted ({@link FLOE_SPREAD}), so a great floe
 *   crowds its neighbours into slivers, and the outline is chewed at three sizes.
 * - **age.** A floe is white with a winter's snow or grey with a week's, and a
 *   lead between close floes has skinned over (`floeYoung`): dark, thin and
 *   level. A sound is three tones from above, and it was one.
 * - **the wind.** The snow on it lies in drifts that follow the frame, in the
 *   normal and in the tone, as they do on the land beside it (`snowpack.ts`).
 * - **pressure.** Ridges cross the sheet along a contour of the field that
 *   chews its edges. Dividing the field by its own slope makes one width of all
 *   of them, and it is a read the outline already made.
 *
 * x the ice, 0..1; y the snow lying on it, 0..1; z its ridges. `floeLean` tips
 * the normal, `floeTone` is the drifts' shade, `floeWall` is a plate's side toward the eye, and `floeFoot` is the
 * ice under the water beside it.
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
        float d   = distance(p, seat) - ${FLOE_SPREAD.toFixed(2)} * fract(rand.z * 7.3);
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
  // side toward the eye, its foot under the water, and the thin ice in the leads.
  vec2 floeLean   = vec2(0.0);
  float floeWall  = 0.0;
  float floeFoot  = 0.0;
  float floeYoung = 0.0;
  vec3 floeTone   = vec3(1.0);

  /**
   * One size of plate: x how much of it is here, y its ridged rim. Where two
   * plates grind, the rim piles up in lengths: a steep outer face and a drift
   * of snow behind it.
   */
  vec2 scapePlate (vec4 cell, float share, float lead, float soft, float ridge, float piled) {
    float stand = smoothstep(cell.y - 0.02, cell.y + 0.02, share);
    // A crack finer than a pixel darkens it by its share of it, and no more.
    float plate = mix(1.0, smoothstep(lead, lead + soft, cell.x), min(1.0, 2.0 * lead / soft)) * stand;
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

  // The snow's drifts at one rung of the frame: xy the slope, z the height, -1..1.
  vec3 scapeIceDrift (vec2 ground, float tile, vec2 along) {
    vec2 across = vec2(-along.y, along.x);
    vec3 field  = texture2D(uWaveMap, vec2(dot(ground, along) * 0.3, dot(ground, across)) / tile).rgb * 2.0 - 1.0;
    return vec3(along * field.g * 0.3 + across * field.b, field.r);
  }

  vec3 scapeFloes (vec2 ground, float depth, float cover) {
    if (cover <= 0.004)
      return vec3(0.0);

    float share = cover * mix(1.0, ${DRIFT_COVER.toFixed(2)}, smoothstep(0.35, 0.9, depth));
    float frame = scapeFrameMetres();
    float soft  = 0.12 + frame * 0.0014;

    // A floe's outline is broken, at three sizes, and not cut with a compass.
    vec3 chewed = texture2D(uWaveMap, ground * ${(1 / PRESSURE_TILE).toFixed(5)}).rgb;
    vec3 gnawed = texture2D(uWaveMap, ground.yx * 0.031).rgb;
    // By the height and not the slope: a slope turns every few texels, and folds a crack into a worm.
    vec2 chew   = (chewed.r - 0.5) * vec2(46.0, -34.0) + (gnawed.r - 0.5) * vec2(-9.0, 12.0) + (gnawed.gb - 0.5) * 1.2;
    vec4 sheet  = scapeFloeCell(ground + chew, ${FLOE_CELLS[0].toFixed(1)});
    vec4 brash  = scapeFloeCell(ground + chew * 0.5, ${FLOE_CELLS[1].toFixed(1)});
    float lead  = mix(3.2, 0.12, smoothstep(0.55, 1.0, share));
    float piled = 0.4 + 0.8 * smoothstep(0.33, 0.55, gnawed.r);

    vec2 small  = scapePlate(brash, share * 0.8, lead * 0.4, soft, ${(FLOE_RIDGE / 2).toFixed(1)}, piled * 0.8);
    vec2 big    = scapePlate(sheet, share, lead, soft, ${FLOE_RIDGE.toFixed(1)}, piled);
    float plate = max(big.x, small.x);

    // How much winter each piece has lying on it. The fast ice at the bank is the oldest.
    float age   = big.x > small.x ? fract(sheet.y * 13.7) : 0.55 * fract(brash.y * 13.7);
    float snow  = mix(smoothstep(0.08, 0.5, age), 1.0, smoothstep(0.7, 1.0, share));

    // The wind's drifts over the level, at the two rungs either side of this frame's own.
    float lod   = log2(clamp(frame * ${ICE_DRIFT.toFixed(2)}, ${ICE_DRIFT_SPAN[0].toFixed(1)}, ${ICE_DRIFT_SPAN[1].toFixed(1)}));
    float rung  = floor(lod);
    vec3 drift  = mix(
      scapeIceDrift(ground, exp2(rung), vec2(0.83, 0.56)),
      scapeIceDrift(ground, exp2(rung + 1.0), vec2(0.66, 0.75)),
      lod - rung);
    floeLean   += drift.xy * ${ICE_DRIFT_SLOPE.toFixed(2)} * snow;
    floeTone   += min(drift.z, 0.0) * snow * vec3(${(ICE_DRIFT_TONE * 1.3).toFixed(3)}, ${ICE_DRIFT_TONE.toFixed(3)}, ${(ICE_DRIFT_TONE * 0.6).toFixed(3)});
    snow        = clamp(snow + drift.z * 0.45, 0.0, 1.0);

    // Pressure ridges: metres from the contour, and the slope up to its crest.
    vec2 fall   = (0.5 - chewed.gb) * 2.0;
    float off   = (chewed.r - 0.5) / max(length(fall) * ${PRESSURE_GRADE.toFixed(4)}, 0.004);
    float wide  = max(${PRESSURE_WIDTH.toFixed(1)}, soft);
    float crest = (1.0 - smoothstep(0.0, wide, abs(off))) * smoothstep(0.42, 0.55, gnawed.r) * plate * ${PRESSURE_WIDTH.toFixed(1)} / wide;
    floeLean   += normalize(fall + 1e-5) * sign(off) * crest * 1.3;

    // Between close floes the lead has skinned over, in patches.
    floeYoung   = smoothstep(${YOUNG_SHARE[0].toFixed(2)}, ${YOUNG_SHARE[1].toFixed(2)}, share + (gnawed.r - 0.5) * 0.5) * (1.0 - plate);

    return vec3(max(plate, 0.8 * floeYoung), snow, max(max(big.y, small.y), crest));
  }
`
