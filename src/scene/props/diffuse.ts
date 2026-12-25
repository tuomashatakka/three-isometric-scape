import { ShaderChunk } from 'three'
import { LEAF_KEY } from './sward.ts'

/**
 * The scape's one diffuse BRDF: no surface in the place is a lambert plate.
 *
 * Three regimes, chosen by what the albedo already is, behind one hook in
 * three's own `RE_Direct` — every light, already shadowed, every tier:
 *
 * - **a canopy** (the sward, the crowns, the reeds): Lommel–Seeliger times a
 *   wide shadow-hiding hotspot, below.
 * - **a rough solid** (bare earth, the trodden yard, rock, stone, timber, the
 *   strand — everything neither leafy nor white): Oren–Nayar's facet
 *   roughness, which throws light *back* toward the sun (a ploughed field is
 *   brightest with the sun behind you, a plate looks the same from every
 *   side), times the narrow opposition surge of a particulate soil — Hapke's
 *   `h` near 0.06 against the canopy's 0.2 ({@link roughGain}).
 * - **snow and limewash**: lambert. Fresh snow scatters forward if anything,
 *   and a bright albedo is a multiply-scattering one, which washes out the
 *   facets' shadows a rough surface lives by ({@link SNOW_KEY}).
 *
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

/**
 * A bare soil's and a rock's opposition surge: narrower than a canopy's (the
 * pores that hide the shadows are grains, not blades), Hapke's `h` for a
 * lunar-like regolith and a dry loam, and a smaller amplitude.
 */
export const SURGE_AMPLITUDE = 0.45
export const SURGE_WIDTH     = 0.06

/**
 * The facets' slope spread of a rough solid, radians: Oren–Nayar's σ. 0.5 is
 * the measured order for plaster, clay and weathered stone.
 */
export const ROUGH_SIGMA = 0.5

const S2 = ROUGH_SIGMA * ROUGH_SIGMA

/**
 * Oren–Nayar's back-scatter over its own flat term, `B / A`. Normalised so a
 * rough surface is lambert where the canopy is (a right-angle phase over
 * level ground at the isometric pitch: the inter-reflection term is zero
 * there), and only the back-scattered half of the sky lifts it.
 */
export const ROUGH_LIFT = 0.45 * S2 / (S2 + 0.09) / (1 - 0.5 * S2 / (S2 + 0.33))

/** The most a rough solid's back-scatter lifts a face over the plate. */
export const ROUGH_LIMIT = 1.8

/** The floor under the larger cosine, so a grazed face seen grazing does not divide by nothing. */
export const ROUGH_FLOOR = 0.2

/**
 * Snow by its albedo: the least channel, linear. Snow, rime and limewash run
 * 0.6–0.9; the palest stone and sand stay under 0.35.
 */
export const SNOW_KEY = [ 0.35, 0.6 ] as const

/** The share of the key light a crown passes to its far side, of what its near side reflects. */
export const FOLIAGE_TRANSMIT = 0.6

/** What chlorophyll does to the light it passes: red and green through, blue kept. */
export const TRANSMIT_FILTER = [ 1.12, 1, 0.5 ] as const

/** The transmitted share for a face whose normal makes `nDotL` with the direction to the light. */
export function transmitted (nDotL: number): number {
  return Math.max(0, -nDotL) * FOLIAGE_TRANSMIT
}

/**
 * Shadow hiding at a phase whose cosine (eye ray against the light) is
 * `cosPhase`, one at a right angle — a canopy's by default, a soil's with the
 * surge's amplitude and width.
 */
export function hotspot (cosPhase: number, amplitude = HOTSPOT_AMPLITUDE, width = HOTSPOT_WIDTH): number {
  const c    = Math.min(1, Math.max(-1, cosPhase))
  const half = Math.sqrt((1 - c) / Math.max(1 + c, 1e-4))

  return (1 + amplitude / (1 + half / width)) / (1 + amplitude / (1 + 1 / width))
}

/**
 * A rough solid's direct light over a lambert plate's — the glsl's rough
 * branch. `s` is Oren–Nayar's `cos φ · sin θi · sin θr` in vector form,
 * `l·v − (n·l)(n·v)`; only back-scatter (`s > 0`) lifts.
 */
