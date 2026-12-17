import { ShaderChunk } from 'three'
import { LEAF_KEY } from './sward.ts'

/**
 * Light in a canopy: the sward and every crown are a turbid layer, not a plate.
 *
 * Every leafy surface in the scape — the turf that fills the close frames, the
 * crowns that fill the woods, the reeds, the grass tufts — was shaded as a
 * lambert plate: its radiance went as the cosine of the sun on the mean
 * surface, it looked the same from every side, and the far side of a crown was
 * black. A field of grass is a volume of blades. Two measured behaviours of a
 * vegetation canopy follow from that, and both are what makes a photograph of
 * a pasture read as grass from a hundred metres up:
 *
 * - **Lommel–Seeliger, not Lambert.** Single scattering inside a turbid layer
 *   leaves at `μ0 / (μ0 + μ)` (μ0 the sun's cosine on the surface, μ the eye's),
 *   so a canopy is flatter to the light than a plate — a turf bank the sun
 *   grazes is not near black, a bank tipped toward the eye shows more of its
 *   shaded interior and is darker. Normalised to Lambert where the isometric
 *   eye and the sun stand at the same height over level ground
 *   ({@link CANOPY_REF}), so a level field at that hour keeps its albedo.
 * - **the hotspot.** Looking down-sun every blade hides its own shadow, and the
 *   field brightens round the antisolar point — Hapke's shadow-hiding term,
 *   `B0 / (1 + tan(g/2) / h)` over the phase angle `g`, normalised to one at a
 *   right-angle phase. It is the bright halo a pilot sees round the plane's
 *   shadow over a forest, and the reason a meadow is paler with the sun behind
 *   you than into it.
 *
 * The weight is keyed on what the albedo already is: the sward's greenness
 * (`LEAF_KEY`, and on the terrain its rough-ground share), so snow on a
 * pasture, the trodden yard, stone and timber keep lambert; foliage is
 * canopy outright. It replaces the lambert line in three's own physical
 * `RE_Direct`, so every light — the sun, the moon, a lamp — goes through it,
 * already shadowed, on every tier; no uniform, no varying, no texture.
 *
 * The crowns keep their light *through* the leaves on the far side
 * ({@link TRANSMIT_FRAGMENT}): the side of a spruce turned from the sun is lit
 * through the foliage, yellow-green, never the black cut-out a plate makes.
 */

/** The isometric eye's cosine over level ground: sin of its 35.26° pitch. */
export const CANOPY_EYE = 0.577

/** `μ0 + μ` at which the canopy is lambert: the eye's cosine and a sun at the same height. */
export const CANOPY_REF = 2 * CANOPY_EYE

/** The floor under `μ0 + μ`, so a grazing eye on a grazing slope does not divide by nothing. */
export const CANOPY_FLOOR = 0.4

/** Hapke's shadow-hiding amplitude and angular width for a grass canopy. */
export const HOTSPOT_AMPLITUDE = 0.6
export const HOTSPOT_WIDTH     = 0.2

/** The hiding term at a right-angle phase: the hotspot is one there. */
const HOTSPOT_REF = 1 + HOTSPOT_AMPLITUDE / (1 + 1 / HOTSPOT_WIDTH)

/** The share of the key light a crown passes to its far side, of what its near side reflects. */
export const FOLIAGE_TRANSMIT = 0.6

/** What chlorophyll does to the light it passes: red and green through, blue kept. */
export const TRANSMIT_FILTER = [ 1.12, 1, 0.5 ] as const

/** The transmitted share for a face whose normal makes `nDotL` with the direction to the light. */
export function transmitted (nDotL: number): number {
  return Math.max(0, -nDotL) * FOLIAGE_TRANSMIT
}

/** Shadow hiding at a phase whose cosine (eye ray against the light) is `cosPhase`, one at a right angle. */
export function hotspot (cosPhase: number): number {
  const c    = Math.min(1, Math.max(-1, cosPhase))
  const half = Math.sqrt((1 - c) / Math.max(1 + c, 1e-4))

  return (1 + HOTSPOT_AMPLITUDE / (1 + half / HOTSPOT_WIDTH)) / HOTSPOT_REF
}

/**
 * A canopy's direct light over a lambert plate's, for the sun's cosine `mu0`,
 * the eye's `mu` and the phase cosine — the glsl's `scapeCanopyGain` at full
 * share. Zero sun, zero light, as a plate.
 */
export function canopyGain (mu0: number, mu: number, cosPhase: number): number {
  if (mu0 <= 0)
    return 1

  return Math.min(CANOPY_LIMIT, CANOPY_REF / Math.max(mu0 + Math.max(0, mu), CANOPY_FLOOR)) * hotspot(cosPhase)
}

/** The most a canopy's flattening lifts a grazed face over the plate. */
export const CANOPY_LIMIT = 2.2

const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(4)))

const CANOPY_PARS = /* glsl */`
float scapeCanopyShare (vec3 c) {
#ifdef SCAPE_CANOPY_FOLIAGE
  return 1.0;
#else
  float leaf = smoothstep(${f(LEAF_KEY[0])}, ${f(LEAF_KEY[1])}, (c.g * 2.0 - c.r - c.b) / (c.g + 0.05));
  #ifdef USE_COLOR_ALPHA
    leaf *= min(vColor.a, 1.0);
  #endif
  return leaf;
#endif
}

float scapeCanopyGain (vec3 n, vec3 l, vec3 v, float share) {
  float mu0  = saturate(dot(n, l));
  float mu   = saturate(dot(n, v));
  float c    = clamp(dot(v, l), -1.0, 1.0);
  float half_ = sqrt((1.0 - c) / max(1.0 + c, 1e-4));
  float hot  = (1.0 + ${f(HOTSPOT_AMPLITUDE)} / (1.0 + half_ * ${f(1 / HOTSPOT_WIDTH)})) * ${f(1 / HOTSPOT_REF)};
  float ls   = min(${f(CANOPY_LIMIT)}, ${f(CANOPY_REF)} / max(mu0 + mu, ${f(CANOPY_FLOOR)}));
  return mix(1.0, ls * hot, share);
}
`

const LAMBERT_LINE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );'

/**
 * Three's physical lighting functions with the direct diffuse through the
 * canopy. Replaces `#include <lights_physical_pars_fragment>`; `foliage` makes
 * the whole material a canopy, otherwise the albedo decides.
 */
export function canopyLighting (foliage: boolean): string {
  const chunk = ShaderChunk.lights_physical_pars_fragment

  if (!chunk.includes(LAMBERT_LINE))
    throw new Error('canopy: three\'s RE_Direct_Physical no longer carries the lambert line it replaces')

  return (foliage ? '#define SCAPE_CANOPY_FOLIAGE\n' : '') + CANOPY_PARS + chunk.replace(
    LAMBERT_LINE,
    'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * scapeCanopyGain( geometryNormal, directLight.direction, geometryViewDir, scapeCanopyShare( material.diffuseContribution ) );',
  )
}

/** Replaces `#include <lights_fragment_end>` in the foliage program: the far side lit through the crown. */
export const TRANSMIT_FRAGMENT = /* glsl */`
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse += directionalLights[0].color * material.diffuseColor
      * vec3(${TRANSMIT_FILTER.map(v => v.toFixed(2)).join(', ')})
      * (RECIPROCAL_PI * ${FOLIAGE_TRANSMIT.toFixed(2)} * max(0.0, -dot(geometryNormal, directionalLights[0].direction)));
  #endif
`
