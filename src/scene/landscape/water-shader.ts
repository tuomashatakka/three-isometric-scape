import { CLOUD_SHADOW_GLSL } from '../cloud-shadow.ts'
import { EYE_GLSL, repeatKeepGlsl } from '../frame.ts'
import { UNTILE_GLSL } from '../textures/untile.ts'
import { WEATHER_BANK_GLSL } from '../weather-bank.ts'
import { COASTLINE_GLSL } from './coastline.ts'
import { WATER_ROOST_GLSL } from './roost.ts'
import { WATER_SHELTER_GLSL } from './shelter.ts'
import { SWELL_TILT_GLSL, WATER_SWELL_FACES_GLSL, WATER_SWELL_GLSL } from './swell.ts'
import { WATER_BODY_GLSL } from './water-body.ts'
import { WATER_CAPS_GLSL } from './water-caps.ts'
import { WATER_FLOOR_FRAGMENT, WATER_FLOOR_GLSL } from './water-floor.ts'
import { WATER_FLOES_GLSL, WATER_ICE_GLSL } from './water-ice.ts'
import { RIPPLE_REPEATS, SLICK_BODY_GLSL, SLICK_RIPPLE_GLSL } from './water-slick.ts'
import { WATER_LACE_GLSL, WATER_SURF_GLSL } from './water-surf.ts'
import { BOAT_WAKE_GLSL } from './water-wake.ts'


// The lake's two stages: what `water.ts` splices into three's standard program,
// in the order the chunks need each other.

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

export const WATER_PARS_VERTEX = /* glsl */`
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
export const WATER_SWELL_VERTEX = /* glsl */`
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

export const WATER_WORLD_VERTEX = /* glsl */`
  #include <project_vertex>
  vWaterGround = (modelMatrix * vec4(transformed, 1.0)).xz;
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

export const WATER_PARS_FRAGMENT = /* glsl */`
${CLOUD_SHADOW_GLSL}
${UNTILE_GLSL}
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyTop;
  uniform sampler2D uRippleMap;
  uniform sampler2D uWaveMap;
  uniform vec2 uRippleOffset;
  uniform vec3 uFoam;
  uniform vec3 uIce;
  uniform vec3 uFloeSnow;
  uniform float uRippleScale;
  uniform float uRippleStrength;
  uniform float uSparkleScale;
  uniform float uSparkle;
  uniform vec3 uSunDir;

  // The light the sun is putting on the water, which is what the net on the
  // bottom is drawn in — see \`water-floor.ts\`.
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
${WATER_FLOES_GLSL}
${WATER_FLOOR_GLSL}
${WATER_LACE_GLSL}
${WATER_SURF_GLSL}
${WATER_CAPS_GLSL}
${WATER_ROOST_GLSL}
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
 * Each floe carries its own snow and a white rim, where the plates grind
 * against each other and pile (`scapeFloes`, water-ice.ts).
 */
const WATER_ICE_FRAGMENT = /* glsl */`
  vec3 iceTone = mix(uIce, uFloeSnow, max(floes.y, 0.85 * floes.z)) * (0.9 + 0.2 * sheen);
  diffuseColor.rgb = mix(diffuseColor.rgb, iceTone, iceCover);
`

/**
 * One sun and one sky on the sea: its own.
 *
 * The surface carries a measured glint and a mirror along the reflected ray
 * (`water-gleam.ts`), and three's standard material went on adding its own
 * version of both: a GGX lobe at the slick's roughness, as wide as the sound,
 * and a share of the hemisphere. With `water.mirror` and `water.sparkle` at
 * zero the whole archipelago frame still lay under a grey sheen, and this was
 * it. The stock lobes are dropped, so what the sea sends back is what the glint
 * and the mirror say, under the cloud they already know about.
 */
export const WATER_ONE_SUN_FRAGMENT = /* glsl */`
  reflectedLight.directSpecular   = vec3(0.0);
  reflectedLight.indirectSpecular = vec3(0.0);
  #include <aomap_fragment>
`

