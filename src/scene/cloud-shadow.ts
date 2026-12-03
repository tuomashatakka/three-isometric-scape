import { Vector2 } from 'three'
import type { IUniform } from 'three'
import { WEATHER_BANK_GLSL, weatherBankDrift, weatherBankTile } from './weather-bank.ts'
import type { LiveConfig } from './config.ts'
import { createDaylight } from './daylight.ts'
import { FRAME_GLSL, repeatKeepGlsl } from './frame.ts'
import type { Vec2 } from './landscape/path.ts'
import type { TextureCatalogue } from './textures/catalogue.ts'
import { UNTILE_GLSL } from './textures/untile.ts'
import type { WindState } from './wind.ts'
import { hypot } from './hypot.ts'
import { frontVeil } from './exposure.ts'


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
 * The shadow the deck overhead lays on everything under it.
 *
 * It used to live inside `props/material.ts`, as four uniforms and two lines of
 * glsl that only the ground and the foliage could reach — which is why the
 * archipelago's cloud shadows stopped dead at the waterline. Better than four
 * fifths of every wide frame of this scape is water, so the one system that is
 * supposed to move light across the whole map was drawing on the smallest part
 * of it, and a shadow crossing a coast simply went out.
 *
 * So it is a module, and what it owns is the *placement*: one texture, one
 * scale, one drift and one darkness, held as shared `IUniform` instances that
 * every program reading them is handed. Sharing the instances rather than the
 * numbers is the whole of the discipline here — two records written from the
 * same config each frame would be right almost always, and wrong on exactly the
 * frame where one of them is written and the other is not.
 *
 * Two things came with the move, and neither is a decoration:
 *
 * - **the shadow goes where the light puts it.** A cloud at
 *   `atmosphere.cloudHeight` over a coast at 68° north throws its shadow a long
 *   way downsun — two hundred metres at the floor the key light's elevation is
 *   held at — and swings it round the compass through the day. The old lookup
 *   was the map read straight off world `xz`, which is a cloud shadow with the
 *   sun directly overhead and nowhere else, at a latitude where the sun is never
 *   directly overhead.
 * - **it goes out when there is nothing to cast it, and nothing to cast it
 *   with.** `atmosphere.cloudCover` at zero is a clear sky, and a clear sky that
 *   still dapples the ground is the kind of bug a picture cannot show you. Nor
 *   can a cloud shadow be darker than the light it is subtracting: the term
 *   rides `day + moon`, so a new-moon midnight is lit by starlight and evenly.
 *
 * Pure enough to test: {@link shadowThrow} and {@link shadeAmount} are the two
 * decisions, both of them arithmetic on numbers, and `scape:map` reads the same
 * pair to report what the shadow is doing at an hour no still can distinguish.
 */
export interface CloudShadow {

  /**
   * The four uniforms every program that takes the shadow reads.
   *
   * Handed to `three` by reference, so the ground material, the foliage
   * material and both lake programs are looking at one set of numbers.
   */
  uniforms: Record<string, IUniform>

  /** What the shadow is doing right now. The instrument, and the test's subject. */
  state: CloudShadowState

  /**
   * Advance the drift and re-place the shadow under the key light. Allocation-free.
   * `fall` is the front's (`WeatherState.fall`): under a shut front there is no sun left for a cloud to block.
   */
  update(wind: WindState, fall?: number): void
}

export interface CloudShadowState {

  /** How dark the shadow is, 0..1 — `cloudShadow` weighed by the cover and the light. */
  shade: number

  /** How far downsun the shadow lands from the cloud that casts it, in metres. */
  reach: number

  /** Which way it is thrown, in radians, in the same frame as a wind bearing. */
  bearing: number
}

/**
 * Cloud-map uv travelled per unit of wind travel.
 *
 * Measured rather than chosen: the deck used to scroll at `elapsed *
 * cloudSpeed * 0.06`, and the default wind travels at `speed * strength` =
 * 1.215 per second, so 0.05 lands the shadow at the rate it has always had.
 */
