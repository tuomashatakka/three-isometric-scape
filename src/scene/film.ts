import { AgXToneMapping, CustomToneMapping, ShaderChunk } from 'three'
import type { Material, WebGLRenderer } from 'three'


/**
 * The film: one grade, wherever the frame is developed.
 *
 * The grade used to be a 33³ lookup texture sampled by the lens pass, picked
 * from seven recipes — which meant it existed only where a post chain did. The
 * phone tier has none (it loses its context linking one), so the frames most
 * people see went out ungraded.
 *
 * The lookup was only ever a closed-form function baked into a cube, so it is
 * that function again, {@link FILM_GLSL}, and it runs in whichever stage the
 * tier has:
 *
 * - **with a chain**, in the lens pass (`lens.ts`), on the composed frame;
 * - **without one**, inside every material's own tone-mapping stage — three's
 *   `CustomToneMapping` hook — just before the curve. No render target, no
 *   pass, no extra program: the grade rides in programs the tier links anyway.
 *
 * Both run in linear hdr ahead of the same tone curve, so a phone and a desktop
 * develop the same print — and the same vignette and grain, which need only a
 * pixel's place in the frame ({@link FRAME_VARYING}). What the direct path
 * cannot do is anything that reads a neighbour — defocus, halation and
 * micro-contrast stay the lens's.
 *
 * **One curve.** The frame was developed twice: a display-space S-curve
 * "stock" (square root, contrast about half, squared back, a teal cast and a
 * lifted black) and then ACES on top. Two shoulders and two toes in series
 * crushed every wall in shade to the same charcoal and drained the turf to
 * grey. The curve is AgX alone now — the one tone curve, with its own
 * highlight roll-off toward white — and the grade ahead of it is only what a
 * print adds: a gentle contrast as a power about mid-grey, the chroma AgX
 * takes back, dye density and the split tone. The camera is already
 * white-balanced to the light, so there is no cast.
 */

/** Rec. 709 luminance weights. */
const LUMA = [ 0.2126, 0.7152, 0.0722 ] as const

/** Multipliers on red, green, blue for the deepest shade and the brightest light. */
export const SHADE_TINT = [ 0.95, 1, 1.07 ] as const
export const LIGHT_TINT = [ 1.05, 1, 0.93 ] as const

/** The most of the tint the split tone applies, at full grade strength. */
export const SPLIT_REACH = 0.7

/**
 * Contrast about mid-grey at full grade strength: the exponent's reach over 1.
 *
 * AgX alone is a *log image*: sixteen stops laid on the screen with room to
 * spare, meant to be printed. A coast at noon spans six or seven of them, so
 * at the 0.24 this was, the near yard ran from 24 to 187 of 255 and a white
 * gable was grey: every frame looked photographed through a dirty window. 0.6
 * is a print on medium-hard paper, a diffuse white about where paper is.
 */
export const CONTRAST_REACH = 0.6

/** Mid-grey in linear light: the pivot the contrast turns about. */
export const MID_GREY = 0.18

/**
 * Where the contrast lets go: a stop under the pivot. AgX has a toe of its own,
 * and a power carried on into the blacks was a second one in series — a sunlit
 * yard's shade, three stops down, printed at 29 of 255 where the curve alone
 * puts it at 40. A stock's characteristic curve is steep through the mid-tones
 * and eases in the toe, so under this the grade is a constant gain and the
 * shade keeps the separation the curve gives it.
 */
export const CONTRAST_TOE = 0.09

/**
 * Saturation the film gives back at full strength. AgX walks every colour
 * toward the white point as it brightens — which is what keeps a sunlit gable
 * from going to a flat saturated block — and takes a little chroma from the
 * mid-tones on the way; the print gives that back. It was 0.16, and the
 * daylight frames averaged a chroma of 0.15 to 0.23, about half a slide's.
 */
export const FILM_SATURATION = 0.4

