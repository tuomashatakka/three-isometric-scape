import {
  Color,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderChunk,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import type { IUniform, Texture, WebGLProgramParametersWithUniforms } from 'three'
import { AIR_SHADE_DEFINE, CLOUD_SHADOW_GLSL } from '../cloud-shadow.ts'
import { WEATHER_BANK_GLSL } from '../weather-bank.ts'
import { skyGloss } from '../sky-light.ts'
import type { CloudShadow } from '../cloud-shadow.ts'
import type { LiveConfig, ScapeConfig } from '../config.ts'
import { createDaylight, keyShare, sunHeight } from '../daylight.ts'
import type { AtmosphereQuality } from '../quality.ts'
import type { SeasonState } from '../season.ts'
import type { TextureCatalogue } from '../textures/catalogue.ts'
import { UNTILE_GLSL } from '../textures/untile.ts'
import { RIPPLE_REPEATS, SLICK_GLASS, SLICK_BODY_GLSL, SLICK_RIPPLE_GLSL, SLICK_ROUGHNESS_GLSL, seaChopGlsl, setSlick } from './water-slick.ts'
import type { WeatherState } from '../weather.ts'
import type { TideState } from '../tide.ts'
import type { WindState } from '../wind.ts'
import type { BoatWakeEmitter } from './boats.ts'
import type { HeightField } from './height.ts'
import { LAYER } from '../layers.ts'
import { WATER_ROOST_GLSL, roostAmount } from './roost.ts'
import { MAX_DEPTH, bakeShoreMask } from './shore-mask.ts'
import { COASTLINE_GLSL, coastUniforms } from './coastline.ts'
import type { FarShore } from './farshore.ts'
import { WATER_CAPS_GLSL, setCaps } from './water-caps.ts'
import { WATER_ICE_GLSL } from './water-ice.ts'
import { WATER_SHELTER_GLSL, bakeShelterMask } from './shelter.ts'
import { SWELL_TILT_GLSL, WATER_SWELL_FACES_GLSL, WATER_SWELL_GLSL, breakerDepth, setSwell, swellRate, swellWavenumber } from './swell.ts'
import { BOAT_WAKE_GLSL } from './water-wake.ts'
import {
  CAUSTIC_RATE,
  WATER_CAUSTIC_FRAGMENT,
  WATER_CAUSTIC_GLSL,
  causticStrength,
} from './water-caustics.ts'
import { THREE_F0, WATER_BODY_GLSL, WATER_F0 } from './water-body.ts'
import { EYE_GLSL, eyeLights, repeatKeepGlsl } from '../frame.ts'
import {
  WATER_REFLECTION_FRAGMENT,
  phosphorAmount,
  moonGlint,
  sunGlint,
  trackAmount,
} from './water-gleam.ts'


/**
 * The lake.
 *
 * One plane, gently swelling. Everything that makes it read as water happens
 * in the shader: depth tint and a foam band from a baked shore mask, a rolling
 * swell in the vertex stage, and a field of sun glints struck from two
 * decorrelated noise fetches — that speckle is what the surface reads as from
 * any orbit angle, where a specular lobe alone only reads from one.
 *
 * The year reaches it through one uniform. Winter shuts the shallows first and
 * works outward, and everywhere the ice takes hold the surface gives up its
 * swell, its ripple, its foam and its glitter — all of which is the same
 * bathymetry the depth tint was already reading, so the freeze costs no fetch
 * the lake was not making anyway.
 *
 * The wind reaches it the same way. The swell runs with the wind, so a coast is
 * in the surf when the sea is travelling *into* it — and which way a coast faces
 * is baked into the mask's spare channels rather than differenced per fragment.
 * See `shore-mask.ts` and `WATER_SURF_GLSL`.
 */
export interface Water {
  mesh: Mesh

  /**
   * Draw the sea at a phase of its own clock, and take the wind, the year's
   * freeze and the weather's chop. Allocation-free.
   *
   * The clock is the **caller's**, which it was not until the shore learned to
   * wet itself: the lake used to integrate the swell off `elapsed` and nothing
   * else could see where the sea had got to. The swash on the beach is the same
   * train arriving, so it has to read the same phase — and the way to give two
   * readers one number is one authority above both of them rather than a
   * getter on one of them. `landscape/index.ts` owns it now.
   */
  update(
    phase: number,
    wind: WindState,
    tide: TideState,
    season: SeasonState,
    weather: WeatherState,
    wakes?: readonly BoatWakeEmitter[],
  ): void

  dispose(): void
}

const MAX_BOAT_WAKES = 3

/**
 * How far a wave train advances through its own crest spacing, per metre of
 * wind travel.
 *
 * A rate, and therefore one that has to be able to stop: it is carried by
 * `wind.travel`, which is the scape's one integrated distance and dies with
 * either `wind.speed` or `wind.strength`. A surf line running on `elapsed`
 * would be somewhere else in every frame of a capture, whatever the still put
 * the rest of the scape into.
 */
const SURGE_RATE = 0.22

/** Metres between the crests marching in on a coast. */
const SURGE_SPACING = 46

/**
 * The surf band's reach, in the mask's fractions of `MAX_DEPTH`: the depth the
 * sea's own swell breaks in (`breakerDepth`), so the band follows the state.
 */
type WaterType = { waveHeight: number, state: number, swellShoal: number }

function surfReach (water: WaterType): number {
  return breakerDepth(water.waveHeight, water.state, water.swellShoal) / MAX_DEPTH
}

/**
 * Ripple-map UV travelled per unit of wind travel.
 *
 * Measured, not chosen. The offset used to advance at `elapsed * 0.014` and the
 * default wind travels at `speed * strength` = 1.215 per second, so 0.0115
 * leaves the sea's texture moving at the rate it always did.
 */
const RIPPLE_DRIFT = 0.0115


/**
 * The bathymetry, shared verbatim by both stages, for the same reason the swell
 * is.
 *
 * The one texture fetch in here is the bathymetry mask, which the vertex stage
 * did not previously read. That is a vertex texture fetch on at most 16k
 * vertices — the whole lake is one plane of 24 to 128 segments a side — against
 * a mask with no mipmaps and linear filtering, so there is no derivative to go
 * looking for and nothing to stall on.
 *
 * The freeze that reads it went out to `water-ice.ts` when the pack ice started
 * reading the same front from the cpu — see {@link WATER_ICE_GLSL}. The
 * uniforms stay the lake's; both chunks are pasted into one program and the
 * order is: this, then the ice.
 */
const SHORE_GLSL = /* glsl */`
  uniform sampler2D uShoreMap;
  uniform float uShoreScale;
  uniform float uTide;
${COASTLINE_GLSL}
  /**
   * The whole mask, in one read: depth in r, the seaward bearing in gb.
   *
   * Both stages go through here rather than sampling the channels they happen
   * to want, because a driver will only collapse two reads of one sampler at
   * one uv if they are literally the same fetch. See shore-mask.ts.
   *
   * The tide goes in here and nowhere else. The mask is baked against mean
   * water, so a flood is the same map read one offset deeper — and every
   * consumer downstream, the tint and the trim and the breakers and the ice
   * front and the net on the bottom, walks up the beach together because none
   * of them ever sees an untided depth. An add on a fetch the surface was
   * already making: no second tap, and nothing for a tier gate to take away.
   */
  vec4 scapeShore (vec2 ground) {
    // The far coast stands outside the mask: its bed is a strip read by
    // bearing (coastline.ts), and the shallower of the two is the bed.
    vec4 shore = scapeCoastline(ground, texture2D(uShoreMap, ground * uShoreScale + 0.5));

    shore.r = max(0.0, shore.r + uTide);

    return shore;
  }

  float scapeDepth (vec2 ground) {
    return scapeShore(ground).r;
  }
`

const WATER_PARS_VERTEX = /* glsl */`
  varying vec2 vWaterGround;
  uniform sampler2D uCloudMap;
${WEATHER_BANK_GLSL}
${WATER_SWELL_GLSL}
${SHORE_GLSL}
${WATER_SHELTER_GLSL}
${WATER_ICE_GLSL}
`

/**
 * The swell, banked.
 *
 * The bank is read in world metres off the model matrix rather than off
 * `transformed.xz`, unlike everything else in this displacement: the sea's own
 * fields are the lake's business and its plane is its own frame, but the weather
 * is the scape's and the fragment stage — and the cloud deck, and the mist, and
 * the four ground programs — all read it in the one world frame. A swell banked
 * in plane space would be a sea that got up somewhere other than under the
 * squall that raised it.
 *
 * One vertex texture fetch, on a plane of at most 128 segments a side, beside
 * the bathymetry fetch this stage already makes. See `scene/weather-bank.ts`.
 */
const WATER_SWELL_VERTEX = /* glsl */`
  #include <begin_vertex>

  // One fetch, three readers: the freeze, the shelf gain and the ice. The depth
  // was already being read here for the freeze; taking the whole mask instead of
  // its red channel costs nothing and is what lets the displacement stand up
  // over a bank rather than crossing it flat.
  vec4 swellShore = scapeShore(transformed.xz);
  float swellIce = scapeIce(transformed.xz, swellShore.r);
  vec2 swellGround = (modelMatrix * vec4(transformed, 1.0)).xz;

  // The lee, on the wave itself. A vertex texture fetch beside the bathymetry
  // one this stage was already making, on a plane of at most 128 segments a
  // side — and the one place the calm has to be applied, because a sea that
  // lay down only in the fragment's shading would be a plane standing up in
  // the silhouette and flat in its colour. See shelter.ts.
  float swellCalm = scapeShelterCalm(scapeShelter(transformed.xz));

  transformed.y += scapeWave(transformed.xz, scapeShoal(swellShore.r) * swellCalm) *
    uWaveHeight * (1.0 - swellIce) * scapeWeatherSwell(swellGround);
`

const WATER_WORLD_VERTEX = /* glsl */`
  #include <project_vertex>
  vWaterGround = (modelMatrix * vec4(transformed, 1.0)).xz;
`


/**
 * The surf.
 *
 * A coast is either in the sea's way or behind it, and until this the scape
 * drew both the same: a thin foam trim at the waterline, the same width and the
 * same white the whole way round every island, on the sheltered side of a
 * headland as much as on the side taking the weather. Which is the one thing a
 * coastline never looks like.
 *
 * Three parts, and none of them costs a fetch:
 *
 * **exposure** is the mask's baked seaward bearing against the direction the
 * swell is travelling. The swell runs with the wind — there is one wind in this
 * scape and this is a consumer of it, not a second one — so a shore facing into
 * the wind is white and its lee is calm, and veering the wind moves the surf
 * round the island rather than fading it.
 *
 * **the band** is depth, out to `uSurfDepth`. Breakers are what a swell does
 * when it feels the bottom, so the width of the white water is the width of the
 * shelf, which is why a shallow bay wears a broad wash and a rock that falls
 * away sheer wears a narrow collar. That falls out of the bathymetry for free;
 * nothing here had to be authored per island.
 *
 * **the surge** is a wave train marching in along the swell's own heading, so
 * the white water arrives in sets rather than hanging at one contour. Its phase
 * is `wind.travel`, the scape's shared integrated distance — a rate that can
 * reach zero, which is what makes the surf photographable.
 */
const WATER_SURF_GLSL = /* glsl */`
  uniform vec2 uSwell;
  uniform float uSurf;
  uniform float uSurfDepth;
  uniform float uSurfExposure;
  uniform float uSurgePhase;

  /**
   * How hard it is breaking here, 0..1.
   *
   * The caller passes in the mask fetch it has already made rather than this
   * taking one of its own: the surf is meant to be free, and a second texture2D
   * at the same uv is how free becomes a tap the cheap tier cannot afford.
   */
  float scapeSurf (vec2 ground, vec4 shore, float depth) {
    if (uSurf <= 0.001)
      return 0.0;

    vec2 seaward = shore.gb * 2.0 - 1.0;

    // Bilinear filtering shortens the decoded vector between texels and open
    // sea leaves it at zero length, so this is a bearing *and* a weight: the
    // surf fades out where the mask has no shore to point away from.
    float facing = clamp(-dot(seaward, uSwell), 0.0, 1.0);

    // Hard against the bank and thinning out to the reach, rather than a ramp
    // across the whole shelf: broken water piles up where the wave finally
    // trips, and a linear falloff spreads the same white so evenly that the
    // band reads as a tinted contour instead of as surf.
    float shelf = smoothstep(uSurfDepth, 0.0, depth);
    float surge = 0.5 + 0.5 * sin(dot(ground, uSwell) * ${(Math.PI * 2 / SURGE_SPACING).toFixed(5)} + uSurgePhase);

    // The lip. Nothing is painted on the last few centimetres of water, where
    // the plane is already fading out against the sand — surf drawn there is a
    // white fringe on dry ground.
    return smoothstep(0.0, 0.02, depth) * shelf * sqrt(shelf) *
      mix(1.0, facing, uSurfExposure) * mix(0.34, 1.0, surge) * uSurf;
  }
`

/**
 * Foam is opaque, and the water it stands on is not.
 *
 * The shore end of the plane deliberately fades out — the alpha ramp above is
 * what stops the lake being painted over dry ground — so a surf band mixed into
 * the albedo alone arrives at the bank as a wash at half strength, against wet
 * sand, under the fog. Which is exactly where breaking water is *most* opaque:
 * it is air in water, and you cannot see the bottom through it. So the break
 * lifts the alpha back.
 *
 * The race lifts it for the same reason and needed it more, because a gate is
 * by construction a narrow piece of water between two banks and therefore
 * shallow the whole way across: the first build mixed the overfalls into the
 * albedo only, and most of the white went straight back out through the alpha
 * ramp it was standing on.
 */
const WATER_SURF_ALPHA = /* glsl */`
  diffuseColor.a = max(diffuseColor.a, max(breakers, roost) * 0.94);
`

const WATER_PARS_FRAGMENT = /* glsl */`
${CLOUD_SHADOW_GLSL}
${UNTILE_GLSL}
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyTop;
  uniform sampler2D uRippleMap;
  uniform sampler2D uWaveMap;
  uniform vec2 uRippleOffset;
  uniform vec3 uFoam;
  uniform vec3 uIce;
  uniform float uRippleScale;
  uniform float uRippleStrength;
  uniform float uSparkleScale;
  uniform float uSparkle;
  uniform vec3 uSunDir;

  // The light the sun is putting on the water, which is what the net on the
  // bottom is drawn in — see \`water-caustics.ts\`.
  uniform vec3 uSunColor;

  // The face of whatever is at the far end of the specular lobe, and
  // deliberately not the light that body delivers. See the crossfade in
  // \`update\`.
  uniform vec3 uTrackColor;

  // How much of a specular track the key light lays on the water, whichever
  // body it is coming from — see \`trackAmount\` in \`water-gleam.ts\`. It was
  // \`uDay\`, which is why the sound stayed black under a moon that was already
  // being aimed at.
  uniform float uTrack;
  uniform float uMirror;

  uniform float uPhosphor;
  uniform vec3 uPhosphorColor;
  varying vec2 vWaterGround;
${WATER_SWELL_GLSL}
${WATER_SWELL_FACES_GLSL}
${EYE_GLSL}
${SHORE_GLSL}
${WATER_SHELTER_GLSL}
${WATER_ICE_GLSL}
${WATER_SURF_GLSL}
${WATER_CAPS_GLSL}
${WATER_ROOST_GLSL}
${WATER_CAUSTIC_GLSL}
${WATER_BODY_GLSL}
${BOAT_WAKE_GLSL}
`

/**
 * The ice, laid over the finished water rather than mixed into its albedo.
 *
 * What is under a shelf stops mattering the moment the shelf is thick, and a
 * depth tint showing through frozen water is the one thing that reads as blue
 * plastic sheeting rather than as a winter.
 *
 * The rim is where the cover is passing through a half — the front between the
 * sheet and the open water. That is the only part of a frozen bay that is
 * actually white, because that is where the floes grind against each other and
 * pile; the rest of it is the sea seen through a lid.
 */
const WATER_ICE_FRAGMENT = /* glsl */`
  float iceRim = 4.0 * iceCover * (1.0 - iceCover);
  vec3 iceTone = mix(uIce, uFoam, iceRim * 0.65) * (0.9 + 0.2 * sheen);
  diffuseColor.rgb = mix(diffuseColor.rgb, iceTone, iceCover);
`

/**
 * Ice is matte, and deliberately rougher than the water it replaces.
 *
 * The tempting move is the opposite one — new ice is glassy, so drop the
 * roughness and let it glare. But the camera's elevation sweeps across the
 * sun's as it zooms, and a near-mirror plane at that crossing reflects the sun
 * into every fragment at once; that is the whole reason even a slick (`SLICK_GLASS`) sits
 * where it does. A frozen bay is the same flat plane with the swell taken out
 * of it, which makes it a *better* candidate for that white-out, not a worse
 * one. Snow-blown ice reads correctly matte and cannot blow out.
 */
const WATER_ROUGHNESS_FRAGMENT = /* glsl */`
  #include <roughnessmap_fragment>
  roughnessFactor = ${SLICK_ROUGHNESS_GLSL};

  // Broken water is air in water, and air in water is matte. Without this the
  // surf takes the same specular lobe the open sea does and the white band
  // gleams — which reads as wet paint laid on the shore rather than as foam.
  roughnessFactor = mix(roughnessFactor, 0.94, max(max(breakers, caps), roost));
  roughnessFactor = mix(roughnessFactor, 0.88, iceCover);
`

/**
 * The cloud over the sea takes the sun's reflection off it as well as its light.
 *
 * The cloud shadow was only ever a multiply on the albedo, which on the ground
 * is the whole of what the sun does. On water the albedo is the small half: the
 * sun's specular lobe is most of what a sunlit sea sends back, and it went on
 * shining at full strength under a squall that had already darkened the water
 * beneath it — the whole sound a flat grey glare on the darkest morning of the
 * week. Only the direct term: the sky's own reflection is the cloud's underside
 * already, and is shaded where the mirror is mixed (water-gleam.ts).
 *
 * And at water's own reflectance. Three's standard material reflects 4 % at
 * normal incidence, which is glass (ior 1.5); water is 1.33, which is 2 %
 * (\`WATER_F0\` over three's). The lobe was twice as bright as the sea can make
 * it, and it was the larger half of the grey.
 */
const WATER_SUN_SHADE_FRAGMENT = /* glsl */`
  reflectedLight.directSpecular *= cloudShade * ${(WATER_F0 / THREE_F0).toFixed(3)};
  #include <aomap_fragment>
`

/**
 * The colour of the lake, as one program for every tier.
 *
 * The full and the cheap lake were two near-copies of this chunk that had to be
 * kept in step by hand; they differ in exactly two places, the shore trim and
 * the sun glitter, which are three dependent reads the phone cannot afford. The
 * cheap lake reads the depth mask, the shelter and the albedo sheen. The swell
 * is procedural (`scapeWave`), so it still moves and still catches the sun
 * along the wave fronts. See `quality.detailTaps`.
 *
 * The cheap lake gains, rather than loses, the surf, the caps and the race:
 * all three are arithmetic on the fetches it already makes (the caps add one
 * read), and the capture harness pins `--tier mobile`, so a sea this program
 * could not draw is a sea no still in this repository could show.
 */
function waterColorFragment (full: boolean): string {
  return /* glsl */`
  #include <map_fragment>
  vec4 shore       = scapeShore(vWaterGround);
  float waterDepth = shore.r;
  float iceCover   = scapeIce(vWaterGround, waterDepth);
  float openWater  = smoothstep(0.04, 0.3, waterDepth);

  // The lee the archipelago throws, in one read. One fetch, three readers: the
  // swell's gain on the line below, the caps' own lee further down, and the
  // vertex stage's copy of the first of those. See shelter.ts.
  vec4 shelter    = scapeShelter(vWaterGround);
  float swellCalm = scapeShelterCalm(shelter);

  // How hard the wind has the surface up here, 0 glass to 1 chop: rows down the
  // wind, glass in the lee, none under ice. Read by the roughness, the mirror
  // and the ripple. See water-slick.ts.
  float seaChop = scapeSeaChop(vWaterGround, shelter.a) * (1.0 - iceCover);

  // How much of the 34 m ripple tile this frame can resolve. Past it the sheen
  // and the ripple normal are their own mean and skip their reads.
  float rippleKeep = ${repeatKeepGlsl(`scapeFrameMetres() * ${(1 / 34).toFixed(6)}`, RIPPLE_REPEATS)};

  // Resolved here rather than in the normal chunk because the shore fetch is
  // here: a second read of the same sampler at the same uv is exactly the tap
  // the surf band already refuses to make.
  float swellShoal = scapeShoal(waterDepth) * swellCalm;
  vec3 swellFaces  = scapeSwellFaces(vWaterGround, swellShoal);
  float swell      = swellFaces.x;
  float swellX     = swellFaces.y;
  float swellZ     = swellFaces.z;
  float boatWake   = scapeBoatWake(vWaterGround) * openWater * (1.0 - iceCover);

  // The white over the shelf, out in the sound and in the narrows. The surf and
  // the race are arithmetic on the mask fetch; the caps are one read of the
  // fractal map. See surf.ts, water-caps.ts and roost.ts.
  float breakers = scapeSurf(vWaterGround, shore, waterDepth) * (1.0 - iceCover);
  float caps     = scapeCaps(vWaterGround, shelter, openWater) * (1.0 - iceCover);
  float roost    = scapeRoost(vWaterGround, shore, waterDepth) * (1.0 - iceCover);

  // The body: the bed seen through the water, against what deep water sends
  // back. See water-body.ts.
  diffuseColor.rgb = scapeWaterBody(waterDepth);

${WATER_CAUSTIC_FRAGMENT}
${full ? WATER_TRIM_FRAGMENT : ''}
  // The race *adds* where the others take a maximum, and that is the physics.
  // The trim, the breakers and the caps are three readings of one thing — a
  // wave breaking — so the whitest of them is the answer. An overfall is a
  // standing break the stream is driving, under whatever the wind is doing on
  // top of it, and a gate in a sea that is already capped is whiter than either.
  diffuseColor.rgb = mix(
    diffuseColor.rgb,
    uFoam,
    clamp(max(${full ? 'max(foam, breakers)' : 'breakers'}, caps) + roost + boatWake * ${full ? '0.72' : '0.62'}, 0.0, 0.86)
  );

  // Texture the albedo, not just the normal. A normal-only ripple is invisible
  // wherever the specular lobe does not reach, so the sea reads as flat paint
  // from half the angles the camera can orbit to.
  float sheen = rippleKeep > 0.0
    ? mix(0.5, scapeUntiled(uRippleMap, vWaterGround * uRippleScale + uRippleOffset), rippleKeep)
    : 0.5;
  diffuseColor.rgb *= 0.93 + 0.15 * sheen;

  // The chop's body: broken facets throw the sky's diffuse light back up and
  // a slick lets the eye down into the dark water — at this camera's angles
  // the larger half of how a slick reads. See water-slick.ts.
  diffuseColor.rgb *= ${SLICK_BODY_GLSL};

  // And the swell, for the same reason: the slope along the run rather than the
  // height, so what it paints is the faces — the side turned up into the light
  // and the side turned away — in ranks lying across the way the sea is going.
  float swellShade = scapeSwellShade(swell, swellX, swellZ, iceCover);
  diffuseColor.rgb *= swellShade;
${full ? WATER_GLINT_FRAGMENT : ''}
${WATER_ICE_FRAGMENT}

  // The weather between the sun and the sea: the same fetch, cut, drift and
  // throw the ground takes, at the lake's own world position. Laid over the ice
  // as well, because a shadow crossing a frozen bay is the one place it has
  // something white to cross. Held in a local because the reflection reads it
  // again — see water-gleam.ts, where the larger half of this happens.
  float cloudShade = scapeCloudShade(vWaterGround);
  diffuseColor.rgb *= cloudShade;

  // The plane spans the whole map, so it has to vanish wherever there is no
  // water under it — otherwise dry land gets painted lake.
  diffuseColor.a *= smoothstep(0.0, 0.03, waterDepth) * clamp(0.5 + waterDepth * 1.7, 0.0, 1.0);

${WATER_SURF_ALPHA}
`
}

/**
 * The trim: a band hugging the bank, not a wash over everything shallow. It
 * fades in off the shore and back out into open water, and ice takes it away —
 * surf is what a swell does at a bank, and the bank is where the ice is. The
 * breakers stand off it rather than replacing it: the trim is the wash at the
 * waterline, which every coast has. One read, so the full lake only.
 */
const WATER_TRIM_FRAGMENT = /* glsl */`
  float shoreline = smoothstep(0.0, 0.035, waterDepth) * smoothstep(0.14, 0.05, waterDepth);
  vec2 foamUv     = vWaterGround * uRippleScale * 0.55 + uRippleOffset * 1.6;
  float foam      = shoreline * (0.35 + 0.5 * texture2D(uRippleMap, foamUv).r) * (1.0 - iceCover);
`

/**
 * Sun glitter. Two noise fields at incommensurate scales, multiplied and then
 * raised to a high power: the product is near zero almost everywhere and spikes
 * only where both crests coincide, which is how glints are actually distributed
 * on water — isolated, and never a pattern you can read. The exponent is the
 * whole control. Threshold it gently instead and the mean of the product clears
 * the cut, every fragment lights up, and the lake becomes a sheet of white
 * paper. Two reads, so the full lake only.
 */
const WATER_GLINT_FRAGMENT = /* glsl */`
  vec2 sparkUv = vWaterGround * uSparkleScale;
  float glintA = texture2D(uRippleMap, sparkUv + uRippleOffset * 2.1).r;
  float glintB = texture2D(uRippleMap, sparkUv * 1.37 - uRippleOffset * 1.63).r;
  float glint  = pow(clamp(glintA * glintB * 1.42, 0.0, 1.0), 5.0);
  diffuseColor.rgb += uFoam * glint * uSparkle * openWater * (1.0 - iceCover);
`

/**
 * How much harder the race pulls the surface about.
 *
 * The other half of what broken water is, and the half that shows from the
 * angles the white does not: a roost is not a stain on a flat sea, it is a
 * patch of sea that has lost its own swell shape. Written as a gain on the
 * perturbation the surface already computes rather than as a field of its own,
 * because a second field would be a second read and this is the one system on
 * the lake that costs none. The limit of that is honest and worth writing down:
 * in a dead calm with the swell at zero there is nothing to multiply, so a race
 * on glass is white without being rough.
 */
const WATER_ROOST_NORMAL = /* glsl */`(1.0 + roost * uRoostChop * 2.6)`

const WATER_NORMAL_FRAGMENT_LITE = /* glsl */`
  #include <normal_fragment_begin>
  vec3 deckNormal = normal;
  normal = normalize(normal + vec3(
    -(swellX - swell) * uWaveHeight * ${SWELL_TILT_GLSL},
    0.0,
    -(swellZ - swell) * uWaveHeight * ${SWELL_TILT_GLSL}
  ) * (1.0 - iceCover) * ${WATER_ROOST_NORMAL});
`

const WATER_NORMAL_FRAGMENT = /* glsl */`
  #include <normal_fragment_begin>

  // The ripple normal reads from the *smooth* field, never from the white-noise
  // one the albedo uses. White noise minified past one texel per pixel lands a
  // different random normal in every pixel; wherever the sun's mirror direction
  // drifts into that spray, a full-strength highlight fires in a scatter of
  // isolated pixels and the lake turns into tinfoil. Which angles trigger it is
  // pure luck — so it stays invisible until something moves the camera's
  // elevation, and then the whole sea blows out at once.
  vec2 rippleUv = vWaterGround * uRippleScale;
  //
  // The ripple is a slope, not a height: the map carries its own gradient in
  // green and blue, and the normal tilts by that. It used to tilt by the
  // noise's *value*, one read for x and another for z, so every iso-line of
  // the field was one facet turned one way and the mirror drew the contours
  // across the sea as marbled rings. Two octaves, both untiled — a 34 m tile
  // on one lattice was forty-five identical rows of the same normal.
  vec2 ripple = vec2(0.0);

  if (rippleKeep > 0.0)
    ripple = (scapeUntiledSlope(uWaveMap, rippleUv + uRippleOffset)
      + scapeUntiledSlope(uWaveMap, rippleUv * 1.73 - uRippleOffset * 1.31)) * 0.7071 * rippleKeep;

  // A slick has had its capillary waves damped flat; the chop keeps them all.
  float rippleGain = uRippleStrength * ${SLICK_RIPPLE_GLSL};

  // Everything the surface does to its own normal goes away under ice, in one
  // multiply: a shelf is flat, and a ripple normal on it is the giveaway that
  // the freeze is paint rather than a state the water is in.
  // The deck is read along a ray the ripple alone has bent (water-gleam.ts):
  // the swell's tilt, dragged ninety metres up to the deck and over again by
  // a rise squared, folded the cloud image into caustic rings — the marbled
  // wood grain over every frame that resolved the swell. A real sea averages
  // that fold inside every pixel; this one shades the swell through the sky's
  // gradient and its own faces instead, and lets the ripple streak the image.
  vec3 deckNormal = normalize(normal - vec3(ripple.x, 0.0, ripple.y) * rippleGain * (1.0 - iceCover));

  normal = normalize(normal - vec3(
    ripple.x * rippleGain + (swellX - swell) * uWaveHeight * ${SWELL_TILT_GLSL},
    0.0,
    ripple.y * rippleGain + (swellZ - swell) * uWaveHeight * ${SWELL_TILT_GLSL}
  ) * (1.0 - iceCover) * ${WATER_ROOST_NORMAL});
`

/**
 * The race, off the same record the water level came from.
 *
 * Its own function rather than three lines in `update` because `update` is at
 * the lint config's statement ceiling, and because the three belong together: a
 * strength, its sign and the share of it the surface takes are one reading of
 * one tide. Nothing here integrates — stop the day and the stream stops with it,
 * which is why `STILL` gains nothing for this system.
 */
function setRoost (
  uniforms: Record<string, IUniform>,
  tide:     TideState,
  roost:    ScapeConfig['roost'],
  state:    number,
): void {
  uniforms.uRoost.value     = roostAmount(tide.stream, roost.strength * state)
  uniforms.uRoostSet.value  = Math.max(-1, Math.min(1, tide.stream))
  uniforms.uRoostChop.value = roost.chop
}

export function createWater (
  config:   LiveConfig,
  field:    HeightField,
  quality:  AtmosphereQuality,
  textures: TextureCatalogue,

  // The four uniforms the ground and the grass are already reading. Shared
  // instances rather than a copy, so the sound cannot be shadowed by a cloud
  // the hillside beside it does not have.
  shadow:   CloudShadow,
  farShore: FarShore,
): Water {
  // Seven dependent texture reads is what the full lake costs, and a tile-based
  // gpu pays for those in stalls rather than in bandwidth. Below the full tap
  // budget the surface draws from two.
  const lite = quality.detailTaps < 6

  // Two spans, deliberately. The bathymetry mask covers the inhabited world,
  // but the surface runs far past it so the archipelago sits in open water that
  // reaches the fog instead of ending on a visible edge. The mask clamps at its
  // border, where the composite field is already deep seabed.
  //
  // How *far* past it is a tier decision. The plane only has to outrun the fog,
  // and the aerial haze (`aerial.ts`) has closed within a couple of kilometres of the focus — so the cheap
  // tiers can carry a third of the surface for the same horizon, which is a
  // third of the vertices in the one mesh that is guaranteed to fill the frame.
  const maskSpan = config().archipelago.worldSize * 1.02
  const surface  = Math.max(
    config().archipelago.worldSize * 4,
    config().terrain.size * quality.waterSpan,
  )
  const segments = quality.waterSegments
  const geometry = new PlaneGeometry(surface, surface, segments, segments)
  geometry.rotateX(-Math.PI / 2)

  const shoreMap: Texture = bakeShoreMask(config(), field, maskSpan, quality.shoreMask)

  // The second map over the same span, and deliberately a *small* one: what it
  // holds changes over hundreds of metres where the bathymetry changes over
  // one, so it is baked at a sixth of the texels and shares the bathymetry's
  // own `uShoreScale` rather than carrying a copy of it. See shelter.ts.
  const shelterMap: Texture = bakeShelterMask(config(), field, maskSpan, quality.shelterMask)

  // Both from the shared catalogue, mipmapping and wrap modes included. The
  // speckled one only ever tints; the fractal one drives the shading, because
  // neighbouring texels have to agree which way the surface is leaning.
  const rippleMap = textures.get('water.ripple')
  const waveMap   = textures.get('water.wave')

  const rippleOffset: IUniform<Vector2> = { value: new Vector2() }
  const waveTime: IUniform<number>      = { value: 0 }
  const iceColor: IUniform<Color>       = { value: new Color(config().palette.ice) }
  const swell: IUniform<Vector2>        = { value: new Vector2(1, 0) }

  /**
   * Where each of the swell's three trains runs. `uSwellRun[0]` is the dominant
   * one and is `uSwell` itself — the surf and the caps read the bearing and this
   * reads the fan built on it, so there is still one answer to which way the sea
   * is going.
   */
  const swellRun: IUniform<Vector2[]> = {
    value: [ new Vector2(1, 0), new Vector2(1, 0), new Vector2(1, 0) ],
  }

  /**
   * Trail ring buffers, one per emitter. Each is three flat arrays of 6 vec4s
   * (position, direction, distance) plus a scalar point count. The shader
   * iterates only the valid points, so a partially filled trail is cheap.
   */
  const TRAIL_PTS = 6
  const trailPos  = Array.from(
    { length: MAX_BOAT_WAKES },
    () => Array.from({ length: TRAIL_PTS }, () => new Vector4()),
  )
  const trailDir = Array.from(
    { length: MAX_BOAT_WAKES },
    () => Array.from({ length: TRAIL_PTS }, () => new Vector4()),
  )
  const trailDist   = Array.from(
    { length: MAX_BOAT_WAKES },
    () => new Float32Array(TRAIL_PTS),
  )
  const trailCounts = new Float32Array(MAX_BOAT_WAKES)

  const daylight                  = createDaylight(config)
  const sunDir: IUniform<Vector3> = { value: new Vector3() }
  const sunColor: IUniform<Color> = { value: new Color() }

  // The night half of the lake, in one record: the two strengths it hands the
  // fragment, the colour the specular lobe is drawn in, and the face of the
  // moon that colour is crossfaded toward — build-time, because the palette is,
  // and at the brightness a disc has rather than at the brightness of the light
  // it sheds.
  const gleam = {
    track:    { value: 1 },
    phosphor: { value: 0 },
    color:    { value: new Color() },
    moonFace: new Color(config().palette.moon),
  }

  const skyHorizon: IUniform<Color> = { value: new Color() }
  const skyTop: IUniform<Color>     = { value: new Color() }
  const slick: IUniform<Vector2>    = { value: new Vector2() }

  const uniforms: Record<string, IUniform> = {
    uShoreMap:         { value: shoreMap },
    uShelterMap:       { value: shelterMap },
    uRippleMap:        { value: rippleMap },
    uWaveMap:          { value: waveMap },
    uRippleOffset:     rippleOffset,
    uDeep:             { value: new Color(config().palette.deepWater) },
    uSeabed:           { value: new Color(config().palette.shore) },
    uFoam:             { value: new Color(config().palette.foam) },
    uIce:              iceColor,
    uShoreScale:       { value: 1 / maskSpan },
    ...coastUniforms(config(), farShore),
    uFreeze:           { value: 0 },
    uIceReach:         { value: config().water.iceReach },
    uIceBreak:         { value: config().water.iceBreak },
    uFloeScale:        { value: config().terrain.size / config().archipelago.worldSize },
    uRippleScale:      { value: 1 / 34 },
    uRippleStrength:   { value: config().water.rippleStrength * config().water.state },
    uBoatWakeStrength: { value: config().water.wakeStrength },
    uTrailPos0:        { value: trailPos[0] },
    uTrailPos1:        { value: trailPos[1] },
    uTrailPos2:        { value: trailPos[2] },
    uTrailDir0:        { value: trailDir[0] },
    uTrailDir1:        { value: trailDir[1] },
    uTrailDir2:        { value: trailDir[2] },
    uTrailDist0:       { value: trailDist[0] },
    uTrailDist1:       { value: trailDist[1] },
    uTrailDist2:       { value: trailDist[2] },
    uTrailCount0:      { value: 0 },
    uTrailCount1:      { value: 0 },
    uTrailCount2:      { value: 0 },
    uSunDir:           sunDir,
    uSunColor:         sunColor,
    uTrackColor:       gleam.color,
    uTrack:            gleam.track,
    uPhosphor:         gleam.phosphor,
    uPhosphorColor:    { value: new Color(config().palette.phosphor) },
    uSkyHorizon:       skyHorizon,
    uSkyTop:           skyTop,
    uSlick:            slick,
    uSparkleScale:     { value: 1 / 14 },
    uSparkle:          { value: sunGlint(config().water) },
    uMirror:           { value: config().water.mirror },
    uWaveTime:         waveTime,
    uWaveHeight:       { value: config().water.waveHeight * config().water.state },
    uSwell:            swell,
    uSwellRun:         swellRun,
    uSwellK:           { value: swellWavenumber(config().water.swellLength) },
    uSwellRate:        { value: swellRate(config().water.swellLength) },
    uSwellShoal:       { value: config().water.swellShoal },
    uSurf:             { value: config().water.surf * config().water.state },

    // Metres in, fractions of `MAX_DEPTH` out — the mask's depth channel is a
    // fraction of that, so this is where the one conversion happens rather than
    // in the shader, where the constant would have to be written down twice.
    uSurfDepth:    { value: surfReach(config().water) },
    uSurfExposure: { value: config().water.surfExposure },
    uSurgePhase:   { value: 0 },

    // How much of the open sound is breaking, and how much of that the lee of a
    // coast is spared. The first is resolved on the cpu because it is a curve of
    // the wind every fragment would otherwise re-derive; the second is the
    // authored share, straight through. See `water-caps.ts`.
    uCaps:     { value: new Vector2() },
    uCapsLee:  { value: config().water.whitecapLee },
    uSwellLee: { value: config().water.swellLee },

    // How hard the narrows are running, which way, and how much of that the
    // surface takes. The first is the tide's own rate resolved on the cpu — a
    // curve every fragment would otherwise re-derive out of a clock it has no
    // business holding; the second is its sign; the third is the authored share,
    // straight through. See `roost.ts`.
    uRoost:     { value: 0 },
    uRoostSet:  { value: 0 },
    uRoostChop: { value: config().roost.chop },

    // The state of the sea, in the same fractions of `MAX_DEPTH` the mask's own
    // channel is in, converted here for the reason `uSurfDepth` is.
    uTide: { value: 0 },

    // Metres in, radians of the net out. `causticScale` is the distance between
    // cells, and one cell is one period of the sheet's first sine — so the
    // conversion is a whole turn per cell, and it happens here rather than in
    // the shader for the reason `uSurfDepth`'s does.
    uCaustics:     { value: 0 },
    uCausticDepth: { value: config().water.causticDepth / MAX_DEPTH },
    uCausticCells: { value: Math.PI * 2 / config().water.causticScale },
    uCausticPhase: { value: 0 },
    ...shadow.uniforms,
  }

  // Opaque at the material level, and let the shader's alpha ramp do the
  // fading. At 0.92 the deep water leaks 8% of whatever is behind it, which
  // over open sea means the terrain plane's own square edge shows through as a
  // faint rectangle around the island.
  // Rough, and barely lit by the environment. Those two settle the same
  // argument from opposite ends.
  //
  // Tilt is bound to zoom now, so the camera's elevation sweeps a range that
  // crosses the sun's. A near-mirror surface at that crossing reflects the sun
  // into *every* fragment of a flat plane at once — the lake stops being water
  // and becomes one white highlight the size of the sea. Roughness spreads that
  // lobe out until no angle can concentrate it.
  //
  // Rough dielectrics then pick up the whole sky instead, which is overcast and
  // pale, and the depth tint drowns under it. Cutting its share of the sky mirror (`SKY_GLOSS`) is what
  // gives the water back its own colour; the glitter above supplies the sharp
  // highlights the roughness gave away.
  // Its share of the sky mirror (`sky-light.ts`): it carries its own.
  const material = skyGloss(new MeshStandardMaterial({
    name:        'water-surface',
    color:       0xffffff,
    transparent: true,
    opacity:     1,
    roughness:   SLICK_GLASS,
    metalness:   0.02,
    depthWrite:  false,
  }), 0.3)

  material.onBeforeCompile = (program: WebGLProgramParametersWithUniforms) => {
    Object.assign(program.uniforms, uniforms)

    program.vertexShader = program.vertexShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS_VERTEX}`)
      .replace('#include <begin_vertex>', WATER_SWELL_VERTEX)
      .replace('#include <project_vertex>', WATER_WORLD_VERTEX)

    program.fragmentShader = program.fragmentShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS_FRAGMENT}\n${AIR_SHADE_DEFINE('cloudShade')}\n${seaChopGlsl(!lite)}`)
      .replace('#include <map_fragment>', waterColorFragment(!lite))
      .replace('#include <roughnessmap_fragment>', WATER_ROUGHNESS_FRAGMENT)
      .replace('#include <normal_fragment_begin>', lite ? WATER_NORMAL_FRAGMENT_LITE : WATER_NORMAL_FRAGMENT)
      .replace('#include <lights_fragment_begin>', eyeLights(ShaderChunk.lights_fragment_begin))
      .replace('#include <aomap_fragment>', WATER_SUN_SHADE_FRAGMENT)
      .replace('#include <opaque_fragment>', `${WATER_REFLECTION_FRAGMENT}\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `scape-water:${lite ? 'lite' : 'full'}`

  const mesh      = new Mesh(geometry, material)
  mesh.name       = 'water'
  mesh.position.y = config().terrain.waterLevel

  // The floor of the transparent stack. Left at three's default of 0 this was
  // *tied* with the beacon's beams and the sea smoke, and a tie falls through
  // to a depth compare that a camera rotation can flip.
  mesh.renderOrder   = LAYER.water
  mesh.receiveShadow = true

  // The swell is entirely in the shader, so the plane's matrix is composed here
  // and recomposed only when the tide has actually moved it — which is a float
  // compare a frame against a matrix the tide holds still for most of an hour.
  mesh.updateMatrix()
  mesh.matrixAutoUpdate = false

  function syncBoatWakes (wakes: readonly BoatWakeEmitter[] = []): void {
    for (let index = 0; index < MAX_BOAT_WAKES; index += 1) {
      const source   = wakes[index]
      const strength = source?.strength ?? 0

      if (source?.trail && strength > 0.001) {
        const trail        = source.trail
        const count        = trail.count
        trailCounts[index] = count

        // Copy the ring buffer into the flat arrays. The ring's head points
        // at the most recent sample, so we walk from head+1 through the
        // valid points oldest-first, which matches the shader's forward
        // iteration from stern to bow.
        for (let i = 0; i < TRAIL_PTS; i++) {
          const si = (trail.head + 1 + i) % TRAIL_PTS
          const sp = trail.points[si]
          trailPos[index][i].set(sp.x, sp.z, 0, 0)
          trailDir[index][i].set(sp.dirX, sp.dirZ, 0, 0)
          trailDist[index][i] = sp.trailDist
        }
      }
      else
        trailCounts[index] = 0
    }
  }

  return {
    mesh,

    // Read back from the config every frame rather than captured at build, so
    // the tuning overlay can drive the lake without rebuilding the scene.
    update (phase, wind, tide, season, weather, wakes) {
      // Rain, without a uniform or a fetch of its own. A shower does two things
      // to a lake and the shader already has a knob for each: it puts the surface
      // into a chop that kills the glitter — a sun lobe needs a facet to hold
      // still long enough to catch it — and it roughens the ripple that carries
      // the shading. So the fall simply drives the two numbers the overlay
      // drives, which also means the water's answer to the rain costs nothing
      // per fragment and nothing per tier.
      const fall = weather.fall

      // The state of the sea, in the two places it has to agree: the plane the
      // surface is drawn on, and the depth every fragment on it reads. Split
      // between them and the trim leaves the waterline.
      const surface = config().terrain.waterLevel + tide.level

      if (mesh.position.y !== surface) {
        mesh.position.y = surface
        mesh.updateMatrix()
      }

      uniforms.uTide.value = tide.level / MAX_DEPTH

      setRoost(uniforms, tide, config().roost, config().water.state)

      syncBoatWakes(wakes)

      // The ripple scrolls on the wind rather than on a pair of rates nobody
      // could point at: a sea whose texture travels one way while the grass on
      // the shore leans another is the same disagreement the mist and the cloud
      // had. `RIPPLE_DRIFT` is what the old fixed rate works out to at the
      // default wind, so a still day still shows the sea it always showed.
      rippleOffset.value.set(
        wind.dirX * wind.travel * RIPPLE_DRIFT,
        wind.dirZ * wind.travel * RIPPLE_DRIFT,
      )

      waveTime.value                   = phase
      // The wake is the sea's answer to a hull, on the sea state's row: a still
      // sea (state 0) is still behind the boats too.
      uniforms.uBoatWakeStrength.value = config().water.wakeStrength * Math.min(1, config().water.state)
      uniforms.uSparkle.value          = sunGlint(config().water) * (1 - 0.85 * fall)
      uniforms.uMirror.value           = config().water.mirror
      uniforms.uWaveHeight.value       = config().water.waveHeight * config().water.state
      uniforms.uRippleStrength.value   = config().water.rippleStrength * config().water.state * (1 + 0.7 * fall)
      uniforms.uFreeze.value           = season.freeze
      uniforms.uIceReach.value         = config().water.iceReach
      uniforms.uIceBreak.value         = config().water.iceBreak

      // The swell runs where the wind is pushing it, and the wave train marches
      // in on the same integrated travel every scrolling surface in the scape
      // shares. The gust only *lifts* it: a swell outlives the wind that raised
      // it, so a dead calm still breaks at three quarters of the authored
      // strength — which is also what keeps a still, where the wind is zeroed by
      // definition, a photograph of a coast with a sea running on it.
      swell.value.set(wind.dirX, wind.dirZ)
      setSwell(uniforms, swellRun.value, config().water, wind)
      uniforms.uSurgePhase.value   = wind.travel * SURGE_RATE
      uniforms.uSurf.value         = config().water.surf * config().water.state * (0.75 + 0.25 * Math.min(1.6, wind.strength))
      uniforms.uSurfDepth.value    = surfReach(config().water)
      uniforms.uSurfExposure.value = config().water.surfExposure

      // The white out in the sound. It reads the same wind the surf above it
      // does and the same measured lee the swell below it does, so a coast
      // cannot be breaking on one side and sheltered on the same side — and
      // none of it can be seen through ice, which the fragment takes off.
      setCaps(uniforms, config().water, wind.strength)

      // The lee's other half, and the one the whole surface reads: the swell's
      // own gain, live off the store like everything else the fragment takes
      // per frame. The *map* is build-time — a reach is a shape of the world —
      // and this is how much of it the sea is allowed to answer.
      uniforms.uSwellLee.value = config().water.swellLee

      iceColor.value.copy(season.iceColor)

      // Sample the daylight for the reflection. The atmosphere module also
      // samples it, but its horizon has been adjusted by sun scatter — the
      // water gets the base colours, which is correct because the water is
      // the thing being scattered *at* and does not need to re-scatter
      // its own reflection.
      // The net on the bottom. It rides `wind.travel` rather than `elapsed` for
      // the reason the surge does — see `CAUSTIC_RATE` — so `wind.speed=0` in a
      // still holds it where it stands and there is nothing here for `STILL` to
      // name that it does not already name.
      //
      // The elevation is solved rather than taken off the daylight sample: the
      // sample's `direction` is held above the horizon so the key light never
      // lights the terrain from underneath, which makes it exactly the wrong
      // thing to ask how high the sun is. `sunHeight` is the arc itself.
      uniforms.uCausticPhase.value = wind.travel * CAUSTIC_RATE
      uniforms.uCausticDepth.value = config().water.causticDepth / MAX_DEPTH
      uniforms.uCausticCells.value = Math.PI * 2 / Math.max(0.05, config().water.causticScale)
      uniforms.uCaustics.value     = causticStrength(
        config().water.caustics,
        sunHeight(
          config().daylight.time,
          config().season.time,
          config().daylight.latitude,
          config().daylight.axialTilt,
        ),
        fall,
      )

      const now = daylight.sample(config().daylight.time, config().season.time)
      sunDir.value.copy(now.direction)
      sunColor.value.copy(now.sun)

      // The lobe is the reflection of a *body*, so what colours it is that
      // body's own face and not the light the body is putting on the coast.
      // `state.sun` is the latter and is deliberately almost black at night —
      // that is what a night looks like on the ground — so the first cut of the
      // track was arithmetically present and visually absent: a bright path
      // multiplied by the colour of a dark night. The crossfade rides the same
      // `keyShare` the lighting rig swings the shadows on, which is what keeps
      // every daylight hour bit-identical: with no moonlight in the sum the
      // share is zero and this is exactly `state.sun`.
      gleam.color.value.copy(now.sun).lerp(gleam.moonFace, keyShare(now.day, now.moon))

      // Both halves of the night are solved on this side rather than in the
      // fragment: they are two numbers a whole frame shares, and the shader's
      // early-outs are what keep the cost of either off the hours it has none.
      gleam.track.value    = trackAmount(now.day, now.moon, moonGlint(config().water))
      gleam.phosphor.value = phosphorAmount(now.dark, now.moon, config().water.phosphor)
      skyHorizon.value.copy(now.horizon)
      skyTop.value.copy(now.skyTop)
      setSlick(slick.value, wind.travel, wind.strength)
    },

    dispose () {
      geometry.dispose()
      material.dispose()
      // Only the mask, which this module baked. The ripple and wave maps are
      // the catalogue's and are freed with it — a shared texture disposed by one
      // consumer is how the other ends up sampling a dead handle.
      shoreMap.dispose()
      uniforms.uCoastline.value.dispose()
      shelterMap.dispose()
    },
  }
}

// perf: one transparent draw. The shore mask is baked once at build from the
// same height field the terrain uses, so bathymetry costs one texture fetch and
// the swell costs three sines per vertex plus three more per lit fragment. The
// freeze adds one vertex texture fetch of that same mask and three sines to
// each stage — no draw, no material, no pass, and no fragment tap, which is why
// every tier including `minimal` gets the winter.
//
// The surf is the same trade taken further: the shore's own bearing rides in
// the mask's spare channels, so a breaker band costs one dot product, one sine
// and two smoothsteps on a fetch the lake was making anyway. No draw, no
// texture memory, no tap — which is why the phone gets it too.
//
// The caustics are the third of those. Six sines, two powers, a `fwidth` and
// three smoothsteps on the depth the lake had already fetched — no draw, no
// texture, no tap, and an early-out on `uCaustics` for the tiers and the hours
// that have none. That is why this one is not a `quality` field: there is no
// cheap version to fall back to and no expensive version to protect a phone
// from, and a boolean beside a strength that already reaches zero would be the
// `enabled` flag this scape does not have.