const DRIFT = 0.05

/**
 * How much light a full cloud takes away, as a share of what is under it.
 *
 * The other end of the `mix` in {@link CLOUD_SHADOW_GLSL}. Darkening before
 * lighting is not physically a shadow, but at this scale it reads as one for
 * the cost of a single texture fetch — and unlike a real shadow caster it costs
 * nothing per light and never aliases.
 *
 * It was 48 %, and it went up with {@link CLOUD_CUT} rather than on its own:
 * a *haze* laid over everything cannot carry much contrast, because whatever it
 * takes it takes from the whole frame and the eye reads that as the scene
 * simply being darker. A cut field has gaps, and ground in a gap is fully lit,
 * so the contrast has somewhere to be measured against. 70 % is still short of
 * what a real cumulus does — the direct beam is most of a sunny day's light —
 * and it is as far as an albedo multiply can honestly go before the shadowed
 * half stops reading as ground.
 */
const TAKEN = 0.7

/**
 * Where the noise field stops being sky and starts being cloud.
 *
 * The deck overhead has always thresholded its field — `bakeClouds` cuts here
 * and fades over {@link CLOUD_EDGE} — and the reason is written down beside it:
 * a cloud read from underneath has to have **gaps**, or it is a grey filter
 * over the frame rather than weather. The shadow never applied that cut. It
 * multiplied the raw field, which is four octaves of noise spanning about two
 * thirds of nought-to-one around a mean of a half, so what it laid on the
 * archipelago was an even haze that went slightly darker in places: 74 % of a
 * 520 m frame moved by it, and by no more than **ten levels of 255** at the
 * worst pixel in the frame.
 *
 * Cutting it is what turns that into a shadow with an edge, and it costs one
 * `smoothstep` on a fetch already being made. It also settles the polarity: the
 * deck draws cloud *above* the cut, so above the cut is now where the ground
 * goes dark, and a deck and its shadow finally agree about which part of the
 * sky is cloud.
 *
 * The two constants live here rather than in `clouds.ts` because this is the
 * module both readers can import — `scape:map` reads this file and draws with
 * nothing but bun, and `clouds.ts` bakes a texture. See the changelog's
 * follow-up: they are one cut over two bakes, not yet one sky.
 */
export const CLOUD_CUT  = 0.55
export const CLOUD_EDGE = 0.22

/**
 * The repeat counts the cloud tile is let go between (see `frame.ts`), kept
 * whole to six tiles a frame and gone by sixteen. Past that the wide frame
 * reads the weather bank and the billows heaped on it ({@link cloudHeap}).
 */
export const CLOUD_REPEATS = [ 6, 16 ] as const

/**
 * The billows a cloud is heaped of, as the metres one tile of the billow map
 * (the sea's slope-carrying `water.wave`) spans: a cumulus cell, and the
 * turrets on it.
 *
 * They were the deck's alone. The shadow on the ground and the image in the sea
 * read the bank cut with a wide soft spread, so the wide frames drew a crisp,
 * turreted cloud over a blurred grey blot of a shadow and a smeared smudge of a
 * reflection — three readers of one sky that disagreed about its shape. The
 * heap is in the shared field now: every cloud, its shadow and its image are
 * the same cells and turrets in three places.
 */
export const BILLOW_TILES = [ 340, 117 ] as const

/** The share of each billow scale in the heap. */
export const BILLOW_MIX = [ 0.64, 0.36 ] as const

/**
 * How far the billows move the field the cut is taken on: the edge's
 * cauliflower. More in the wide frame, where the field under it is the smooth
 * bank alone; less where the cloud map's own detail is resolved.
 */
export const BILLOW_WIDE = 0.34
export const BILLOW_NEAR = 0.16

/** How much one unit of billow slope tilts a cloud top's facet: the turrets' relief (the deck's light). */
export const BILLOW_RELIEF = [ 4.5, 3.0 ] as const

