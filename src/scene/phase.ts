/**
 * How light scatters off what the air holds, as a function of the angle it is
 * turned through: one module for every scattering medium in the scape (the
 * air, the haze and the cloud deck), so the deck's silver lining and the air's
 * glow toward a low sun are the same physics at two asymmetries.
 *
 * Each phase is normalised over 4π: isotropic scattering is 1 at every angle,
 * so `phase - 1` is how far a direction is brighter or darker than the mean.
 */

/** Henyey–Greenstein's phase for the cosine between the eye's ray and the sun. 1 is isotropic. */
export function henyeyGreenstein (cosine: number, g: number): number {
  return (1 - g * g) / (1 + g * g - 2 * g * cosine) ** 1.5
}

/** Rayleigh's phase — molecules, symmetric fore and aft, brightest along the beam's axis. */
export function rayleighPhase (cosine: number): number {
  return 0.75 * (1 + cosine * cosine)
}

/**
 * The asymmetry of a maritime haze: salt and water droplets of a micron or so
 * throw most of what they scatter forward (measured maritime aerosols sit at
 * 0.7–0.8 in the visible).
 */
export const HAZE_G = 0.72

/**
 * The air's phase for a haze share 0..1: clear air is Rayleigh's molecules,
 * a hazy one is mostly droplets, and the mix is by optical depth.
 */
export function airPhase (cosine: number, haze: number): number {
  const share = Math.min(1, Math.max(0, haze))

  return rayleighPhase(cosine) * (1 - share) + henyeyGreenstein(cosine, HAZE_G) * share
}

/** How much of the air's light at a given haze is the sun's beam scattered, against the sky's. */
export const AIR_SUN_SHARE = 0.22

/** The most the air leans toward the sun's colour (a hazy dawn into the sun) and toward the dome's (a high sun behind). */
export const AIR_GLOW_LIMIT = [ 0.4, 0.16 ] as const

/**
 * The air's lean, signed: positive toward the sun's colour, negative toward
 * the dome's, for the cosine between the eye's ray and the sun, the haze
 * share and the sun's height (its direction's y). A sun under the horizon
 * lights no air directly.
 *
 * This replaced an envelope keyed on the *heading* alone — the sun's bearing
 * against the camera's — which gave a noon frame facing the sun the same warm
 * cast as a sunset. The eye of an isometric frame looks down at a pitch, so a
 * high sun is far off its ray whichever way it faces, and the air stays blue;
 * a low sun ahead is nearly on it, and the haze goes gold.
 */
export function airGlow (cosine: number, haze: number, sunHeight: number): number {
  const lit  = Math.min(1, Math.max(0, (sunHeight + 0.04) / 0.1))
  const lean = AIR_SUN_SHARE * Math.min(1, Math.max(0, haze)) * (airPhase(cosine, haze) - 1) * lit

  return Math.min(AIR_GLOW_LIMIT[0], Math.max(-AIR_GLOW_LIMIT[1], lean))
}
