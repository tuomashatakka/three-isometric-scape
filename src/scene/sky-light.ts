import { ShaderChunk } from 'three'
import type { Material } from 'three'
import { POLARISER_GLSL, SOLID_INDEX } from './polariser.ts'


/**
 * What the sky light is scaled by: the one ambient term in the rig, on every
 * tier (the desktop's PMREM room environment is gone — the sky mirror
 * below reflects the sky instead of a studio interior). It was 1.28, a guess, and the phone's `near` frame
 * printed every shaded wall near black: the chapel's white boards were a
 * silhouette on the phone and white on the desktop. Measured, not guessed — the
 * phone's `near` frame reaches the desktop's mean luminance (93 of 255) at
 * about three times the authored sky, and the horizon band in `sky-light.ts`
 * carries part of that, so the tier costs detail rather than exposure.
 */
export const SKY_FILL = 2.6

/**
 * The rain at which the deck's cover is exactly `atmosphere.cloudCover`: the
 * opening config's.
 */
export const COVER_RAIN = 0.9

/** The share of the authored cover a sky keeps with no front at all: fair-weather cumulus. */
export const FAIR_COVER = 0.4

/**
 * How much of the sky the deck covers, given its authored cover and how hard
 * the front rains.
 *
 * The cover and the rain were two rows, and they are one weather — a front that
 * rains hard comes under a closed sky, and a dry week is broken cumulus — so the
 * rain row turns both, the way the mist row turns the haze (`airHaze`):
 * {@link FAIR_COVER} of the cover with no rain, the authored cover at
 * {@link COVER_RAIN}, and a touch more past it. `atmosphere.cloudCover` stays a
 * config leaf for `--set` and the url.
 */
export function skyCover (cover: number, rain: number): number {
  const share = FAIR_COVER + (1 - FAIR_COVER) * Math.max(0, rain) / COVER_RAIN

  return Math.min(1, Math.max(0, cover * share))
}

/**
 * The sky's light under a clear sky, as a share of the sun's beam: ASHRAE's
 * clear-sky diffuse factor (`C` ≈ 0.12 — the diffuse on the level is C times
 * the direct normal), in the rig's units, where the sky's intensity is scaled
 * by {@link SKY_FILL} and its colour is about two thirds the sun's luminance
 * (0.12 / 1.7).
 */
export const SKY_CLEAR = 0.07

/**
 * What a full deck adds to it: cloud is the brightest thing in a broken sky,
 * and an overcast sky is all of the light there is. Measured at the opening
 * cover (`skyCover` 0.5 under the opening rain), where the sky's share was the
 * authored 0.72 of 2.85 it was before this was a model — so the frames the
 * phone was calibrated on keep their light, and a dry week's broken cumulus
 * lets the sun be most of it.
 */
export const SKY_CLOUD = 0.36

/**
 * The sky's intensity as a share of the sun's, under a deck covering `cover`
 * of it. It was its own authored strength, so a clear noon lit a wall in shade
 * at two thirds of the sun and a post threw no shadow anyone could see; it is
 * the sun's own light now, scattered by the air and the cloud.
 */
export function skyBeamShare (cover: number): number {
  return SKY_CLEAR + SKY_CLOUD * Math.min(1, Math.max(0, cover))
}

/**
 * The sky as a light, in every lit program.
 *
 * three's hemisphere light is two colours mixed by how far a normal tips toward
 * the zenith — a sky of one luminance all round. No sky is that. Two measured
 * skies bracket every hour, and the key's share of the light (`share`, the
 * sun's luminance against pi times the sky's) says where between them we are.
 * Both are functions of the normal alone, so they ride the hemisphere term
 * every material already evaluates — no uniform, no program, no draw, every
 * tier:
 *
 * - **the overcast.** The CIE standard overcast sky is three times as bright
 *   at the zenith as at the horizon (`(1 + 2 sin el) / 3`, Moon & Spencer).
 *   Integrated over what a tilted face sees, its share of the horizontal
 *   irradiance is the uniform sky's `(1 + up) / 2` times `OVERCAST_TILT`,
 *   linear in the normal's up component (`overcastShare`, checked against the
 *   integral in the tests): a wall takes 0.40 of a field's light, not 0.5. This is
 *   what models a grey day — the light comes from above, so tops are pale,
 *   flanks fall away and the turf's relief reads. The hand-tuned horizon
 *   band it replaced did the opposite (a wall took 0.71) and flattened every
 *   overcast frame into one grey.
 * - **the clear sky.** Around a sun the sky brightens toward the horizon and
 *   toward the sun itself: an upright face trades `CLEAR_BAND` of its view of
 *   the ground for that ring, and one turned to the key gains up to
 *   `CLEAR_BAND` of its light, leaning to the key's hue (turned away, it loses
 *   as much and leans to the sky's blue). One constant, both halves of the
 *   clear sky's anisotropy.
 *
 * The key light is `directionalLights[0]`: the sun is the rig's first
 * directional light and the only one that casts, which three sorts first.
 */