/**
 * Dye density: how much of its light a fully saturated colour gives up.
 *
 * A screen makes a colour vivid by *adding* light to one channel, so a
 * saturated meadow glows like a sign. Film makes it by subtracting the other
 * two with dye, and more dye is less light: the deeper the colour, the darker
 * it prints. It is what separates a moss green from a neon one. A grey has no
 * dye to lay down and is untouched, so the exposure and the white balance hold.
 */
export const DYE_DENSITY = 0.32

type Rgb = readonly [number, number, number]

/**
 * The eye in the dark: mesopic vision.
 *
 * Under a moon, or the blue hour of a polar noon, the cones fall silent and the
 * rods take the picture. Rods see no colour and see it shifted: their
 * sensitivity peaks at 507 nm, not 555, so a red barn goes to near black, the
 * sea and the spruce hold their light, and the whole frame reads grey-blue — the
 * Purkinje shift. A lamp or a hearth is bright enough to keep its cones, and so
 * keeps its colour against a blue land. That contrast is what a night looks like.
 *
 * Every frame read by the eye was developed as if the cones never rested, so a
 * moonlit island was a dim daylight one. The term is per pixel — the scene's own
 * linear luminance, ahead of the exposure, says which receptor sees it — times
 * how far the light has fallen ({@link nightAmount}), so a day is untouched.
 */

/** Rod (scotopic) sensitivity over linear rec. 709 primaries: V′(λ) weighted, normalised so a grey keeps its luminance. */
export const ROD_WEIGHTS = [ 0.04, 0.5, 0.46 ] as const

/**
 * The tint rod vision reads as — not a light's colour (the camera is balanced to
 * the light), the eye's: a monochrome seen through the brain's night prior.
 * Luminance-normalised, so the shift moves hue and never brightness.
 */
const SHIFT_RAW  = [ 0.84, 1, 1.4 ] as const
const SHIFT_LUMA = SHIFT_RAW[0] * LUMA[0] + SHIFT_RAW[1] * LUMA[1] + SHIFT_RAW[2] * LUMA[2]

export const BLUE_SHIFT = SHIFT_RAW.map(v => v / SHIFT_LUMA) as unknown as Rgb

/** The most of a pixel the rods take: the night is lifted for the screen, so a little colour stays. */
export const MESOPIC_REACH = 0.82

/**
 * Linear scene luminance over which the cones take the pixel back — a lit
 * window, a hearth, the moon's disc — and under which the rods have it all.
 * The night is lifted for the screen (`daylight.nightLift`), so the absolute
 * threshold of a real eye would leave every pixel to the cones; the day's own
 * fall ({@link nightAmount}) carries the adaptation and this spares the lamps.
 */
export const ROD_LUMA  = 0.25
export const CONE_LUMA = 1

/**
 * The define a light source's material carries so the eye spares it. An
 * additive glow is tone-mapped one layer at a time, and each layer alone is
 * dim enough for the rods: a lamp would go grey-blue for being drawn in rings.
 */
export const LIGHT_SOURCE = 'SCAPE_LIGHT'

/** Mark an emitter (a lamp, a lantern) as seen by the cones however it is layered. */
export function lightSource<M extends Material> (material: M): M {
  material.defines = { ...material.defines, [LIGHT_SOURCE]: '' }

  return material
}

/** How far into the night the eye is, from the daylight's 0..1 (`daylight.day`). */
export function nightAmount (day: number): number {
  const dark = 1 - Math.min(1, Math.max(0, day))

  return dark * dark * (3 - 2 * dark)
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const luma    = (c: Rgb): number => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2]
const each    = (c: Rgb, f: (value: number, channel: 0 | 1 | 2) => number): Rgb => [ f(c[0], 0), f(c[1], 1), f(c[2], 2) ]