export function roughGain (mu0: number, mu: number, cosPhase: number, roughness = 1): number {
  if (mu0 <= 0)
    return 1

  const s  = cosPhase - mu0 * mu
  const on = 1 + ROUGH_LIFT * Math.max(0, s) / Math.max(mu0, mu, ROUGH_FLOOR)

  return 1 + poreShare(roughness) * (Math.min(ROUGH_LIMIT, on) * hotspot(cosPhase, SURGE_AMPLITUDE, SURGE_WIDTH) - 1)
}

/**
 * How much of a rough solid's facet roughness is open, by the material's own
 * specular roughness: a dry soil or stone (three's 0.9 and over) keeps all
 * its pores; the film a shower leaves (`WET_ROUGHNESS`, 0.28) fills them, and
 * a wet road is a plate that mirrors instead of a matte that back-scatters.
 * The facets' σ and the opposition surge both go with it — the reason a
 * ploughed field loses its halo round the plane's shadow after rain.
 */
export function poreShare (roughness: number): number {
  const t = Math.min(1, Math.max(0, (roughness - PORE_KEY[0]) / (PORE_KEY[1] - PORE_KEY[0])))
  return t * t * (3 - 2 * t)
}

/** The specular roughness over which a rough solid's pores close: the wet film's and a dry matte's. */
export const PORE_KEY = [ 0.3, 0.85 ] as const

/**
 * A rough solid under a uniform dome, over a plate under it: Oren–Nayar's
 * qualitative model integrated over the sky at σ {@link ROUGH_SIGMA}, as a
 * function of the eye's cosine on the face, normalised to one at the
 * isometric eye over level ground. A plate under a uniform sky is the same
 * from every side; a facetted surface is not — seen grazing, the facets
 * turned to the eye fill the view and their lit, sky-facing flanks show
 * (+8 %); seen square-on, the eye looks into every facet's shaded foot
 * (−10 %). It is the relief a scree slope, a dyke or a ploughed bank keeps
 * under a white overcast in a photograph. Quadratic fit to the integral
 * (within 0.012 over the whole range; `diffuse.test.ts` integrates it), the
 * pores closing it like the direct term.
 */
export function roughSky (mu: number, roughness = 1): number {
  const m = Math.min(1, Math.max(0, mu))
  return 1 + poreShare(roughness) * (ROUGH_SKY[0] + ROUGH_SKY[1] * m + ROUGH_SKY[2] * m * m - 1)
}

/** `roughSky`'s quadratic in the eye's cosine, before the pores. */
export const ROUGH_SKY = [ 1.0888, -0.118, -0.0591 ] as const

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

/**
 * A canopy under a uniform dome, over a plate under it: Lommel–Seeliger
 * integrated over the sky, `2 (1 − μ ln(1 + 1/μ))`, normalised to one at the
 * isometric eye over level ground. Under the overcast most frames stand in,
 * a bank turned from the eye shows its lit blade tips and reads paler, a bank
 * tipped toward it shows the shaded interior — the relief an overcast pasture
 * keeps in a photograph and a lambert dome takes away.
 */
export function canopySky (mu: number): number {
  const m = Math.max(mu, SKY_FLOOR)
  return Math.min(SKY_LIMIT, (1 - m * Math.log(1 + 1 / m)) / SKY_REF)
}

const SKY_FLOOR = 0.05
const SKY_REF   = 1 - CANOPY_EYE * Math.log(1 + 1 / CANOPY_EYE)

/** The most the dome's light on a canopy lifts a face turned from the eye. */
export const SKY_LIMIT = 1.6

const hot = (amp: number, width: number): string =>
  `(1.0 + ${f(amp)} / (1.0 + half_ * ${f(1 / width)})) * ${f(1 / (1 + amp / (1 + 1 / width)))}`