export const OVERCAST_TILT = [ 0.79, 0.21 ] as const
export const CLEAR_BAND    = 0.38

const LUMA = 'vec3( 0.2126, 0.7152, 0.0722 )'

/** three's own hemisphere function, whatever its whitespace. */
const STOCK = /vec3 getHemisphereLightIrradiance\([\s\S]*?return irradiance;\s*\}/

const SKY_LIGHT = `vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {

    vec3 up        = hemiLight.direction;
    float dotNL    = dot( normal, up );
    float skyLuma  = dot( hemiLight.skyColor, ${LUMA} );
    vec3 skyHue    = hemiLight.skyColor / max( skyLuma, 1e-4 );
    float upright  = 1.0 - dotNL * dotNL;
    float evenSky = 0.5 * dotNL + 0.5;
    float share    = 0.0;
    float lean     = 0.0;
    #if NUM_DIR_LIGHTS > 0
      vec3 keyDir   = directionalLights[ 0 ].direction;
      vec3 keyFlat  = keyDir - up * dot( keyDir, up );
      float keyLen  = length( keyFlat );
      float keyLuma = dot( directionalLights[ 0 ].color, ${LUMA} ) * scapeKeyPass;
      share         = keyLuma / ( keyLuma + 3.14159 * skyLuma + 1e-4 );
      lean          = share * ( keyLen > 1e-3 ? dot( normal - up * dotNL, keyFlat / keyLen ) : 0.0 );
      vec3 keyHue   = directionalLights[ 0 ].color / max( dot( directionalLights[ 0 ].color, ${LUMA} ), 1e-4 );
    #else
      vec3 keyHue   = vec3( 1.0 );
    #endif
    float overcast = evenSky * ( ${OVERCAST_TILT[0].toFixed(3)} + ${OVERCAST_TILT[1].toFixed(3)} * dotNL );
    float clear    = evenSky + ( 1.0 - evenSky ) * ${CLEAR_BAND.toFixed(3)} * upright;
    float skyShare = mix( overcast, clear, share );
    vec3 skyLight  = mix( hemiLight.skyColor, mix( vec3( skyLuma ), hemiLight.skyColor, 0.5 ), upright * share );
    skyLight      *= mix( vec3( 1.0 ), lean > 0.0 ? keyHue : skyHue, 0.4 * abs( lean ) ) * ( 1.0 + ${CLEAR_BAND.toFixed(3)} * lean );
    return mix( hemiLight.groundColor * scapeFloor, skyLight, skyShare );

  }`

/**
 * The sky as a mirror, in every standard program.
 *
 * With no environment map three's indirect specular is black: a wet slate, the
 * chapel's paint and a polished boulder reflect nothing, and at a grazing angle
 * every surface goes as dull as felt. The sky it should reflect is the same
 * hemisphere the diffuse term already reads, so the radiance along the
 * reflected ray is that function's irradiance over pi (a uniform sky's
 * irradiance is pi times its radiance) — horizon band, aspect and all. The ray
 * leans to the normal with roughness the way three's own IBL lookup does, so a
 * rough field takes the sky over its normal and a smooth stone takes the sky
 * behind the viewer; three's `EnvironmentBRDF` then weighs it by fresnel and
 * roughness, and the filter on the lens takes what of it is glare
 * (`polariser.ts`: the facet is halfway between the eye and the ray, so a rough
 * field, whose facets face the eye, loses little and a wet slate most). A material scales its share with a `SKY_GLOSS` define (water,
 * which carries its own mirror, takes a fraction).
 *
 * This replaced the PMREM room environment the desktop tiers baked: a studio
 * interior, which every surface on a coast was mirroring.
 */
export const SKY_MIRROR = /* glsl */ `
#if defined( RE_IndirectSpecular ) && !defined( USE_ENVMAP ) && NUM_HEMI_LIGHTS > 0
  {
    #ifndef SKY_GLOSS
      #define SKY_GLOSS 1.0
    #endif
    vec3 skyRay  = reflect( - geometryViewDir, geometryNormal );
    float rough4 = pow4( material.roughness );
    skyRay       = normalize( mix( skyRay, geometryNormal, rough4 ) );
    vec3 facet   = normalize( geometryViewDir + skyRay );
    radiance    += float( SKY_GLOSS ) * RECIPROCAL_PI * getHemisphereLightIrradiance( hemisphereLights[ 0 ], skyRay )
                 * scapePolariser( facet, geometryViewDir, ${SOLID_INDEX.toFixed(2)} );
  }
#endif
`

