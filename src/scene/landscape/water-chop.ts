import { repeatKeepGlsl } from '../frame.ts'
import { SWELL_GRAVITY } from './swell.ts'


/**
 * The wind sea: waves at every distance.
 *
 * Between the seventy-metre swell and the ripple there was nothing. The phone's
 * lake had no ripple normal at all, so an island frame showed the sound as a
 * smooth gradient with foam painted on it, and the desktop's was one 34 m tile
 * of noise, which has no crests and runs no particular way.
 *
 * A wind sea is short-crested waves of every length up to the one its fetch has
 * had time to raise, running within some thirty degrees of the wind, steep in
 * front and long in the trough. So this is a **window of octaves that follows
 * the frame**, as the ground's breakup is (`props/breakup.ts`): the three
 * shortest lengths a frame resolves, two crossing trains to each, every one
 * fixed to the world and moving at its own deep-water speed `sqrt(g / k)`.
 * Past {@link CHOP_FETCH} a length carries less and less slope, since no wind
 * here has the room to raise it, and what is under the pixel is the glint's
 * variance (`water-gleam.ts`).
 *
 * One function for every tier, in place of the desktop's four-read ripple and
 * the phone's nothing. Three reads of the lake's own fractal map, which bend
 * the crests and gather them into groups; no uniform, no texture, no knob.
 */

/** The shortest wave a frame draws, as waves across its width: about eight pixels of a phone's. */
export const CHOP_WAVES = 95

/** The shortest and the longest waves a wind raises here, metres. */
export const CHOP_SPAN = [ 0.6, 32 ] as const

/** The wavelength, metres, at which a wave's steepness has fallen to half: the fetch of a sound. */
export const CHOP_FETCH = 9

/** Half the angle between a length's two trains, radians. */
const CHOP_FAN = 0.44

/** How far the map bends a crest, radians of phase, and the wavelengths a tile of it covers. */
const CHOP_BEND = 11
const CHOP_TILE = 19

/** Waves across a frame over which the last of it goes to its mean. */
const CHOP_REPEATS = [ 110, 260 ] as const

export interface ChopWindow {

  /** The shortest wave, metres; each of the two after it is twice the last. */
  length: number

  /** What the three carry, shortest first: they sum to two before the fetch. */
  weights: readonly [number, number, number]
}

/** The steepness a wave of this length keeps, 0..1. */
export function chopSteepness (length: number): number {
  return 1 / (1 + (length / CHOP_FETCH) ** 2)
}

/** The waves a frame this many metres wide draws. The glsl's twin. */
export function chopWindow (frame: number): ChopWindow {
  const lod  = Math.log2(Math.min(CHOP_SPAN[1] / 4, Math.max(CHOP_SPAN[0], frame / CHOP_WAVES)))
  const rung = Math.floor(lod)
  const t    = lod - rung

  return { length: 2 ** rung, weights: [ 1 - t, 1, t ]}
}

/** The slope along the run of a wave at `phase`: a long trough and a sharp crest, level on average. */
export function chopSlope (phase: number): number {
  return Math.cos(phase) * Math.exp(Math.sin(phase) - 1)
}

const f = (value: number): string => Number.isInteger(value) ? value.toFixed(1) : String(value)

/** `vec2 scapeChop(ground)`: the wind sea's slope, east and south. Needs `uSwell`, `uWaveMap`, `uWaveTime` and the frame. */
export const WATER_CHOP_GLSL = /* glsl */`
  vec2 scapeChop (vec2 ground) {
    float frame = scapeFrameMetres();
    float keep  = ${repeatKeepGlsl(`frame * ${f(4 / CHOP_SPAN[1])}`, CHOP_REPEATS)};
    vec2 slope  = vec2(0.0);

    if (keep <= 0.0)
      return slope;

    float lod   = log2(clamp(frame * ${(1 / CHOP_WAVES).toFixed(6)}, ${f(CHOP_SPAN[0])}, ${f(CHOP_SPAN[1] / 4)}));
    float rung  = floor(lod);
    float t     = lod - rung;
    vec3 weight = vec3(1.0 - t, 1.0, t);
    vec2 side   = vec2(-uSwell.y, uSwell.x);

    for (int i = 0; i < 3; i++) {
      float turn   = rung + float(i);
      float metres = exp2(turn);
      float k      = 6.28318 / metres;
      float clock  = sqrt(${f(SWELL_GRAVITY)} * k) * uWaveTime;
      vec3 field   = texture2D(uWaveMap, ground / (metres * ${f(CHOP_TILE)}) + turn * vec2(0.37, 0.61)).rgb;
      float bend   = (field.r - 0.42) * ${f(CHOP_BEND)};
      float fan    = ${f(CHOP_FAN)} + 0.09 * sin(turn * 2.4);
      vec2 left    = uSwell * cos(fan) + side * sin(fan);
      vec2 right   = uSwell * cos(fan * 0.6) - side * sin(fan * 0.6);
      vec2 phase   = vec2(dot(ground, left), dot(ground, right) * 1.17) * k + vec2(bend, 1.7 - bend) - clock * vec2(1.0, 1.08);
      vec2 rise    = cos(phase) * exp(sin(phase) - 1.0);
      vec2 group   = clamp(1.0 + (field.gb * 2.0 - 1.0) * 1.6, 0.15, 2.0);
      float steep  = metres * ${(1 / CHOP_FETCH).toFixed(5)};

      slope += (left * rise.x * group.x + right * rise.y * group.y) * weight[i] / (1.0 + steep * steep);
    }

    return slope * keep;
  }
`
