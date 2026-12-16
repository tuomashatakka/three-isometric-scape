import { SKY_CLEAR, skyBeamShare } from './sky-light.ts'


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

/**
 * ASHRAE's clear-sky diffuse factor in the rig's units: the level's diffuse
 * light is \`C\` (≈ 0.12) times the beam's, and the rig's \`SKY_CLEAR\` (0.07)
 * stands for that \`C\`, so this converts a \`skyBeamShare\` back to one.
 */
const DIFFUSE_PER_SHARE = 0.12 / SKY_CLEAR

/**
 * How much of the light a parcel of air scatters is the sun's beam, against
 * the sky's, for the deck's cover and the key's unveiled share (\`1 - frontVeil\`).
 *
 * A parcel sees the sky from every side — twice what a level surface sees —
 * and the beam from one: under a clear sky that is 1 / (1 + 2C), four fifths
 * the beam's, and a deck that brightens the sky (\`skyBeamShare\`) takes its
 * share. A front's veil takes the beam's bearing away outright. It replaced a
 * hand-picked 0.22 times the haze, which left the air's phase too weak to show
 * in any frame — the side-lit air of every isometric noon printed as bright
 * as the horizon.
 */
export function airBeamShare (cover: number, unveiled = 1): number {
  const diffuse = 2 * DIFFUSE_PER_SHARE * skyBeamShare(cover)

  return Math.min(1, Math.max(0, unveiled)) / (1 + diffuse)
}

/** The most the air leans toward the sun's colour (a hazy dawn into the sun) and toward the dome's (a high sun behind). */
export const AIR_GLOW_LIMIT = [ 0.4, 0.16 ] as const

/**
 * How far the air's brightness may rise into a low sun and fall with the sun
 * across the ray. The floor is the phase's own at a right angle through a
 * clear sky, so it only binds a haze turned away from the sun.
 */
export const AIR_LIFT_LIMIT = [ 1.6, 0.66 ] as const

/** The beam's share, as it lights the air: none once the sun is under. */
function beamShare (sunHeight: number, beam: number): number {
  const lit = Math.min(1, Math.max(0, (sunHeight + 0.04) / 0.1))

  return lit * Math.min(1, Math.max(0, beam))
}

/**
 * The air's lean, signed: positive toward the sun's colour, negative toward
 * the dome's, for the cosine between the eye's ray and the sun, the haze
 * share, the sun's height (its direction's y) and the beam's share of the
 * air's light ({@link airBeamShare}). A sun under the horizon lights no air directly, and a
 * sun behind a shut front has no bearing for the air to lean toward: the
 * veil scatters the beam evenly, so the air under it is the cloud's grey.
 *
 * This replaced an envelope keyed on the *heading* alone — the sun's bearing
 * against the camera's — which gave a noon frame facing the sun the same warm
 * cast as a sunset. The eye of an isometric frame looks down at a pitch, so a
 * high sun is far off its ray whichever way it faces, and the air stays blue;
 * a low sun ahead is nearly on it, and the haze goes gold.
 */
export function airGlow (cosine: number, haze: number, sunHeight: number, beam = airBeamShare(0)): number {
  const lean = beamShare(sunHeight, beam) * (airPhase(cosine, haze) - 1)

  return Math.min(AIR_GLOW_LIMIT[0], Math.max(-AIR_GLOW_LIMIT[1], lean))
}

/**
 * The air's brightness against an isotropic sky, as a factor: the share of
 * its light that is the sun's beam goes as the phase, the rest (the dome's)
 * does not. A hazy frame into a low sun is a bright, washed frame — the
 * glare a photographer shades the lens from — and the same haze with the sun
 * behind is darker and clearer. The lean ({@link airGlow}) is the hue of the
 * same term; this is its amount.
 */
export function airLift (cosine: number, haze: number, sunHeight: number, beam = airBeamShare(0)): number {
  const lift = 1 + beamShare(sunHeight, beam) * (airPhase(cosine, haze) - 1)

  return Math.min(AIR_LIFT_LIMIT[0], Math.max(AIR_LIFT_LIMIT[1], lift))
}