/** Give a standard material `share` of the sky mirror; returns it. */
export function skyGloss<M extends Material> (material: M, share: number): M {
  material.defines = { ...material.defines, SKY_GLOSS: share.toFixed(2) }
  return material
}

/**
 * How much of the key reaches this fragment through the deck, 0..1: one global
 * in every lit program, 1 until a program that stands under the clouds writes
 * it (`scapeCloudShade`'s callers, the kit's materials and the lake).
 *
 * Everything the key does reads it (the direct light, the bounce off lit
 * neighbours, the light through a crown, the sky's lean toward the sun) and
 * nothing the sky does. The shade used to be multiplied into the *albedo*, so a
 * cloud dimmed the skylight, the lamps and the walls that never saw the sun.
 */
const KEY_PASS_PARS = 'float scapeKeyPass = 1.0;\n'

/**
 * The ground before this fragment over the mean ground the rig was lit with,
 * the same way: 1 until a program that knows its place writes it
 * (`place-light.ts`). Both halves of the sky light read it, so a wet stone
 * mirrors the yard it lies in.
 */
const FLOOR_PARS = 'vec3 scapeFloor = vec3(1.0);\n'

const KEY_LIGHT = 'getDirectionalLightInfo( directionalLight, directLight );'

/** Whether three's light chunks carry the sky light, the key's pass and the mirror yet. */
export function skyLightInstalled (): boolean {
  return ShaderChunk.lights_pars_begin.includes('skyShare') &&
    ShaderChunk.lights_fragment_begin.includes('scapeKeyPass') &&
    ShaderChunk.lights_fragment_maps.includes('skyRay')
}

/**
 * Put the sky light into three's light chunk and the sky mirror after its
 * environment lookup. Global, because the chunks are, and idempotent; it must
 * run before the first program compiles.
 */
export function installSkyLight (): void {
  if (!ShaderChunk.lights_pars_begin.includes('skyShare'))
    ShaderChunk.lights_pars_begin = KEY_PASS_PARS + FLOOR_PARS + POLARISER_GLSL + ShaderChunk.lights_pars_begin.replace(STOCK, SKY_LIGHT)
  if (!ShaderChunk.lights_fragment_begin.includes('scapeKeyPass'))
    ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(KEY_LIGHT, `${KEY_LIGHT}\n    directLight.color *= scapeKeyPass;`)
  if (!ShaderChunk.lights_fragment_maps.includes('skyRay'))
    ShaderChunk.lights_fragment_maps += SKY_MIRROR
}

/**
 * Where the mirror looks: the reflected ray leaned to the normal by roughness
 * to the fourth, as three's IBL does — the same arithmetic as the glsl.
 */
export function skyRay (view: readonly [number, number, number], normal: readonly [number, number, number], roughness: number): [number, number, number] {
  const d = view[0] * normal[0] + view[1] * normal[1] + view[2] * normal[2]
  const r = [ 2 * d * normal[0] - view[0], 2 * d * normal[1] - view[1], 2 * d * normal[2] - view[2] ]
  const t = roughness ** 4
  const m = r.map((c, i) => c + (normal[i] - c) * t)
  const l = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) || 1
  return [ m[0] / l, m[1] / l, m[2] / l ]
}

/** A face's share of a horizontal face's light under the CIE overcast — the glsl's arithmetic. */
export function overcastShare (up: number): number {
  return (0.5 * up + 0.5) * (OVERCAST_TILT[0] + OVERCAST_TILT[1] * up)
}

/**
 * A face's share of the sky light at the key's share `share` of the light:
 * the overcast's gradation at none, the clear sky's horizon band at one — the
 * same arithmetic as the glsl, for tests and for the readme's numbers.
 */
export function skyShare (up: number, share = 0): number {
  const base  = 0.5 * up + 0.5
  const clear = base + (1 - base) * CLEAR_BAND * (1 - up * up)
  return overcastShare(up) + (clear - overcastShare(up)) * share
}

// perf: ~35 scalar operations per fragment in the hemisphere term every lit
// program already evaluates, and the same again for the mirror in standard
// programs; no uniform, no varying, no texture, no program.