/**
 * The colour of the lake, as one program for every tier.
 *
 * The full and the cheap lake were two near-copies of this chunk that had to be
 * kept in step by hand; they differ in one place, the sun glitter, which is two
 * dependent reads the phone cannot afford. The
 * cheap lake reads the depth mask, the shelter and the albedo sheen. The swell
 * is procedural (`scapeWave`), so it still moves and still catches the sun
 * along the wave fronts. See `quality.detailTaps`.
 *
 * The cheap lake gains, rather than loses, the surf, the caps and the race:
 * all three are arithmetic on the fetches it already makes (the caps add one
 * read), and the capture harness pins `--tier mobile`, so a sea this program
 * could not draw is a sea no still in this repository could show.
 */
export function waterColorFragment (full: boolean): string {
  return /* glsl */`
  #include <map_fragment>
  vec4 shore       = scapeShore(vWaterGround);
  float waterDepth = shore.r;
  vec3 floes       = scapeFloes(vWaterGround, waterDepth, scapeIce(vWaterGround, waterDepth));
  float iceCover   = floes.x;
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

  // The weather between the sun and the sea, at the lake's own world position:
  // the key alone, for the lights, the net on the floor and the glint
  // (water-gleam.ts). The water and the ice keep their colour and their sky.
  scapeKeyPass = scapeCloudShade(vWaterGround);

  // The body: the floor — bent, toned and laced with light — seen through the
  // water, against what deep water sends back. See water-floor.ts.
${WATER_FLOOR_FRAGMENT}
  // The race *adds* where the others take a maximum, and that is the physics.
  // The breakers and the caps are two readings of one thing — a
  // wave breaking — so the whitest of them is the answer. An overfall is a
  // standing break the stream is driving, under whatever the wind is doing on
  // top of it, and a gate in a sea that is already capped is whiter than either.
  diffuseColor.rgb = mix(
    diffuseColor.rgb,
    uFoam,
    clamp(max(breakers, caps) + roost + boatWake * ${full ? '0.72' : '0.62'}, 0.0, 0.86)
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

  // The plane spans the whole map, so it has to vanish wherever there is no
  // water under it — otherwise dry land gets painted lake.
  diffuseColor.a *= smoothstep(0.0, 0.03, waterDepth) * clamp(0.5 + waterDepth * 1.7, 0.0, 1.0);

${WATER_SURF_ALPHA}
`
}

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
  diffuseColor.rgb += uFoam * glint * uSparkle * openWater * scapeKeyPass * (1.0 - iceCover);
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

export const WATER_NORMAL_FRAGMENT_LITE = /* glsl */`
  #include <normal_fragment_begin>
  vec3 deckNormal = normal;
  // World slopes, turned into the view the normal lives in: added as they were,
  // a wave running any way at all tipped at the eye, and the mirror went to milk.
  normal = normalize(normal + mat3(viewMatrix) * vec3(
    -(swellX - swell) * uWaveHeight * ${SWELL_TILT_GLSL},
    0.0,
    -(swellZ - swell) * uWaveHeight * ${SWELL_TILT_GLSL}
  ) * (1.0 - iceCover) * ${WATER_ROOST_NORMAL});
`

export const WATER_NORMAL_FRAGMENT = /* glsl */`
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
  vec3 deckNormal = normalize(normal - mat3(viewMatrix) * vec3(ripple.x, 0.0, ripple.y) * rippleGain * (1.0 - iceCover));

  normal = normalize(normal - mat3(viewMatrix) * vec3(
    ripple.x * rippleGain + (swellX - swell) * uWaveHeight * ${SWELL_TILT_GLSL},
    0.0,
    ripple.y * rippleGain + (swellZ - swell) * uWaveHeight * ${SWELL_TILT_GLSL}
  ) * (1.0 - iceCover) * ${WATER_ROOST_NORMAL});
`
