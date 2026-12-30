/**
 * The clouds the sea mirrors: where its reflected ray meets the deck, and how
 * far a rough surface smears what it finds there.
 *
 * It was a part of `cloud-shadow.ts`, so the ground and the leaves compiled a
 * reflection only water draws. The field it reads is still the shadow's: needs
 * `CLOUD_SHADOW_GLSL`, and the lake is its one caller.
 */

/**
 * The cloud base the sea's mirror reads, in metres over the water
 * (`scapeCloudMirror`, one lookup for any surface that mirrors the deck).
 *
 * Higher than the shadow's \`atmosphere.cloudHeight\` (34 m, the diorama's
 * deck), because what decides how a reflection reads is how far one ripple's
 * tilt drags it: a degree of tilt moves the image \`2 * deck / rise²\` metres
 * along the ray, about three metres at this height and a 40° camera — the
 * wind's streaks at the ripple's own scale. Much higher and the image is noise;
 * much lower and it is a stamp of the shadow beside it.
 */
export const MIRROR_DECK = 90

/** The lowest the reflected ray is allowed to climb: a grazing ray hits the deck at the horizon, not at infinity. */
export const MIRROR_RISE_FLOOR = 0.06

/**
 * A cloud base's brightness against the horizon's, and the share of the key
 * light its flanks catch. The sea sees the clouds from below, and a cloud that
 * shades the ground is dark underneath: at 0.92 every bay lay under white.
 */
export const MIRROR_CLOUD_BASE = 0.5
export const MIRROR_CLOUD_LIT  = 0.14

/** The share of a broken sky a rough sea finds cloud in, where its slopes average over many. */
export const MIRROR_MEAN_COVER = 0.5

/**
 * Where a ray leaving a surface at \`rise\` (the sine of its elevation) meets the
 * mirror's deck, as a horizontal distance — the same arithmetic as the glsl.
 */
export function mirrorReach (rise: number): number {
  return MIRROR_DECK / Math.max(rise, MIRROR_RISE_FLOOR)
}

/** The most a glossy read smears the cloud's image along the ray, in metres: past it the deck is its own mean. */
export const MIRROR_SMEAR_MAX = 140

/**
 * How far a rough sea smears a cloud's image, in metres along the reflected
 * ray. A facet tilted by a slope \`s\` drags the image \`2 * s * reach / rise\`;
 * the pixel averages the slopes it cannot resolve, whose spread is the root of
 * their variance — the glsl's twin.
 */
export function mirrorSmear (variance: number, rise: number): number {
  const r = Math.max(rise, MIRROR_RISE_FLOOR)

  return Math.min(MIRROR_SMEAR_MAX, 2 * Math.sqrt(Math.max(variance, 0)) * MIRROR_DECK / (r * r))
}

export const CLOUD_MIRROR_GLSL = /* glsl */`
  // How much cloud the eye sees over \`ground\`: the field at the sky's own
  // cover, whatever the light. The sea's mirror reads it where its reflected
  // ray meets the deck (water-gleam.ts).
  float scapeCloudCover (vec2 ground) {
    return scapeCloudField(ground) * uCloudCover;
  }

  // The cloud a mirror at \`ground\` sees along the world-space ray \`ray\`:
  // the ray followed up to the deck and the cover read where it arrives, so a
  // cloud's image lies displaced from its shadow the way a mirror displaces it.
  // A glossy read: the slopes the pixel cannot resolve (\`variance\`) smear the
  // image along the ray, so the cover is three taps across that smear — the
  // swell's folds average inside the pixel instead of ruling bands in it.
  float scapeCloudMirror (vec2 ground, vec3 ray, float variance) {
    float rise  = max(ray.y, ${MIRROR_RISE_FLOOR.toFixed(2)});
    vec2 at     = ground + ray.xz * (${MIRROR_DECK.toFixed(1)} / rise) + uCloudThrow;
    vec2 along  = normalize(ray.xz + vec2(1e-4, 0.0));
    vec2 smear  = along * min(${MIRROR_SMEAR_MAX.toFixed(1)}, 2.0 * sqrt(variance) * ${MIRROR_DECK.toFixed(1)} / (rise * rise));
    return (scapeCloudCover(at - smear) + scapeCloudCover(at) + scapeCloudCover(at + smear)) / 3.0;
  }
`