function smooth (low: number, high: number, value: number): number {
  const t = clamp01((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}

/** The multiplier on one channel for a fragment of luminance `lightness`, at `strength` 0..1. */
export function splitTone (lightness: number, channel: 0 | 1 | 2, strength: number): number {
  const shade = 1 - smooth(0, 0.25, lightness)
  const light = smooth(0.35, 1.5, lightness)
  return 1 + strength * SPLIT_REACH * (shade * (SHADE_TINT[channel] - 1) + light * (LIGHT_TINT[channel] - 1))
}

/** The gain on a colour whose chroma is `saturation` 0..1 (max − min over max), at grade strength `intensity`. */
export function dyeDensity (saturation: number, intensity: number): number {
  return 1 - DYE_DENSITY * clamp01(saturation) * clamp01(intensity)
}

/** The share of a pixel of linear luminance `lightness` the rods see, at night amount `night` 0..1. */
export function rodShare (lightness: number, night: number): number {
  return MESOPIC_REACH * clamp01(night) * (1 - smooth(ROD_LUMA, CONE_LUMA, lightness))
}

/** One linear colour as the eye sees it at night amount `night` — the first thing {@link film} does. */
export function mesopic (colour: Rgb, night: number): Rgb {
  const share = rodShare(luma(colour), night)
  const rods  = Math.max(0, colour[0] * ROD_WEIGHTS[0] + colour[1] * ROD_WEIGHTS[1] + colour[2] * ROD_WEIGHTS[2])

  return each(colour, (value, channel) => value + (rods * BLUE_SHIFT[channel] - value) * share)
}

/**
 * The whole grade on one linear-hdr colour at `strength` 0..1 — what
 * {@link FILM_GLSL} evaluates, kept here so a test can state what it does. The
 * eye's night scales with the grade: a raw sensor (`look.lens` 0) has no eye.
 */
export function film (colour: Rgb, strength: number, night = 0, exposure = 1): Rgb {
  const s       = clamp01(strength)
  const iris    = Math.max(1e-3, exposure)
  const seen    = each(mesopic(colour, night * s), value => value * iris)
  const pivoted = each(seen, value => Math.max(0, value) * Math.pow(Math.max(CONTRAST_TOE, value) / MID_GREY, CONTRAST_REACH * s))
  const grey    = luma(pivoted)
  const vivid   = each(pivoted, value => Math.max(0, grey + (value - grey) * (1 + FILM_SATURATION * s)))
  const peak    = Math.max(vivid[0], vivid[1], vivid[2])
  const density = dyeDensity((peak - Math.min(vivid[0], vivid[1], vivid[2])) / Math.max(peak, 1e-4), s)
  const dense   = each(vivid, value => value * density)
  const lit     = luma(dense)

  return each(dense, (value, channel) => value * splitTone(lit, channel, s) / iris)
}

/**
 * Veiling glare: the share of the frame's mean light the glass scatters over
 * the whole image — reflections between the elements, haze in the cement, the
 * barrel. ISO 9358 measures it as a few percent for a good lens, and it is the
 * reason a photograph's shadows are never the black of a render: a shadow on a
 * bright day takes the day's light from the glass. A floor on every pixel, in
 * the frame's own colour where the chain can measure it (the lens pass) and the
 * grey card the meter prints the frame at where it cannot (the direct film).
 */
export const VEILING_GLARE = 0.035

/** A colour with the glass's veil of a frame whose mean is `mean`, at `look.lens` share `amount` 0..1. */
export function veilingGlare (colour: Rgb, mean: Rgb, amount: number): Rgb {
  const share = VEILING_GLARE * clamp01(amount)

  return each(colour, (value, channel) => value + share * mean[channel])
}

const vec3 = (c: readonly number[]): string => `vec3(${c.map(v => v.toFixed(4)).join(', ')})`

/** `vec3 scapeFilm(vec3 colour, float strength, float night)` — the eye and the grade, for any fragment stage. */
export const FILM_GLSL = /* glsl */ `
  vec3 scapeFilm (vec3 col, float strength, float night, float exposure) {
    const vec3 W = ${vec3(LUMA)};
    float s = clamp(strength, 0.0, 1.0);
    float iris = max(exposure, 1e-3);

    // The eye first (\`mesopic\`): below a lamp's luminance the rods take the
    // pixel — no colour, peaked at 507 nm, read blue.
    float rodShare = ${MESOPIC_REACH.toFixed(2)} * clamp(night * s, 0.0, 1.0) * (1.0 - smoothstep(${ROD_LUMA.toFixed(2)}, ${CONE_LUMA.toFixed(2)}, dot(col, W)));
    col = mix(col, max(dot(col, ${vec3(ROD_WEIGHTS)}), 0.0) * ${vec3(BLUE_SHIFT)}, rodShare);

    // The grade reads the print, not the scene: through the iris, the metered
    // grey card is mid-grey, and the pivot and the split tone's bands sit on it.
    col *= iris;

    // Contrast about mid-grey as a power that lets go a stop under it, so the
    // curve's own toe is the only one; then the chroma the curve takes back.
    col = max(col, 0.0) * pow(max(col, ${CONTRAST_TOE.toFixed(2)}) / ${MID_GREY.toFixed(2)}, vec3(${CONTRAST_REACH.toFixed(2)} * s));
    col = max(mix(vec3(dot(col, W)), col, 1.0 + ${FILM_SATURATION.toFixed(2)} * s), 0.0);

    // Dye density: the more saturated the colour, the less light it lets through.
    float peak = max(col.r, max(col.g, col.b));
    col *= 1.0 - ${DYE_DENSITY.toFixed(2)} * clamp((peak - min(col.r, min(col.g, col.b))) / max(peak, 1e-4), 0.0, 1.0) * s;

    // The split tone: cool shade, warm light, mid-tones left alone.
    float lit = dot(col, W);
    col *= vec3(1.0) + s * ${SPLIT_REACH.toFixed(2)}
         * ((1.0 - smoothstep(0.0, 0.25, lit)) * (${vec3(SHADE_TINT)} - 1.0)
            + smoothstep(0.35, 1.5, lit) * (${vec3(LIGHT_TINT)} - 1.0));

    return col / iris;
  }
`

/**
 * What the glass does to one pixel, at `look.lens` 1: the cos⁴ falloff toward
 * the corners and the grain of the stock. They are functions of where a pixel
 * is in the frame and of nothing beside it, so they are the film's — the lens
 * pass (`post.ts`) and the direct path below read the same two numbers.
 */
export const LENS_VIGNETTE = 0.22

/**
 * The grain, as a share of the light it lies on. It was a step added to linear
 * light, a tenth of a mid-grey and *several times* the light of a shaded wall,
 * so every dark board and every tree's shadow was black pepper on brown. Grain
 * is a wobble in the stock's density, which is a factor on the light: even to
 * the eye down the scale, and nothing where there is nothing.
 */
export const LENS_GRAIN = 0.1

/** The light a pixel keeps under a grain `amount` for a `seed` 0..1; mean one. */
export function grainGain (seed: number, amount: number): number {
  return 1 + (seed - 0.5) * amount
}

/** How much of its light a pixel keeps at `reach` (squared distance from the centre, frame half-width 0.5) under a vignette of `amount`. */
export function vignette (reach: number, amount: number): number {
  const slant = 1 / (1 + reach * 1.4)

  return 1 + (slant * slant - 1) * amount
}

/**
 * The direct path's one channel into every program: three hands a bare
 * renderer's materials exactly one global uniform at the tone-mapping stage,
 * `toneMappingExposure`, so the film's three strengths ride in it as a mixed
 * radix. The exposure keeps the low part (the iris never opens past
 * {@link EXPOSURE_SPAN}), then the grade in {@link STRENGTH_STEPS} steps, the
 * lens in {@link LENS_STEPS} and the night in {@link NIGHT_STEPS}. The largest
 * value is under 2¹⁷, so a 32-bit float holds the iris to a hundred-and-twenty-eighth,
 * and {@link PACK_MARGIN} is wider than that: an exposure that rounded up to the
 * span carried into the grade and printed the frame black. The span is ten
 * because the meter opens for a dim noon over snow (`exposure.ts`).
 */
export const EXPOSURE_SPAN  = 10
export const PACK_MARGIN    = 0.02
export const STRENGTH_STEPS = 40
export const LENS_STEPS     = 20
export const NIGHT_STEPS    = 10

/** The packed fields, lowest first: how many levels each one has above the exposure. */
const RADIX = [ STRENGTH_STEPS + 1, LENS_STEPS + 1, NIGHT_STEPS + 1 ] as const

export interface FilmExposure {
  exposure: number
  strength: number
  lens:     number
  night:    number
}

/** Exposure, grade strength (0..1), lens (0..1) and night (0..1) in the one float the direct film reads. */
export function packExposure (exposure: number, strength: number, lens = 0, night = 0): number {
  const levels = [ strength, lens, night ].map((value, field) => Math.round(clamp01(value) * (RADIX[field] - 1)))
  const steps  = levels[0] + RADIX[0] * (levels[1] + RADIX[1] * levels[2])

  return steps * EXPOSURE_SPAN + Math.min(EXPOSURE_SPAN - PACK_MARGIN, Math.max(0, exposure))
}

/** The inverse of {@link packExposure} — what the shader does with the uniform. */
export function unpackExposure (packed: number): FilmExposure {
  const steps = Math.floor(packed / EXPOSURE_SPAN)
  const upper = Math.floor(steps / RADIX[0])
  const night = Math.floor(upper / RADIX[1])

  return {
    exposure: packed - steps * EXPOSURE_SPAN,
    strength: (steps - upper * RADIX[0]) / STRENGTH_STEPS,
    lens:     (upper - night * RADIX[1]) / LENS_STEPS,
    night:    night / NIGHT_STEPS,
  }
}

/**
 * The last lines of any raw shader that draws *matter*: smoke, gulls, rain, the
 * squall, hail, the cloud deck. Three adds these to its own materials and not to
 * a `ShaderMaterial`, so on the tier with no chain those wrote linear light
 * straight to an sRGB screen: chimney smoke was a black blot, and rain and gulls
 * ran dark. Into the chain's float target both are no-ops, so the two tiers
 * print one colour. The additive glows (lamps, stars, the bow) do without: they
 * are light laid over a frame already developed.
 */
export const DEVELOP_FRAGMENT = /* glsl */`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`

/**
 * What a body in the air sends back of the sky colour it is lit by. Their
 * colours were written as the light that arrives; a scatterer returns its share
 * over π of the dome and the sun together, about 0.45 of it in the rig's units.
 */
export const MATTER_SHARE = 0.45

/** {@link DEVELOP_FRAGMENT} for a body given the colour of the light on it: smoke, gulls, rain, squall, hail. */
export const MATTER_FRAGMENT = /* glsl */`
    gl_FragColor.rgb *= ${MATTER_SHARE};${DEVELOP_FRAGMENT}`

const IDENTITY_TONE_MAPPING = 'vec3 CustomToneMapping( vec3 color ) { return color; }'

/** The varying the aerial vertex chunk writes for the direct film: clip x, y and w. */
export const FRAME_VARYING = 'vScapeClip'

// ACES multiplies by the uniform itself, so the colour is pre-scaled by the
// share of the uniform that is exposure and the curve sees the true exposure.
//
// The frame: every fogged program's vertex stage hands down its clip position
// (`aerial.ts`), so the fragment knows where in the picture it is with no
// uniform — and the picture's aspect falls out of the same varying's screen
// derivatives. A program with no fog (the sky) has no place and no vignette.
// The grain is pinned to the pixel grid: this stage has no clock.
const DIRECT_TONE_MAPPING = /* glsl */ `
  ${FILM_GLSL}
  #ifdef USE_FOG
    varying vec3 ${FRAME_VARYING};
  #endif
  vec3 CustomToneMapping( vec3 color ) {
    float steps    = floor( toneMappingExposure / ${EXPOSURE_SPAN.toFixed(1)} );
    float upper    = floor( steps / ${RADIX[0].toFixed(1)} );
    float dark     = floor( upper / ${RADIX[1].toFixed(1)} );
    float exposure = toneMappingExposure - steps * ${EXPOSURE_SPAN.toFixed(1)};
    float lens     = ( upper - dark * ${RADIX[1].toFixed(1)} ) / ${LENS_STEPS.toFixed(1)};
    #ifdef USE_FOG
      vec2 place  = ${FRAME_VARYING}.xy / ${FRAME_VARYING}.z;
      vec2 pixel  = abs( vec2( dFdx( place.x ), dFdy( place.y ) ) ) + 1e-7;
      vec2 centre = place * 0.5 * pixel.yx / max( pixel.x, pixel.y );
      float slant = 1.0 / ( 1.0 + dot( centre, centre ) * 1.4 );
      color *= mix( 1.0, slant * slant, ${LENS_VIGNETTE.toFixed(2)} * lens );
    #endif
    // The glass's veil (\`VEILING_GLARE\`): the meter prints the frame's mean at
    // the card, so the floor is a share of the card through the iris. Opaque
    // programs only — an additive layer would add the floor once per layer.
    #ifdef OPAQUE
      color += ${(VEILING_GLARE * MID_GREY).toFixed(5)} * lens / max( exposure, 1e-3 );
    #endif
    #ifdef ${LIGHT_SOURCE}
      dark = 0.0;
    #endif
    color = scapeFilm( color, ( steps - upper * ${RADIX[0].toFixed(1)} ) / ${STRENGTH_STEPS.toFixed(1)}, dark / ${NIGHT_STEPS.toFixed(1)}, exposure );
    float seed = fract( sin( dot( gl_FragCoord.xy, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
    color *= 1.0 + ( seed - 0.5 ) * ${LENS_GRAIN.toFixed(4)} * lens;
    return AgXToneMapping( color * ( exposure / max( toneMappingExposure, 1e-4 ) ) );
  }
`

/** Whether three's tone-mapping chunk carries the film yet. */
export function directFilmInstalled (): boolean {
  return ShaderChunk.tonemapping_pars_fragment.includes('scapeFilm')
}

/**
 * Develop the frame inside the materials: the film, then the ACES curve, as
 * the renderer's tone mapping. Global, because the chunk is, and idempotent;
 * it must run before the first program compiles. With `direct` false the
 * renderer keeps the plain ACES curve (a post chain grades in its lens).
 */
export function installDirectFilm (renderer: WebGLRenderer, direct: boolean): void {
  if (!directFilmInstalled())
    ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment
      .replace(IDENTITY_TONE_MAPPING, DIRECT_TONE_MAPPING)

  renderer.toneMapping = direct && directFilmInstalled() ? CustomToneMapping : AgXToneMapping
}

// perf: ~85 scalar operations per fragment in programs the tier already
// links (the eye ~15, the grade ~46, the vignette and the grain the rest); no target, no
// pass, no texture, one vec3 varying. The chain's lens loses a 3d fetch
// and the app a 144 kB cube and its cpu bake.

/**
 * How hard a full camera develops the film: contrast, chroma, dye and the split
 * tone at `look.lens` 1. It was `look.intensity`, a config leaf nobody turned
 * apart from the row; it is the stock's, now, like the vignette and the grain.
 */
export const FILM_GRADE = 0.78

type CameraLook = { lens: number }

/**
 * How hard the film is developed, read off the one camera row: the grade and
 * the glass are one decision — how much of a camera stands between the place
 * and the eye. Over one the row adds glass, never more grade; at zero the frame
 * is a raw sensor.
 */
export function gradeAmount (look: CameraLook): number {
  return FILM_GRADE * clamp01(look.lens)
}

/**
 * How much light the glass scatters: the bloom, the streak, and the rays the
 * deck's gaps throw. The same row, because a lens with no glass in it scatters
 * nothing either, and a dirtier lens is more of it — over one it keeps rising.
 * It was `look.glare`, a config leaf that only ever multiplied this one.
 */
export function glareAmount (look: CameraLook): number {
  return Math.max(0, look.lens)
}
