import { smoothstep } from 'threejs-scene'
import { WATER_ABSORPTION } from './water-body.ts'
import { MAX_DEPTH } from './shore-mask.ts'


/**
 * The floor of the shallows: what lies on the bottom, the surface that bends
 * it, and the light the waves focus onto it.
 *
 * The bed used to be one colour — the strand's sand, wetted, under a measured
 * column of water — so every bank at a close zoom was an opaque grey-green
 * plate, and the only thing on it was the caustic: three summed sines whose
 * zero set was one ellipse repeated in rows, a tiled lattice laid over the
 * plate. Real shallow water off a northern coast is a window onto a floor:
 * sand combed into ripples that lie along the shore, darker beds of wrack and
 * cobble, all of it wobbling through the surface and laced with a net of light
 * whose cells are never the same twice.
 *
 * **One lens, three readers.** The surface's slow warp (`floorLens`) bends the
 * view of the bed, bends the net, and is what makes the net move — so a
 * filament and the ripple it lies on swim together, which is the one thing
 * that tells a bottom seen through water from a texture painted under it.
 *
 * **The net is cellular, not periodic.** One cell a lattice square, its point
 * orbiting by its own hash (a voronoi of jittered points); the light is the
 * edge between two cells, `F2 − F1`, where neighbouring lenses cross. Two
 * octaves, the second hiding first as the frame widens. A lens moves light,
 * it does not make it: the net *redistributes* the bed's irradiance (bright
 * filaments, dimmer cells, a mean near one), so the shallows do not brighten
 * as a whole when it comes on.
 *
 * **The bed is the place's.** The ripples lie across the seaward bearing the
 * shore mask already carries (wave-formed sand crests parallel to the shore),
 * wrack and cobble take the deeper patches of a smooth field, and shingle
 * lies along the waterline. Every term keyed on the depth and the bearing the
 * lake already fetched — no texture, no tap.
 */

/**
 * Metres of water the net reaches through: where the sun's green, down to the
 * bed and back, is down to a tenth.
 *
 * It was an authored 2.8 m (`water.causticDepth`). The water's own absorption
 * says 2.74 — the same coastal water that tints the shelf (`water-body.ts`),
 * so a peatier sea would carry the net less far with no second knob.
 */
export const CAUSTIC_REACH = Math.log(10) / (2 * WATER_ABSORPTION[1])

/**
 * Metres between the cells of the net — the length of the short wind waves
 * that do the focusing. A fact about water, not about the frame; the net
 * hides rather than shrinks once a cell no longer covers a pixel. It was a
 * config leaf (`water.causticScale`) nobody had a reason to turn.
 */
export const CAUSTIC_CELL = 1.9

/** Metres between the crests of the wave-formed sand ripples. */
export const SAND_RIPPLE = 0.72

/**
 * The bed's own tones, as multipliers on the wetted strand: the ripple's lee
 * in shade and its stoss lit, the wrack's olive-brown and the shingle's grey.
 */
const WRACK_TONE   = [ 0.42, 0.44, 0.26 ] as const
const SHINGLE_TONE = [ 0.62, 0.64, 0.66 ] as const

/** What the open sea leaves of the strand's sand, and what settles in a lee: grey rock, and pale sand. */
const ROCK_TONE = [ 0.72, 0.74, 0.74 ] as const
const SAND_TONE = [ 1.24, 1.2, 1.1 ] as const

/** The shelter (the shelter map's mean over all bearings) at which a bed is all rock, and all sand. */
export const BED_LEE = [ 0.25, 0.6 ] as const

const vec3 = (rgb: readonly number[]): string => `vec3(${rgb.map(c => c.toFixed(3)).join(', ')})`

