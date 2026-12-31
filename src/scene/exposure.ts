/**
 * The light meter, and the iris it drives.
 *
 * The exposure used to be set by the clock alone (0.92 in the day, 1.16 at
 * night), so a noon under a rain front, a winter noon with the sun nine degrees
 * up and a clear midsummer noon all printed at the same iris — and since nothing
 * dimmed the sun under the front either, a squall fell through hard sunlight.
 * Two physical facts replace that:
 *
 * - **the front veils the key.** A raincloud passes almost no direct sun; it
 *   scatters it into the sky instead. {@link frontVeil} takes the key's share
 *   out by how hard it is falling, and {@link FRONT_SCATTER} hands part of it to
 *   the hemisphere, so a squall flattens the light — soft shadows, a bright
 *   grey sky — rather than only adding streaks to a sunny frame.
 * - **the camera meters what falls on the focus.** {@link incidentLight} is an
 *   incident meter's reading: the luminance of the key on a level card through
 *   the veil and the deck's mean shade, plus the sky it sees. The exposure
 *   compensates that reading by {@link METER_GAIN} of a full correction (an eye
 *   and a camera both keep some of the difference: an overcast still *reads*
 *   duller than sun), between the noon stop and a ceiling that falls with the
 *   daylight, so a night is opened up only as far as an adapted eye opens.
 *
 * It lives on the renderer rather than in the lens pass, so every tier gets it,
 * mobile (no post chain) included, at the cost of one multiply.
 */
import { Color } from 'three'
import { luminance } from './white-balance.ts'

/**
 * The meter's reading at the reference light (clear midsummer noon), in the
 * rig's units: a level card's irradiance. Read under the deck's mean shade
 * (`deckMeanShade`: half the ground under cloud, each column taking the
 * whole key), so it was 2.48 while the shade was a share of the sky's light too.
 */
export const METER_REF = 2.06

/** The reflectance a meter is calibrated to: the photographer's grey card. */
export const CARD_GREY = 0.18

/**
 * Exposure for the reference light, derived rather than picked.
 *
 * A lambertian card of reflectance ρ under an irradiance E sends ρE/π back to
 * the lens (three's diffuse is `albedo / π`), so the stop that prints the grey
 * card *as* grey — linear 0.18 into the film's curve, where AgX puts its
 * middle — is π/E, whatever ρ is. The noon stop used to be 0.92, picked "to
 * keep the snow and sea glare": 0.64 of this, two thirds of a stop under, so a
 * turf yard under a front printed at a median of 56 of 255. The film's shoulder
 * is what keeps the snow (`film.ts`), not an iris held shut on everything else.
 */
export const EXPOSURE_NOON = Math.PI / METER_REF

/** The widest the iris opens in the dark of night, in stops over noon: an eighth. */
export const NIGHT_STOPS = 1 / 8

/**
 * The widest it opens while there is any daylight, in stops over noon.
 *
 * It was 0.7 over the sea and 1.4 more over a yard, by the metres of view, so
 * a polar noon was a stop and three quarters short in every wide frame: the
 * meter asked for 5.7 and got 1.7, and lying snow printed as slate. How far the
 * iris goes is the light's business, and the meter already reads that.
 */
export const OPEN_STOPS = 1.9

/** The day amount by which the iris has its whole daylight range: civil twilight, when a coast is still photographed by the sky. */
export const OPEN_DAY = 0.25

/**
 * The share of a flat field's light a frame of real ground sends back. The meter
 * read the turf's albedo as if the yard were a painted board, but the grain, the
 * hollows, the shade and the walls all keep some: the `dry` yard's mean
 * reflectance, inverted through the film's curve, is 0.059 under a turf of 0.132.
 * Without it a sunlit yard printed 1.2 stops under the card, a dusk at noon.
 */
export const GROUND_RETURN = 0.45

/** Metres of view under which a frame is all ground, and over which the sea and the deck are most of it. */
export const LAND_FRAME = [ 24, 130 ] as const

/** How much of what the camera is pointed at is ground, 1 in a yard and 0 over the archipelago, for metres of view. */
export function landShare (viewSize: number): number {
  const t = Math.min(1, Math.max(0, (viewSize - LAND_FRAME[0]) / (LAND_FRAME[1] - LAND_FRAME[0])))

  return 1 - t * t * (3 - 2 * t)
}

/** The night's widest stop, as an exposure. */
export const EXPOSURE_NIGHT = EXPOSURE_NOON * 2 ** NIGHT_STOPS

/** The daylight's widest stop, as an exposure. */
export const EXPOSURE_OPEN = EXPOSURE_NOON * 2 ** OPEN_STOPS

/** The share of a full correction the iris makes, as a power on the light ratio. 0 is a fixed iris, 1 prints every light as mid-grey. */
export const METER_GAIN = 0.75

/**
 * What a full cover of snow adds: to that share, and to the daylight's widest
 * stop. The eye adapts to what reaches it, and a snowfield sends back six times
 * what turf does, so a white coast at a dim noon does not look dim. The share
 * alone left lying snow most of a stop short, and it printed as slate.
 */
export const SNOW_GAIN  = 0.2
export const SNOW_STOPS = 0.8

/** How far, in e-folds per second, the eye closes on the new level. Slow: it is an iris. */
export const ADAPT_RATE = 1.4

/** The share of the key a front takes when it is falling hardest. Not all of it: a squall has a bright edge. */
export const FRONT_VEIL = 0.8

