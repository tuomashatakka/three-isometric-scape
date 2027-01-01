import { Color } from 'three'
import type { IUniform } from 'three'
import { FRAME_GLSL } from '../frame.ts'
import { SNOW_BAND, SNOW_WANDER, WANDER_ACROSS, WANDER_ALONG } from '../landscape/drift.ts'
import type { SeasonState } from '../season.ts'
import { TRAIL_SNOW } from '../trail.ts'


/**
 * The year on a surface: what is green withers, and the snow lies.
 *
 * The snow used to be a colour. A share of white was mixed into whatever the
 * ground was, so at the authored winter a seventh of the turf still showed
 * through everywhere, every hummock kept its dark crown, and the shading under
 * it was the grass's own. It is a **pack** now, with a depth:
 *
 * - **it covers.** The depth is compared with what it has to fill. Past
 *   {@link PACK_COVER} of a full winter the ground is under it and the albedo
 *   is snow's; short of that the crowns come through first ({@link PACK_CROWN}),
 *   so a thaw is patches and not a tint.
 * - **it levels.** The relief drawn under it goes with the cover
 *   ({@link PACK_LEVEL}): a snowed roof has no shingles and a field no sward.
 * - **the wind works it.** Long low drifts lying along the wind, steeper on the
 *   lee, in two octaves that follow the frame the way the breakup's do, so a
 *   snowfield has a surface at every zoom. The hollows are a little darker, as
 *   they see less sky. Terrain only: a roof is too small to drift.
 * - **it glitters.** A grain a pixel or two across that happens to face halfway
 *   between the sun and the eye throws the whole sun. It rides the direct
 *   specular, so a shadow and a cloud put it out.
 *
 * No texture, no pass, no program: two value noises on snowed terrain and one
 * hash, behind a branch no other season takes.
 */

/** A number, as glsl reads it: always with a point. */
const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/** The depths, of a full winter's 1, at which the pack starts to hide the ground and has hidden it. */
export const PACK_COVER = [ 0.06, 0.5 ] as const

/** How much of that depth a hummock's crown stands above. */
export const PACK_CROWN = 0.3

/** The share of the ground's own relief a full pack levels. */
export const PACK_LEVEL = 0.88

/** The finest drift a frame draws, as cells across its width, and the sizes drifts come in, metres. */
export const DRIFT_CELLS = 70
export const DRIFT_SPAN  = [ 0.7, 28 ] as const

/** How much longer a drift is along the wind than across it. */
export const DRIFT_STRETCH = 2.6

/** The slope a drift leans the snow by, and how far its hollow darkens. */
export const DRIFT_SLOPE = 0.62
export const DRIFT_TONE  = 0.2

/** Glints: cells across the frame, the share of cells that hold one, and its strength in suns. */
export const GLINT_CELLS    = 520
export const GLINT_SHARE    = 0.012
export const GLINT_STRENGTH = 1.6

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** How much of the ground a pack of this depth hides, 0..1, where the ground's crown stands `crown` proud. The glsl's twin. */
export function packCover (depth: number, crown = 0): number {
  const t = clamp01((depth - PACK_CROWN * crown - PACK_COVER[0]) / (PACK_COVER[1] - PACK_COVER[0]))

  return t * t * (3 - 2 * t)
}

export const YEAR_PARS_FRAGMENT = /* glsl */`
${FRAME_GLSL}
  uniform vec3 uYearTint;
  uniform float uYearTintAmount;
  uniform vec3 uYearSnow;

  // The snow: its depth, the height it starts at, and that line's swing with the sun and with the wind.
  uniform vec4 uYearLie;
`

/** The drifts and the glints, for the ground programs. After the noises they read. */
export const SNOWPACK_PARS_FRAGMENT = /* glsl */`
  float scapeGlint = 0.0;

#ifdef USE_COLOR_ALPHA
  // A drift's height, -1..1, and its slope over the ground. The wind's bearing is the sward's uniform.
  vec3 scapeDrift () {
    float lod  = log2(clamp(scapeFrameMetres() * ${f(1 / DRIFT_CELLS)}, ${f(DRIFT_SPAN[0])}, ${f(DRIFT_SPAN[1] / 2)}));
    float rung = floor(lod);
    float t    = lod - rung;
    vec3 sum   = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float cell   = exp2(rung + float(i));
      float weight = i == 0 ? 1.0 - t : (i == 1 ? 1.0 : t);
      float turn   = 0.22 * sin((rung + float(i)) * 2.4);
      vec2 along   = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * uDriftDir;
      vec2 across  = vec2(-along.y, along.x);
      vec2 p       = vec2(dot(vScapeGround, along) * ${f(1 / DRIFT_STRETCH)}, dot(vScapeGround, across)) / cell;
      vec3 n       = scapeNoised(p + (rung + float(i)) * vec2(5.3, -8.7));
      sum += weight * vec3(n.x, along * n.y * ${f(1 / DRIFT_STRETCH)} + across * n.z);
    }
    return sum * 0.5;
  }
#endif
`

/** After the lights: a glint is the sun's own light off one grain. */
export const GLINT_FRAGMENT = /* glsl */`
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directSpecular += directionalLights[0].color * scapeKeyPass * scapeGlint;
  #endif
`