export const WATER_FLOOR_GLSL = /* glsl */`
  uniform float uCaustics;
  uniform float uCausticPhase;

  vec2 floorHash (vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.xx + p.yz) * p.zy);
  }

  float floorNoise (vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(floorHash(i).x, floorHash(i + vec2(1.0, 0.0)).x, u.x),
      mix(floorHash(i + vec2(0.0, 1.0)).x, floorHash(i + vec2(1.0, 1.0)).x, u.x),
      u.y
    );
  }

  /** The surface's slow bend, in metres of displacement per metre of depth. */
  vec2 floorLens (vec2 ground, float phase) {
    vec2 q = ground * ${(2 * Math.PI / CAUSTIC_CELL / 2.3).toFixed(4)};
    return vec2(
      sin(q.y * 0.9 + phase * 0.7) + sin(q.x * 1.7 - q.y * 0.6 + phase * 1.13),
      sin(q.x * 0.8 - phase * 0.6) + sin(q.y * 1.5 + q.x * 0.7 - phase * 0.91)
    ) * 0.09;
  }

  /** One sheet of the net: the edge between jittered cells, F2 − F1. */
  float causticCells (vec2 q, float phase) {
    vec2 cell = floor(q);
    vec2 f    = q - cell;
    float f1  = 8.0;
    float f2  = 8.0;

    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j));
        vec2 h = floorHash(cell + o);
        vec2 p = o + 0.5 + 0.4 * sin(phase * (0.6 + 0.5 * h) + 6.2832 * h) - f;
        float d = dot(p, p);

        f2 = min(f2, max(d, f1));
        f1 = min(f1, d);
      }

    float edge = sqrt(f2) - sqrt(f1);
    return exp(-edge * 9.0);
  }

  /**
   * The net, as a multiplier on the bed's light: near one on average, bright
   * along the filaments and dim in the cells.
   */
  float scapeCausticGain (vec2 ground, vec2 lens, float depth, float ice) {
    if (uCaustics <= 0.001 || depth >= ${(CAUSTIC_REACH / MAX_DEPTH).toFixed(4)})
      return 1.0;

    vec2 q = (ground + lens * 6.0) * ${(1 / CAUSTIC_CELL).toFixed(4)};
    float footprint = 0.5 * (fwidth(q.x) + fwidth(q.y));
    float legible   = 1.0 - smoothstep(0.06, 0.2, footprint);

    if (legible <= 0.001)
      return 1.0;

    float fine = 1.0 - smoothstep(0.03, 0.09, footprint);
    float net  = causticCells(q, uCausticPhase);

    if (fine > 0.001)
      net = mix(net, 0.5 * (net + causticCells(q * 2.17 + 5.3, -uCausticPhase * 1.3)), fine);

    // The lip: nothing on the last few centimetres, where the plane fades
    // against the sand and a filament would read as light on dry ground.
    float reach = smoothstep(0.0, 0.02, depth) * smoothstep(${(CAUSTIC_REACH / MAX_DEPTH).toFixed(4)}, 0.0, depth);

    return mix(1.0, 0.45 + 3.4 * net, uCaustics * reach * legible * (1.0 - ice));
  }

  /**
   * What lies on the bottom, as a multiplier on the wetted strand.
   * \`seaward\` is the shore mask's bearing: the sand's crests lie across it.
   * \`lee\` is how enclosed the water is, whatever the wind is doing today: the
   * sea washes an open shelf to rock and weed, and lets its sand fall in a sound.
   */
  vec3 scapeSeabed (vec2 ground, vec2 seaward, float depth, float lee) {
    // Metres a pixel: each octave hides into its mean before it aliases.
    float metres = max(fwidth(ground.x), fwidth(ground.y));
    float near   = 1.0 - smoothstep(0.25, 0.8, metres);
    float drift  = floorNoise(ground * 0.16) * 0.65 + floorNoise(ground * 0.53 + 3.7) * 0.35;
    drift = mix(0.5, drift, near);

    // The beds a shelf carries, tens of metres across: kelp and wrack on rock
    // in the deeper drifts, sand between. These are what read from the air —
    // the turquoise ring round every island broken by dark weed.
    float bed = floorNoise(ground * 0.022 + 11.0) * 0.6 + floorNoise(ground * 0.075 - 4.0) * 0.4;
    bed += (floorNoise(ground * 0.31 + 9.0) - 0.5) * 0.22 * (1.0 - smoothstep(0.6, 2.0, metres));
    float washed = 1.0 - smoothstep(${BED_LEE.map(v => v.toFixed(2)).join(', ')}, lee);

    // Wave-formed ripples, crests along the shore, wandering with the patch.
    vec2 across  = length(seaward) > 0.01 ? normalize(seaward) : vec2(0.6, 0.8);
    float phase  = dot(ground, across) * ${(2 * Math.PI / SAND_RIPPLE).toFixed(4)} + drift * 9.0;
    float stoss  = sin(phase) + 0.35 * sin(phase * 2.0 + 1.1);
    float rippleKeep = 1.0 - smoothstep(0.35, 1.1, fwidth(phase));
    vec3 tone = vec3(1.0 + 0.3 * stoss * rippleKeep);

    // Wrack and cobble take the deeper drifts; the shingle lies at the lip.
    float wrack   = max(
      smoothstep(0.42, 0.58, drift + depth * 0.6) * near,
      smoothstep(0.54, 0.6, bed + depth * 0.2 + (washed - 0.5) * 0.26)
    );
    float shingle = smoothstep(0.08, 0.0, depth) * smoothstep(0.35, 0.6, floorNoise(ground * 2.1));
    tone *= mix(${vec3(SAND_TONE)}, ${vec3(ROCK_TONE)}, washed);
    tone = mix(tone, ${vec3(WRACK_TONE)} * (0.8 + 0.4 * mix(0.5, floorNoise(ground * 1.7), near)), wrack);
    return mix(tone, ${vec3(SHINGLE_TONE)}, shingle);
  }
`

/**
 * The bed, bent by the lens, toned and lit by the net, under the column of
 * water — in place of the plate the body used to be. The ice and the white
 * water still cover it afterwards, which is what they do to a floor.
 */
export const WATER_FLOOR_FRAGMENT = /* glsl */`
  vec2 floorBend  = floorLens(vWaterGround, uCausticPhase);
  vec2 floorSeen  = vWaterGround + floorBend * waterDepth * ${MAX_DEPTH.toFixed(2)};
  vec3 floorTone  = scapeSeabed(floorSeen, shore.gb * 2.0 - 1.0, waterDepth, shelter.r)
    * mix(1.0, scapeCausticGain(floorSeen, floorBend, waterDepth, iceCover), scapeKeyPass);
  diffuseColor.rgb = scapeWaterBody(waterDepth, floorTone);
`

/**
 * Radians the net advances per metre of wind travel — a rate, so it rides
 * `wind.travel` and stops in a still.
 */
export const CAUSTIC_RATE = 0.61

/**
 * Sine of the sun's elevation at which the net is fully drawn (about twenty
 * degrees): a lower sun enters at a slant too long for a crest to focus it.
 */
const CAUSTIC_NOON = 0.34

/** How much of the net a downpour takes away: rain craters are no lens. */
const CAUSTIC_RAIN = 0.72

/**
 * How brightly the net is drawn, for a sun and a rainfall.
 *
 * @param caustics `water.caustics` — the authored strength, and the switch.
 * @param height Sine of the sun's elevation, as `sunHeight` returns it.
 * @param fall How hard it is coming down, 0..1.
 */
export function causticStrength (caustics: number, height: number, fall: number): number {
  if (caustics <= 0)
    return 0

  return caustics *
    smoothstep(0, CAUSTIC_NOON, height) *
    (1 - CAUSTIC_RAIN * Math.min(1, Math.max(0, fall)))
}