/** The fall at which the front's cloud is fully over: showers fall from a deck that is already shut. */
export const FRONT_SHUT = 0.5

/** The share of the veiled key the cloud scatters back into the sky as diffuse light. */
export const FRONT_SCATTER = 0.15

/** How far a full veil takes a sky colour toward its own grey: an overcast keeps a trace of the hour's warmth. */
export const FRONT_GREY = 0.85

/**
 * A sky colour under the front: toward its luminance by the veil's share of
 * {@link FRONT_VEIL}, brightness kept. In place.
 *
 * An overcast is grey because it mixes a white sun into a blue sky, so how grey
 * goes with the day's light (0..1): with the sun under the horizon there is
 * nothing to mix in, and the cloud of a blue hour is blue. It was grey at every
 * hour, and the air's own yellowing turned a polar noon's snow to khaki.
 */
export function overcast (color: Color, veil: number, day = 1): Color {
  const grey = luminance(color)
  const t    = FRONT_GREY * Math.min(1, Math.max(0, veil / FRONT_VEIL)) * Math.min(1, Math.max(0, day)) ** 2

  return color.setRGB(
    color.r + (grey - color.r) * t,
    color.g + (grey - color.g) * t,
    color.b + (grey - color.b) * t,
  )
}

/** How much of the key the front takes, 0..{@link FRONT_VEIL}, for a fall 0..1 (`WeatherState.fall`). */
export function frontVeil (fall: number): number {
  const t = Math.min(1, Math.max(0, fall / FRONT_SHUT))

  return FRONT_VEIL * t * t * (3 - 2 * t)
}

/**
 * The incident meter's reading: the key on a level card (by the sine of its
 * height), through the front's veil and the deck's mean shade, plus the sky.
 * Intensities as the rig casts them; colours by their luminance.
 */
export function incidentLight (
  key:          Color,
  keyIntensity: number,
  height:       number,
  sky:          Color,
  skyIntensity: number,
  shade:        number,
): number {
  const keyLit = luminance(key) * keyIntensity * Math.max(0, height) * (1 - Math.min(1, Math.max(0, shade)))

  return keyLit + luminance(sky) * skyIntensity
}

/** The widest the iris may open for a day amount 0..1: the night's limit in the dark, the daylight's from civil twilight up, wider over snow (0..1). */
export function exposureCeiling (day: number, snow = 0): number {
  const t = Math.min(1, Math.max(0, day / OPEN_DAY))

  return EXPOSURE_NIGHT + (EXPOSURE_OPEN * 2 ** (SNOW_STOPS * snow) - EXPOSURE_NIGHT) * t * t * (3 - 2 * t)
}

/**
 * The reflected half of the meter: how far the iris opens for the ground it is
 * pointed at, given that ground's linear albedo luminance.
 *
 * An incident reading prints every surface at its true reflectance, which is a
 * light meter's job and not a camera's: a camera averages the frame and places
 * it at the card, and the adapted eye does the same (a peat moor under cloud
 * does not *look* a stop darker than a field of stubble). The near yard is turf,
 * peat and wet earth at 0.06–0.13, so under the incident meter alone it printed
 * at a median of 68 of 255. A dark place opens the iris by the card over its
 * albedo; a bright one never closes it — snow stays white, which is the stop a
 * photographer dials in by hand, and the film's shoulder keeps it.
 *
 * `land` 0..1 is how much of the frame is ground: that share of it returns only
 * {@link GROUND_RETURN} of what a flat field would.
 */
export function groundKey (albedo: number, land = 0): number {
  const sent = albedo * (1 + (GROUND_RETURN - 1) * land)

  return Math.max(1, CARD_GREY / Math.max(sent, 1e-3))
}

/** The exposure a reading calls for, before the iris adapts to it: the incident light, then the ground's key and the snow lying on it (0..1). */
export function meteredExposure (incident: number, day: number, key = 1, snow = 0): number {
  const ratio = METER_REF / Math.max(1e-4, incident)
  const gain  = METER_GAIN + SNOW_GAIN * snow

  return Math.min(exposureCeiling(day, snow), Math.max(EXPOSURE_NOON * 0.9, EXPOSURE_NOON * ratio ** gain * Math.max(1, key)))
}

/** One step of the iris toward `target`, for `delta` seconds. Frame-rate independent. */
export function adaptExposure (current: number, target: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, delta) * ADAPT_RATE))
}

/** What the camera is looking at, as far as the iris cares: the hour and the week (0..1, both wrap) and metres of view. */
export interface Framed {
  clock: number
  year:  number
  view:  number
}

/** How far a clock may move in a frame, and by what factor the view may, and still be a drift the iris follows. */
const DRIFT_CLOCK = 0.02
const DRIFT_VIEW  = 1.5

/** Whether the frame jumped between two ticks rather than drifted: a cut is metered at once, an adaptation is not. */
export function isCut (from: Framed, to: Framed): boolean {
  const jumped = (a: number, b: number): boolean => Math.abs(a - b) > DRIFT_CLOCK && Math.abs(a - b) < 1 - DRIFT_CLOCK
  const zoom   = Math.max(from.view, to.view) / Math.max(1e-3, Math.min(from.view, to.view))

  return jumped(from.clock, to.clock) || jumped(from.year, to.year) || zoom > DRIFT_VIEW
}
