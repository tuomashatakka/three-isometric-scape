import { CARD_GREY } from './exposure.ts'

/**
 * What hides the sky is lit: the light between surfaces.
 *
 * The occlusion only ever took light away. A wall foot, a hollow and the shade
 * between two byres lost their share of the sky to whatever stands there and
 * got black in exchange, so in a sunlit yard the ground in a building's shadow
 * printed at 16 of 255 beside 110 in the sun — four stops, where a clear sky's
 * shade is under three. Two things were wrong, and neither was a strength:
 *
 * - **one wall was counted twice.** The bake (`sky-occlusion.ts`), the contact
 *   casters (`contact.ts`) and the seat are three *resolutions* of one
 *   question — how much of the sky is hidden here — and they were multiplied
 *   as if they were three obstacles. The deepest answer is the answer, so they
 *   meet in a `min`.
 * - **the hidden sky was black.** It is a neighbour: timber, stone, turf, lit by
 *   the same sky and, often, by the sun. {@link cavity} is the sky's light after
 *   every bounce inside the hollow, and {@link oppositeLit} the sun's off the
 *   faces across from this one.
 *
 * With the light accounted for, the sky's occlusion also stopped dimming the
 * *sun* (it took up to a third of it wherever sky was hidden): a sunbeam is
 * blocked or it is not, and the march, the casters and the shadow map say which.
 *
 * It rides the occlusion every solid program already evaluates: no uniform, no
 * texture, no pass, every tier.
 */

/** How much of a neighbour's reflectance is this surface's own kind: a stone among stones, a bough among boughs. The rest is the grey card, the mean of a place. */
export const NEIGHBOUR_KIN = 0.5

/** The reflectance of what stands round a surface of linear albedo `own`. */
export function neighbour (own: number): number {
  return CARD_GREY + (own - CARD_GREY) * NEIGHBOUR_KIN
}

/**
 * The share of the open sky's light at a point that sees `seen` of it among
 * neighbours of reflectance `albedo`. Light in a hollow leaves by the aperture
 * or lands on a wall and starts again, so the bounces are the geometric series
 * `seen · Σ (albedo (1 − seen))ⁿ`: black walls keep plain occlusion, white ones
 * (snow, limewash) lose almost nothing — why a snow hollow glows.
 */
export function cavity (seen: number, albedo: number): number {
  return seen / (1 - albedo * (1 - seen))
}

/** `oppositeLit`'s quadratic in the cosine: exact with the sun square on the faces opposite, side on and behind them. */
const LIT = [ 0.25, Math.PI / 8, Math.PI / 8 - 0.25 ] as const

/**
 * The mean sun on the upright faces an upright face looks at, over the sun's
 * level beam: `cosine` is the face's heading against the sun's, 1 where it is
 * turned straight *away* and so looks at sunlit walls, −1 where it faces the sun
 * and sees only their shaded backs. The integral over every heading opposite,
 * `((π − δ) cos δ + sin δ) / 4`, as a quadratic within 0.006 of it.
 */
export function oppositeLit (cosine: number): number {
  return LIT[0] + LIT[1] * cosine + LIT[2] * cosine * cosine
}

/** The mean sun on upright faces round a level point the sun reaches, over the sun's level beam: a half circle's mean cosine. */
export const LEVEL_LIT = 2 / Math.PI

const f = (value: number): string => value.toFixed(4)

/**
 * `vec3 scapeBetween(...)`: the sun's irradiance off the neighbours, before the
 * series. The sun enters a hollow by the aperture the sky does (`seen`) and
 * reaches this face from the hidden rest (`1 − seen`), so it is nothing in the
 * open and nothing in a sealed crack.
 */
export const INTERREFLECTION_GLSL = /* glsl */`
  float scapeOpposite (vec3 face, vec3 toSun, float sunlit) {
    float level   = length(face.xz);
    float heading = -dot(face.xz, toSun.xz) / max(level * length(toSun.xz), 1e-4);
    float upright = ${f(LIT[0])} + heading * (${f(LIT[1])} + ${f(LIT[2])} * heading);
    return length(toSun.xz) * step(0.0, toSun.y) * mix(${f(LEVEL_LIT)} * sunlit, upright, level);
  }
`

/**
 * Before the lights: which way the surface faces, and the ground in front of it,
 * which the hemisphere's floor is scaled by (`place-light.ts`). `SCAPE_SKY_AT`
 * is the world position the program supplies.
 */
export const FLOOR_FRAGMENT = /* glsl */`
  vec3 scapeSkyAt   = SCAPE_SKY_AT;
  vec3 scapeSkyFace = inverseTransformDirection(normal, viewMatrix);
  vec3 scapeOut     = scapeAhead(scapeSkyAt, scapeSkyFace);
  scapeFloor        = mix(vec3(1.0), scapeFloorHere(scapeOut), min(uSkyStrength, 1.0));
  #include <lights_physical_fragment>
`

/**
 * Where it lands in a standard material: after the lights are summed, where
 * three would apply an `aoMap`.
 *
 * The bake is read out in front of an upright face (`scapeAhead`). Read where
 * the face stands, half the neighbourhood it averages is the face's own
 * building, and the half of the sky a wall turns its back on is already gone
 * from the hemisphere's cosine: every wall stood in its own hollow and printed
 * near black.
 */
export const INTERREFLECTION_FRAGMENT = /* glsl */`
  #include <aomap_fragment>
  vec4 scapeSkyTap   = scapeSkyTexel(scapeSkyAt);
  float scapeSkySeen = scapeSky(scapeSkyAt, scapeSkyTexel(scapeOut));
  vec3 scapeToSun    = normalize(uSkySun - scapeSkyAt);
  vec2 scapeTouch    = mix(vec2(1.0), scapeContact(scapeSkyAt, scapeSkyFace, scapeToSun), min(uSkyStrength, 1.0));

  // Three resolutions of one question: the deepest answer, not the product.
  scapeSkySeen = min(scapeSkySeen, scapeTouch.x);
  #ifndef USE_COLOR_ALPHA
    scapeSkySeen = min(scapeSkySeen, scapeSeat(scapeSkyAt, scapeSkyFace, scapeSkyTap));
  #endif

  float scapeSunSeen = scapeSunLit(scapeSkyAt, scapeSkyFace) * scapeTouch.y;
  float scapeHidden  = 1.0 - scapeSkySeen;
  vec3 scapeKin      = mix(scapePlace(scapeSkyAt, 1.0).rgb, material.diffuseContribution, ${f(NEIGHBOUR_KIN)});
  vec3 scapeEchoes   = scapeSkySeen / (1.0 - scapeKin * scapeHidden);

  #if NUM_DIR_LIGHTS > 0
    reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseContribution) * directionalLights[0].color * scapeKeyPass
      * scapeKin * (scapeHidden * scapeOpposite(scapeSkyFace, scapeToSun, scapeSunSeen));
  #endif
  reflectedLight.indirectDiffuse  *= scapeEchoes;
  reflectedLight.indirectSpecular *= scapeSkySeen;
  reflectedLight.directDiffuse    *= scapeSunSeen;
  reflectedLight.directSpecular   *= scapeSunSeen;
`

// perf: ~25 scalar operations a fragment beside the occlusion's fetches; no
// uniform, no texture, no varying, no program, no draw.