/**
 * The heaped field, for the raw field, the heap of billows on it (`billow`,
 * centred on zero) and how much of the cloud map the frame resolves (`keep`):
 * the glsl's `scapeCloudHeap(ground).x`.
 */
export function cloudHeap (raw: number, billow: number, keep: number): number {
  return raw + (BILLOW_WIDE + (BILLOW_NEAR - BILLOW_WIDE) * keep) * billow
}

/**
 * The cloud standing over a point, 0..1, as the shadow and the mirror see it:
 * the heap cut at {@link CLOUD_CUT} over {@link CLOUD_EDGE}, at every zoom. The
 * wide frame used to widen the cut instead, standing in for the detail it
 * could not resolve; the billows are that detail now.
 */
export function cloudField (raw: number, billow: number, keep: number): number {
  const t = Math.min(1, Math.max(0, (cloudHeap(raw, billow, keep) - CLOUD_CUT) / CLOUD_EDGE))

  return t * t * (3 - 2 * t)
}

/**
 * The share of the haze's light a cloud's shadow takes from the air standing in
 * it, relative to what it takes from the ground under it.
 *
 * The shadow darkened albedos and nothing else, and in the frames that show
 * the most cloud — the archipelago, where the camera looks down through four
 * hundred metres of air — almost nothing a pixel shows is albedo: the sea is
 * its mirror and the haze between it and the eye (zeroing the haze moved 99 %
 * of the `default` frame; zeroing the shadow moved 0.3 %). A photograph of a
 * coast from the air reads its cloud shadows as dark slate patches on the sea
 * because the *air* in the shadow is out of the sun: its single scatter, most
 * of a clear day's airlight, is gone, and only the skylight it scatters is
 * left. So the haze's colour is shaded by the shadow over the fragment too —
 * three-fifths as hard as the ground, the sun's share of the airlight.
 */
export const AIR_SHADE = 0.6

/** The air's shade for a ground shade (\`scapeCloudShade\`'s 0..1): the glsl's twin. */
export function airShade (groundShade: number): number {
  return 1 - AIR_SHADE * (1 - Math.min(1, Math.max(0, groundShade)))
}

/**
 * The line a program that takes the shadow adds after its pars, naming the
 * local its main holds the ground's shade in: the fog chunk (aerial.ts) shades
 * the haze's colour by it. A program without it fogs as before.
 */
export const AIR_SHADE_DEFINE = (local: string): string =>
  `#define SCAPE_AIR_SHADE ( 1.0 - ${AIR_SHADE.toFixed(2)} * ( 1.0 - ${local} ) )`

/**
 * The height the cloud deck is *drawn* at, in metres over the waterline — not
 * the height its shadow is thrown from (\`atmosphere.cloudHeight\`).
 *
 * They were one number, 34 m, and that put every shadow in the archipelago
 * frame under its own cloud: at the hours the tour shoots, a 34 m base throws
 * its shadow seventy metres, a few pixels of a 1400 m frame, and the deck hid
 * nearly all of it — zeroing the shadow moved 0.3 % of the \`default\` frame. A
 * cumulus base over a coast is a kilometre and more up and throws its shadow
 * that far; the scape is too small for that, and its base is 150 m, which
 * throws a cloud's shadow clear of the cloud at the wide frames' hours, so each
 * cloud stands beside the slate patch it casts on the sea and the land.
 *
 * But an orthographic frame cannot see how high a sheet is — the deck already
 * slides along the view axis to clear the hills (\`deckLift\`) without a pixel
 * moving — and the sheets that *draw* the sky (the deck, the shafts' column,
 * the bolt, the starfield and the aurora held above it) are sized to a camera
 * that stands eighty metres up at full zoom-out. So they keep the drawn height,
 * and only where the light puts the shadow takes the base.
 */
export const DRAWN_DECK = 34