const PACK_GROUND = /* glsl */`
  if (scapeSnow > 0.004) {
    normal = normalize(mix(normal, nonPerturbedNormal, scapeSnow * ${f(PACK_LEVEL)}));
  #ifdef USE_COLOR_ALPHA
    vec3 drift = scapeDrift();
    float worked = scapeSnow * smoothstep(0.0, 0.25, uDetailStrength);
    normal     = normalize(normal - mat3(viewMatrix) * (vec3(drift.y, 0.0, drift.z) * ${f(DRIFT_SLOPE)} * (1.0 - scapeTrod) * worked + vec3(scapeTrodLean.x, 0.0, scapeTrodLean.y) * scapeSnow));
    scapeWhite *= 1.0 + min(drift.x, 0.0) * worked * vec3(${f(DRIFT_TONE * 1.3)}, ${f(DRIFT_TONE)}, ${f(DRIFT_TONE * 0.6)});
  #endif
  #if NUM_DIR_LIGHTS > 0
    vec2 grain  = floor(vScapeGround * ${f(GLINT_CELLS)} / min(scapeFrameMetres(), 120.0));
    float lucky = step(${f(1 - GLINT_SHARE)}, scapeMottleHash(grain));
    scapeGlint  = ${f(GLINT_STRENGTH)} * lucky * scapeSnow * scapeMottleHash(grain + 19.7)
      * max(dot(normal, directionalLights[0].direction), 0.0) * (1.0 - smoothstep(60.0, 120.0, scapeFrameMetres()));
  #endif
  }
`

export interface YearSurface {

  /** Glsl, 0..1: how much of the surface snow can settle on. */
  lie: string

  /** Whether it is the ground's program, which carries the face varying (`vScapeFace`) and the noises. */
  ground: boolean

  /** Whether it carries the ground's detail, and so the noises the pack is drawn with. */
  detail: boolean
}

/**
 * The year, applied to a surface.
 *
 * Two materials carry the entire scape, so the withering weighs itself by how
 * far the albedo leans green (grass, leaves, moss and heather do; paint, stone
 * and sand do not) and by how light that green is, which separates a birch
 * that goes gold from a spruce that stays black-green.
 *
 * The snow starts at a height, off the beach the sea keeps warm. The line
 * wanders, and it comes down the shaded side and the lee: the line moves
 * rather than the cover thinning, because a thaw eats a snowfield from the
 * bottom and the wind never laid any on the face it crosses. Its shape is
 * `landscape/drift.ts`'s, so the cover a survey measures is the one drawn.
 * Foliage has no aspect to read and stands on ground that does.
 */
export function yearFragment ({ lie, ground, detail }: YearSurface): string {
  return /* glsl */`
  float scapeGreen = clamp(
    (diffuseColor.g * 2.0 - diffuseColor.r - diffuseColor.b) / (diffuseColor.g + 0.05),
    0.0,
    1.0
  ) * smoothstep(0.045, 0.16, diffuseColor.g);

  diffuseColor.rgb = mix(diffuseColor.rgb, uYearTint, uYearTintAmount * scapeGreen);

  float scapeWander = sin(vScapeGround.x * ${f(WANDER_ALONG)}) * cos(vScapeGround.y * ${f(WANDER_ACROSS)});
  float scapeLine   = uYearLie.y${ground ? ' - uYearLie.z * vScapeFace.y - uYearLie.w * vScapeFace.z' : ''};
  float scapeLies   = smoothstep(scapeLine, scapeLine + ${f(SNOW_BAND)}, scapeAltitude + scapeWander * ${f(SNOW_WANDER)});
  float scapeDepth  = uYearLie.x * scapeLies;
  #ifdef SCAPE_HUMMOCK
    scapeDepth -= ${f(PACK_CROWN)} * scapeCrown;
  #endif
  #ifdef SCAPE_TRAIL
    scapeDepth -= ${f(TRAIL_SNOW)} * scapeTrod;
  #endif
  float scapeSnow = smoothstep(${f(PACK_COVER[0])}, ${f(PACK_COVER[1])}, scapeDepth) * (${lie});
  vec3 scapeWhite = uYearSnow;
${detail ? PACK_GROUND : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, scapeWhite, scapeSnow);

  // A drift is packed by the wind that built it, so the lee is the smoother.
  roughnessFactor = mix(roughnessFactor, ${ground ? 'mix(0.78, 0.56, clamp(vScapeFace.z, 0.0, 1.0))' : '0.78'}, scapeSnow);
`
}

export interface YearUniforms {
  uniforms: Record<string, IUniform>
  update(year: SeasonState, swing: { sun: number, wind: number }): void
}

/** The year's uniforms, one record for every program: the grass is never in a different week from its ground. */
export function createYearUniforms (): YearUniforms {
  const uniforms = {
    uYearTint:       { value: new Color() },
    uYearTintAmount: { value: 0 },
    uYearSnow:       { value: new Color() },
    uYearLie:        { value: [ 0, 0, 0, 0 ]},
  }

  return {
    uniforms,

    update (year, swing) {
      const lie = uniforms.uYearLie.value

      uniforms.uYearTint.value.copy(year.tint)
      uniforms.uYearSnow.value.copy(year.snowColor)
      uniforms.uYearTintAmount.value = year.tintAmount
      lie[0]                         = year.snow
      lie[1]                         = year.snowLine
      lie[2]                         = swing.sun
      lie[3]                         = swing.wind
    },
  }
}

// perf: off the snow one compare; on snowed terrain three value noises and two
// hashes. Three uniforms fewer than the tint it replaced.