const DIFFUSE_PARS = /* glsl */`
float scapeLeafShare (vec3 c) {
#ifdef SCAPE_CANOPY_FOLIAGE
  return 1.0 - scapeWood;
#else
  float leaf = smoothstep(${f(LEAF_KEY[0])}, ${f(LEAF_KEY[1])}, (c.g * 2.0 - c.r - c.b) / (c.g + 0.05));
  #ifdef USE_COLOR_ALPHA
    leaf *= min(vColor.a, 1.0);
  #endif
  return leaf;
#endif
}

// The regime by the albedo and the material: x the canopy's share, y the
// rough solid's within the rest (not snow-white), times its open pores.
vec2 scapeRegime (vec3 albedo, float roughness) {
  float leaf  = scapeLeafShare(albedo);
  float snow  = smoothstep(${f(SNOW_KEY[0])}, ${f(SNOW_KEY[1])}, min(albedo.r, min(albedo.g, albedo.b)));
  float pores = smoothstep(${f(PORE_KEY[0])}, ${f(PORE_KEY[1])}, roughness);
  return vec2(leaf, (1.0 - snow) * pores);
}

float scapeDiffuseGain (vec3 n, vec3 l, vec3 v, vec3 albedo, float roughness) {
  float mu0  = saturate(dot(n, l));
  float mu   = saturate(dot(n, v));
  float c    = clamp(dot(v, l), -1.0, 1.0);
  float half_ = sqrt((1.0 - c) / max(1.0 + c, 1e-4));
  vec2 kind  = scapeRegime(albedo, roughness);
  float ls   = min(${f(CANOPY_LIMIT)}, ${f(CANOPY_REF)} / max(mu0 + mu, ${f(CANOPY_FLOOR)})) * ${hot(HOTSPOT_AMPLITUDE, HOTSPOT_WIDTH)};
  float on   = min(${f(ROUGH_LIMIT)}, 1.0 + ${f(ROUGH_LIFT)} * max(0.0, c - mu0 * mu) / max(max(mu0, mu), ${f(ROUGH_FLOOR)}))
             * ${hot(SURGE_AMPLITUDE, SURGE_WIDTH)};
  return mix(1.0 + (on - 1.0) * kind.y, ls, kind.x);
}

float scapeSkyGain (vec3 n, vec3 v, vec3 albedo, float roughness) {
  float mu   = max(dot(n, v), ${f(SKY_FLOOR)});
  vec2 kind  = scapeRegime(albedo, roughness);
  float leaf = min(${f(SKY_LIMIT)}, (1.0 - mu * log(1.0 + 1.0 / mu)) * ${f(1 / SKY_REF)});
  float m    = min(mu, 1.0);
  float on   = ${f(ROUGH_SKY[0])} + ${f(ROUGH_SKY[1])} * m + ${f(ROUGH_SKY[2])} * m * m;
  return mix(1.0 + (on - 1.0) * kind.y, leaf, kind.x);
}
`

const LAMBERT_LINE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );'
const SKY_LINE     = 'vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution );'

/**
 * Three's physical lighting functions with the direct diffuse through the
 * scape's BRDF. Replaces `#include <lights_physical_pars_fragment>`; `foliage`
 * makes the whole material a canopy, otherwise the albedo decides.
 */
export function diffuseLighting (foliage: boolean): string {
  const chunk = ShaderChunk.lights_physical_pars_fragment

  if (!chunk.includes(LAMBERT_LINE) || !chunk.includes(SKY_LINE))
    throw new Error('diffuse: three\'s physical lighting no longer carries the lambert lines it replaces')

  return (foliage ? '#define SCAPE_CANOPY_FOLIAGE\n' : '') + DIFFUSE_PARS + chunk.replace(
    LAMBERT_LINE,
    'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * scapeDiffuseGain( geometryNormal, directLight.direction, geometryViewDir, material.diffuseContribution, material.roughness );',
  ).replace(
    SKY_LINE,
    'vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * scapeSkyGain( geometryNormal, geometryViewDir, material.diffuseContribution, material.roughness );',
  )
}

/** Replaces `#include <lights_fragment_end>` in the foliage program: the far side lit through the crown. */
export const TRANSMIT_FRAGMENT = /* glsl */`
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse += (1.0 - scapeWood) * directionalLights[0].color * scapeKeyPass * material.diffuseColor
      * vec3(${TRANSMIT_FILTER.map(v => v.toFixed(2)).join(', ')})
      * (RECIPROCAL_PI * ${FOLIAGE_TRANSMIT.toFixed(2)} * max(0.0, -dot(geometryNormal, directionalLights[0].direction)));
  #endif
`