/** The deck's drawn height for a cloud base: the base, held down to {@link DRAWN_DECK}. */
export function drawnDeck (cloudHeight: number): number {
  return Math.min(Math.max(0, cloudHeight), DRAWN_DECK)
}

/** Below this the throw is a divide by nothing. The key light never reaches it. */
const MIN_LIFT = 1e-3

/**
 * Where the shadow of a cloud lands, relative to the cloud, in metres.
 *
 * A straight projection along the key light: the horizontal run over the
 * vertical rise, times the height the cloud is at, pointed the other way from
 * the light. The arguments are the key direction's components rather than an
 * elevation and a bearing, because the ratio is all that is used and a ratio is
 * scale-invariant — the runtime hands the normalised `DaylightState.direction`
 * and `scape:map` hands the same three numbers before they were normalised,
 * and the two agree exactly.
 *
 * It cannot run away, and that is the light's doing rather than a clamp here:
 * `daylight.ts` holds the key direction's `y` at its own `KEY_FLOOR`, so the
 * longest throw a 34 m deck can have is about 210 m.
 */
export function shadowThrow (
  dirX:        number,
  dirY:        number,
  dirZ:        number,
  cloudHeight: number,
  into:        Vec2 = { x: 0, z: 0 },
): Vec2 {
  const lift = Math.max(dirY, MIN_LIFT)

  into.x = -dirX / lift * cloudHeight
  into.z = -dirZ / lift * cloudHeight

  return into
}

/**
 * How dark the shadow is this instant, 0..1.
 *
 * Three numbers, and every one of them can take it to nothing on its own: the
 * authored darkness, the cover that says whether there is any cloud up there,
 * and the light there is to block. There is no flag beside them, for the reason
 * nothing else in this scape has one — an effect is off when its strength is
 * zero.
 *
 * `veil` is the front's ({@link frontVeil}): the share of the key a falling
 * squall has already taken. The shadow is cast by the sun, and the albedo it
 * darkens is lit by the sky too, so a cloud kept printing its full shade on a
 * yard the front had already turned to grey light — the patches of shade
 * under an overcast that read as dirt on the ground. They fade with the sun
 * they block.
 *
 * `moon` is in the same share-of-the-noon-sun units `day` is, so a full moon
 * throws a shadow about a sixth as dark as noon's, which is roughly what a
 * bright moon does to a snow field.
 */
export function shadeAmount (
  shadow: number,
  cover:  number,
  day:    number,
  moon:   number,
  veil = 0,
): number {
  const light = Math.min(1, Math.max(0, day + moon)) * (1 - Math.min(1, Math.max(0, veil)))

  return Math.max(0, shadow) * Math.min(1, Math.max(0, cover)) * light
}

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

/** A cloud base's brightness against the horizon's, and the share of the key light its flanks catch. */
export const MIRROR_CLOUD_BASE = 0.92
export const MIRROR_CLOUD_LIT  = 0.14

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

/**
 * The lookup, declared once and compiled into four programs.
 *
 * A function rather than a statement because the two callers hold the world
 * position in differently named varyings — `vScapeGround` on the ground and
 * `vWaterGround` on the lake — and the alternative to a parameter is the same
 * three lines written twice and drifting apart. It is in the *lite* lake as
 * well as the full one, verbatim, for the reason the whitecaps are: the capture
 * harness pins `--tier mobile`, so an effect the cheap program cannot draw is
 * an effect no still in this repository can show.
 */
export const CLOUD_SHADOW_GLSL = /* glsl */`
  uniform sampler2D uCloudMap;
  uniform vec2 uCloudOffset;
  uniform float uCloudScale;
  uniform float uCloudStrength;
  uniform float uCloudCover;
  uniform vec2 uCloudThrow;
  uniform sampler2D uBillowMap;
${WEATHER_BANK_GLSL}
${UNTILE_GLSL}
${FRAME_GLSL}
  // How much of the deck's map is resolved in this frame: 0 in the wide frame,
  // which reads the bank alone. Uniform across the frame.
  float scapeCloudKeep () {
    return ${repeatKeepGlsl('scapeFrameMetres() * uCloudScale', CLOUD_REPEATS)};
  }

  // The field before it is cut into cloud, 0..1 — the deck reads its slope as
  // the relief of a cloud's top (clouds.ts).
  float scapeCloudRaw (vec2 ground) {
    float keep   = scapeCloudKeep();
    float detail = 0.5;

    // Uniform across the frame, so the wide frame skips both fetches.
    if (keep > 0.0)
      detail = mix(0.5, scapeUntiled(uCloudMap, ground * uCloudScale + uCloudOffset), keep);

    return clamp(detail + scapeWeatherBank(ground), 0.0, 1.0);
  }

  // The heap, at the cloud's own drift (\`ground\` already carries the throw
  // the offset takes off, so the billows ride with the field they heap):
  // x the heaped field, y the billow (centred on zero), zw the billows' slope
  // weighted by their relief. Mipmapped, so a turret the frame cannot resolve
  // averages to nothing rather than to grit.
  vec4 scapeCloudHeap (vec2 ground) {
    vec2 drift   = ground + uCloudOffset / uCloudScale;
    vec4 cell    = texture2D(uBillowMap, drift * ${(1 / BILLOW_TILES[0]).toFixed(6)});
    vec4 turret  = texture2D(uBillowMap, drift * ${(1 / BILLOW_TILES[1]).toFixed(6)} + vec2(0.37, 0.71));
    float billow = 2.0 * (${BILLOW_MIX[0].toFixed(2)} * cell.r + ${BILLOW_MIX[1].toFixed(2)} * turret.r - 0.5);
    vec2 slope   = (cell.gb - 0.5) * ${BILLOW_RELIEF[0].toFixed(2)} + (turret.gb - 0.5) * ${BILLOW_RELIEF[1].toFixed(2)};
    float lean   = mix(${BILLOW_WIDE.toFixed(2)}, ${BILLOW_NEAR.toFixed(2)}, scapeCloudKeep());
    return vec4(scapeCloudRaw(ground) + lean * billow, billow, slope);
  }

  // The cloud standing over \`ground\`, 0..1: the heap cut into cloud. Where
  // the cloud *is* rather than where its shadow lies — the deck draws it at
  // its own place with \`uCloudThrow\` added back (clouds.ts).
  float scapeCloudField (vec2 ground) {
    return smoothstep(${CLOUD_CUT.toFixed(2)}, ${(CLOUD_CUT + CLOUD_EDGE).toFixed(2)}, scapeCloudHeap(ground).x);
  }

  float scapeCloudShade (vec2 ground) {
    return mix(1.0, 1.0 - ${TAKEN.toFixed(2)} * scapeCloudField(ground), uCloudStrength);
  }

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

/**
 * The shadow, wired to the config and to the sky.
 *
 * It keeps a daylight sampler of its own, the way `water.ts` and
 * `atmosphere.ts` do. That is not a second opinion about what time it is:
 * `Daylight.sample` is a pure function of `daylight.time` and `season.time`, so
 * every sampler in the scape returns the same sky for the same instant, and the
 * alternative — threading a published state down through the landscape's build
 * order — buys nothing for the coupling it costs.
 */
export function createCloudShadow (
  config:   LiveConfig,
  textures: TextureCatalogue,
): CloudShadow {
  const daylight                   = createDaylight(config)
  const offset: IUniform<Vector2>  = { value: new Vector2() }
  const scale: IUniform<number>    = { value: 1 / Math.max(1, config().atmosphere.cloudScale) }
  const strength: IUniform<number> = { value: 0 }
  const cover: IUniform<number>    = { value: 0 }
  const throwBy: IUniform<Vector2> = { value: new Vector2() }

  // The weather the cloud is in, at a tile wider than the world. The second read
  // of the same map, and the reason the sky stopped repeating — see
  // `weather-bank.ts`.
  const bankOffset: IUniform<Vector2>      = { value: new Vector2() }
  const bankScale: IUniform<number>        = { value: 1 / weatherBankTile(config().archipelago.worldSize) }
  const bank: IUniform<number>             = { value: 0 }
  const uniforms: Record<string, IUniform> = {

    // Asked for by name rather than baked here. Every map in the scape is in
    // `textures/catalogue.ts`, which is what keeps this one provably a
    // different noise from the ground grain it is multiplied into.
    uCloudMap:          { value: textures.get('sky.cloudShadow') },
    uCloudOffset:       offset,
    uCloudScale:        scale,
    uCloudStrength:     strength,
    uCloudCover:        cover,
    uCloudThrow:        throwBy,
    uBillowMap:         { value: textures.get('water.wave') },
    uWeatherBankOffset: bankOffset,
    uWeatherBankScale:  bankScale,
    uWeatherBank:       bank,
  }

  const state: CloudShadowState = { shade: 0, reach: 0, bearing: 0 }
  const throwAt: Vec2           = { x: 0, z: 0 }

  return {
    uniforms,
    state,

    update (wind, fall = 0) {
      const { atmosphere, weather: { rain: weatherRain }} = config()
      const sky                                           = daylight.sample(config().daylight.time, config().season.time)
      const tile                                          = 1 / Math.max(1, atmosphere.cloudScale)
      const bankTile                                      = weatherBankTile(config().archipelago.worldSize)

      shadowThrow(
        sky.direction.x,
        sky.direction.y,
        sky.direction.z,
        atmosphere.cloudHeight,
        throwAt,
      )

      // The deck's own drift, off the scape's one wind — which is what finally
      // put a cloud and the shadow it casts on the same heading — plus the
      // throw, which is where the light is standing rather than where the wind
      // is going. Subtracted rather than added: the uv is the *cloud* the
      // ground wants, so ground shaded by a cloud thrown 200 m downsun has to
      // read the map 200 m back upsun of itself.
      const drift = atmosphere.cloudDrag * wind.travel * DRIFT

      offset.value.set(
        wind.dirX * drift - throwAt.x * tile,
        wind.dirZ * drift - throwAt.z * tile,
      )

      // The bank rides the same wind and takes the same throw — a front over the
      // island shades the ground downsun of it, exactly as the cloud in it does
      // — but it is scrolled in its own tile, because a uv is a share of a tile
      // and these two tiles differ by a factor of thirty.
      const banked = weatherBankDrift(atmosphere.cloudDrag, wind.travel, bankTile)

      bankOffset.value.set(
        wind.dirX * banked - throwAt.x / bankTile,
        wind.dirZ * banked - throwAt.z / bankTile,
      )

      bankScale.value = 1 / bankTile
      bank.value      = Math.max(0, atmosphere.weatherBank)
      scale.value     = tile
      strength.value  = shadeAmount(
        atmosphere.cloudShadow,
        skyCover(atmosphere.cloudCover, weatherRain),
        sky.day,
        sky.moon,
        frontVeil(fall),
      )

      cover.value = skyCover(atmosphere.cloudCover, weatherRain)
      throwBy.value.set(throwAt.x, throwAt.z)

      state.shade   = strength.value
      state.reach   = hypot(throwAt.x, throwAt.z)
      state.bearing = Math.atan2(throwAt.x, throwAt.z)
    },
  }
}

// perf: five texture fetches per fragment on four programs — two for the
// detail, because a single read of it is a lattice (see `textures/untile.ts`),
// skipped in the wide frame, the bank, and two billow reads off the sea's own
// wave map (already uploaded, so the extra reads cost fetches and no upload) — and nothing per frame but two `Vector2`s, four floats and one
// allocation-free sky sample. The map itself belongs to the catalogue, so
// nothing here is uploaded or freed. Ungated on every tier on purpose: a mobile
// sky that repeats sixteen times across the frame is the broken-looking cheap
// version rather than a cheap one.
