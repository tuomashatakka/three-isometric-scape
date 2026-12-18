import { TRANSMIT_FRAGMENT, diffuseLighting } from './diffuse.ts'
import { BOARD_FRAGMENT } from './boards.ts'
import { COURSE_FRAGMENT } from './courses.ts'
import { MASSIF_FRAGMENT, MASSIF_PARS_FRAGMENT } from './massif.ts'
import { MOTTLE_PARS_FRAGMENT, mottleFragment } from './mottle.ts'
import { Color, Vector2 } from 'three'
import type { IUniform, MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three'
import { kitMaterial, markShared } from 'threejs-scene/modules/assets'
import { NOTHING_SKIPPED } from '../audit.ts'
import type { ScapeSkips } from '../audit.ts'
import { AIR_SHADE_DEFINE, CLOUD_SHADOW_GLSL, createCloudShadow } from '../cloud-shadow.ts'
import { SKY_OCCLUSION_FRAGMENT, createSkyOcclusion } from '../sky-occlusion.ts'
import type { SkyOcclusion } from '../sky-occlusion.ts'
import type { CloudShadow } from '../cloud-shadow.ts'
import type { LiveConfig } from '../config.ts'
import { FRAME_GLSL, repeatKeepGlsl } from '../frame.ts'
import { shadeDirection } from '../landscape/aspect.ts'
import { WET_PARS_FRAGMENT, wetFragment } from './runoff.ts'
import { SNOW_BAND, SNOW_WANDER, WANDER_ACROSS, WANDER_ALONG, driftDirection } from '../landscape/drift.ts'
import { SWASH_FRAGMENT, SWASH_PARS_FRAGMENT, setSwash } from '../landscape/swash.ts'
import type { SwashState } from '../landscape/swash.ts'
import type { Vec2 } from '../landscape/path.ts'
import type { SeasonState } from '../season.ts'
import { createTextureCatalogue } from '../textures/catalogue.ts'
import type { TextureCatalogue } from '../textures/catalogue.ts'
import { GROUND_NORMAL_GAIN } from '../textures/normals.ts'
import { GRAVEL_FRAGMENT, GRAVEL_PARS_FRAGMENT } from './gravel.ts'
import { MARGIN_FRAGMENT } from './margin.ts'
import { SWARD_FRAGMENT, SWARD_PARS_FRAGMENT } from './sward.ts'
import { LOOSE_NORMAL_VERTEX, LOOSE_PARS_VERTEX, LOOSE_VERTEX } from './loose.ts'
import { HUMMOCK_FRAGMENT, HUMMOCK_PARS_FRAGMENT, HUMMOCK_SNOW } from './hummock.ts'
import { PUDDLE_DECLARE, PUDDLE_FRAGMENT, PUDDLE_HOLLOW } from './puddle.ts'
import type { WeatherState } from '../weather.ts'
import { weatheringFragment } from './weathering.ts'
import type { WindState } from '../wind.ts'

/** The two materials every solid thing in the scape draws with. */
export interface ScapeMaterials {

  /** Terrain, buildings, stone, anything that does not move. */
  ground: MeshStandardMaterial

  /** Instanced vegetation — same look, plus a vertex sway. */
  foliage: MeshStandardMaterial

  /**
   * The ground, for instanced things that lie loose — floes, boulders, field
   * stones: every instance bent to its own outline (`loose.ts`).
   */
  loose: MeshStandardMaterial

  /**
   * Advance the wind, the year and the weather. Allocation-free.
   *
   * Not the cloud shadow: that one is shared with the lake and advanced by
   * whoever owns both. See `cloud-shadow.ts`.
   */
  update(wind: WindState, season: SeasonState, weather: WeatherState, swash: SwashState): void
  dispose(): void
}

/**
 * World metres per tile of the ground grain, and the weight of its broad second
 * octave against the fine one. Both were knobs; neither was ever a decision
 * about the place rather than about the texture, so they are constants now and
 * `terrain.detailGrain` is the one soil knob.
 */
export const DETAIL_TILE  = 7.5
export const DETAIL_MACRO = 0.62

/**
 * The world position the cloud shadow is read at, and nothing else.
 *
 * The lookup itself is `cloud-shadow.ts`; this is only the varying that carries
 * a fragment's place on the ground to it, which the lake supplies for itself
 * under another name.
 *
 * Two floats, not three, because the fragment side never reads `y` — and that
 * is the whole reason, which is worth saying plainly because this comment used
 * to claim a bigger one.
 *
 * It asserted that the scape was overrunning a PowerVR D-Series handset's
 * `MAX_VARYING_COMPONENTS` of 60 — 15 vec4, the floor GLES 3.0 permits — and
 * that trimming these varyings was what would fix the context loss. Measured
 * rather than assumed, the ground program spends **15 components of the 60**:
 * `vViewPosition` (3), `vColor` (4), `vFogDepth` (1), one directional shadow
 * coordinate (4), and these three. `flatShading` means `vNormal` is never even
 * declared. The scape sits four times under the ceiling and always did, and the
 * library's own tilt-shift starter — heavier in every dimension, no injection
 * at all — runs on the same handset. The diet was harmless and the diagnosis
 * was wrong.
 *
 * What survives is the mechanism, which is real: a program that fails to link
 * gets bound by three regardless, every draw against it raises
 * INVALID_OPERATION, and ANGLE takes the context away seconds later, looking
 * for all the world like heat. `scene/audit.ts` now reads LINK_STATUS before
 * anything draws, so the next round argues from the driver's answer instead of
 * from an arithmetic guess.
 */
const CLOUD_PARS_VERTEX = /* glsl */`
  varying vec2 vScapeGround;
`

const CLOUD_WORLD_VERTEX = /* glsl */`
  #include <project_vertex>
  vec4 scapeLocal = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    scapeLocal = instanceMatrix * scapeLocal;
  #endif
  vScapeGround = (modelMatrix * scapeLocal).xz;
`

const CLOUD_PARS_FRAGMENT = /* glsl */`
  varying vec2 vScapeGround;
${CLOUD_SHADOW_GLSL}
`

/**
 * The sky map's read wants the world height too, and gets it the way the snow
 * line does — off `vViewPosition` and the rigid view matrix — so the ground's
 * position costs no third varying component.
 */
const SKY_FRAGMENT = SKY_OCCLUSION_FRAGMENT.replace(
  'SCAPE_SKY_AT',
  'vec3(vScapeGround.x, cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz), vScapeGround.y)',
)

// The shade is kept in a local the fog chunk reads again: the air standing in
// the cloud's shadow is shaded with the ground under it (`SCAPE_AIR_SHADE`, see
// \`scapeAirShade\` in cloud-shadow.ts and the haze's last mix in aerial.ts).
const CLOUD_FRAGMENT = /* glsl */`
  #include <color_fragment>
  float scapeShade = scapeCloudShade(vScapeGround);
  diffuseColor.rgb *= scapeShade;
`

/**
 * Which way the surface is turned, and only where something reads it.
 *
 * Emitted with the ground pass rather than with the cloud shadow, because the
 * ground is the only reader and foliage never receives it — a varying that is
 * written and declared but never read still occupies a slot on drivers that pack
 * before they eliminate. Worth doing on principle; not, as it turned out, what
 * the handset was dying of.
 *
 * `x` is how far the face points at the sky. Three readers: the grain weights
 * itself by how horizontal the surface is, and so do lying snow and standing
 * rain. All three are the same question, so all three are answered by the same
 * interpolated float.
 *
 * `y` is how far it is turned *away from the sun*, -1..1, and `z` how far it is
 * turned out of the weather. Components of one packed vector rather than
 * varyings of their own on purpose — a driver that packs before it eliminates
 * gives a `float` a whole slot, so either as a companion would have cost four
 * times what riding along here does, and a `vec3` occupies the slot the `vec2`
 * already had. Both are a bearing times a shaped steepness rather than a raw dot
 * against the horizontal normal: level ground still has no aspect, but this
 * island runs at a fifth of a grade nearly everywhere and a raw dot gives all of
 * it a fifth of the aspect it has. The cpu half of the same rule — the moss the
 * ground colour is built with, and the cover a survey measures — is `faceAmount`
 * in `landscape/aspect.ts`, and the two constants below are that module's
 * `LEAN_FLOOR` and `LEAN_FULL`. They have to agree.
 *
 * One normalised turn and one gate, read twice. The second compass is two dot
 * products and a swizzle on numbers this stage was already holding.
 */
const UP_PARS_VERTEX = /* glsl */`
  varying vec3 vScapeFace;
  uniform vec2 uShadeDir;
  uniform vec2 uDriftDir;
`

const UP_WORLD_VERTEX = /* glsl */`
  vec3 scapeNormal = objectNormal;
  #ifdef USE_INSTANCING
    scapeNormal = mat3(instanceMatrix) * scapeNormal;
  #endif
  vec3 scapeWorldNormal = normalize(mat3(modelMatrix) * scapeNormal);
  float scapeLean = max(length(scapeWorldNormal.xz), 1e-4);
  vec2 scapeTurn  = scapeWorldNormal.xz / scapeLean;
  float scapeGate = smoothstep(0.02, 0.18, scapeLean);
  vScapeFace = vec3(
    scapeWorldNormal.y,
    dot(scapeTurn, uShadeDir) * scapeGate,
    dot(scapeTurn, uDriftDir) * scapeGate
  );
`

const UP_PARS_FRAGMENT = /* glsl */`
  varying vec3 vScapeFace;
`

/**
 * Per-instance foliage sway, on the scape's one wind.
 *
 * The amplitude is weighted by local height so trunks stay planted while tips
 * travel, and the phase is the instance's own world translation *projected onto
 * the wind bearing* — which is the whole difference between this and what it
 * replaced. A phase built from `x * 0.35 + z * 0.27` decorrelates a field of
 * grass, and that is all it does: the pulse crosses the meadow along a fixed
 * diagonal nobody chose, and it crosses it whichever way the wind is blowing.
 * Projected instead, the crest travels *downwind*, so a gust arriving off the
 * sea reads as one wave running up the hillside.
 *
 * The sway itself is a lean plus a flutter rather than a symmetric wobble. Grass
 * in a wind does not oscillate about vertical — it is pushed over and shivers
 * there, which is what the `0.6 +` is.
 */
const WIND_PARS_VERTEX = /* glsl */`
  uniform float uWindPhase;
  uniform float uWindStrength;
  uniform vec2 uWindDir;
`

const WIND_VERTEX = /* glsl */`
  #include <begin_vertex>
  #ifdef USE_INSTANCING
    vec3 swayOrigin = instanceMatrix[3].xyz;
  #else
    vec3 swayOrigin = vec3(0.0);
  #endif
  float swayPhase  = uWindPhase * 1.7 + dot(swayOrigin.xz, uWindDir) * 0.22;
  float swayAmount = pow(max(transformed.y, 0.0), 1.4) * uWindStrength * 0.03;
  vec2 swayLean    = uWindDir * (0.6 + 0.4 * sin(swayPhase)) +
    vec2(-uWindDir.y, uWindDir.x) * sin(swayPhase * 0.77 + 1.3) * 0.38;
  transformed.x += swayLean.x * swayAmount;
  transformed.z += swayLean.y * swayAmount;
`

/**
 * Ground grain.
 *
 * Vertex colour alone gives the terrain its *palette* but not its *surface* —
 * at this camera distance a metre of ground is a few pixels wide, and without
 * something at that scale it reads as coloured paper. Two things fix it: a fine
 * albedo mottle, and a real normal map baked off the same field, which is what
 * makes the light catch on soil rather than sliding over it.
 *
 * World-space projection, weighted by how horizontal the surface is — so the
 * shared material can carry it without smearing streaks down every barn wall.
 *
 * Two octaves, not one. A single scale gives ground a *texture* but not a
 * *history*: real soil has metre-wide patches of wear and damp under the
 * centimetre-wide grit, and without the broad octave the fine one tiles into a
 * visible weave the moment you zoom out past its repeat. The broad fetch is the
 * same texture at a fraction of the frequency, so it costs a sampler read and no
 * memory at all.
 *
 * The third thing here is roughness. Uniform roughness is the giveaway that a
 * surface is a render — nothing outdoors reflects evenly — so the fine grain
 * also polishes and dulls the specular by a few percent, which is what makes wet
 * silt read as different material from dry heath under the same vertex colour.
 */
const DETAIL_PARS_FRAGMENT = /* glsl */`
  uniform sampler2D uDetailMap;
  uniform sampler2D uGroundNormalMap;
  uniform sampler2D uBarkMap;
  const float scapeDetailScale = ${(1 / DETAIL_TILE).toFixed(6)};
  uniform float uDetailStrength;
  uniform float uPropGrain;
${FRAME_GLSL}
`

/**
 * What only the six-tap path reads, declared only where it is read: a sampler
 * that is declared and never sampled still occupies a binding in some drivers'
 * accounting, and the tier that would pay for it has the least to spend.
 */
const DETAIL_FULL_PARS_FRAGMENT = /* glsl */`
  uniform sampler2D uWearMap;
  const float scapeDetailMacro = ${DETAIL_MACRO.toFixed(2)};
`

/**
 * Relief, in uv rather than in metres.
 *
 * How deep the grit stands is *how much grit there is*, so the march reads
 * `terrain.detailGrain` and there is no second knob saying the same thing in
 * different units. A fiftieth of a tile is about three centimetres at the
 * authored 7.5 m grain scale, which is soil; past a tenth the ground starts to
 * read as gravel, and past that as rubble.
 *
 * Expressed as a fraction of the *tile* rather than of the world, which is what
 * makes it independent of `DETAIL_TILE` — a coarser grain is bigger grit, not
 * deeper grit, and the shift on screen grows with the tile on its own.
 */
const RELIEF_DEPTH = 0.02

/**
 * Parallax occlusion, on the ground only.
 *
 * Extrusion without a vertex. The ray from the fragment to the eye is walked
 * down through the height the normal map is already carrying in its alpha, and
 * wherever it first goes under the surface is the texel that should have been
 * there — so a rut has a near wall that hides its floor, grit occludes the
 * grit behind it, and the whole read shifts as the camera moves rather than
 * sliding about like a decal.
 *
 * `vViewPosition` points from the fragment to the camera in *view* space, and
 * `mat3(viewMatrix)` is a rotation, so its transpose is its inverse — which in
 * GLSL is a right-multiply. No new varying, the same trick the snow line uses.
 *
 * The horizontal denominator is clamped: at grazing incidence the offset goes
 * to infinity and the march walks off across the island. 0.25 is about
 * fourteen degrees, which is under the camera's own shallowest tilt.
 */
function reliefFragment (steps: number): string {
  return /* glsl */`
    vec3 scapeToEye = normalize(normalize(vViewPosition) * mat3(viewMatrix));
    vec2 scapeWalk  = -scapeToEye.xz / max(0.25, scapeToEye.y) *
      (${RELIEF_DEPTH} * uDetailStrength) / float(${steps});
    float scapeLayer = 1.0;
    float scapeFound = texture2D(uGroundNormalMap, scapeUv).a;

    for (int scapeStep = 0; scapeStep < ${steps}; scapeStep++) {
      if (scapeFound >= scapeLayer)
        break;

      scapeUv    += scapeWalk;
      scapeLayer -= 1.0 / float(${steps});
      scapeFound  = texture2D(uGroundNormalMap, scapeUv).a;
    }
  `
}

/**
 * The upright grain's strength per unit of `terrain.detailGrain`. It was its
 * own knob, `terrain.propGrain`, at 0.82 against the soil's 0.34, and no one
 * ever wanted grit on the ground without grain on the walls standing on it, so
 * the one knob carries both at the ratio they were authored at.
 */
export const PROP_GRAIN_GAIN = 2.4

/** How hard the upright grain turns the normal at full grain, against the soil's `GROUND_NORMAL_GAIN`. */
export const PROP_RELIEF = 2.6

/**
 * The upright relief's tile, as a share of the soil grain's: four times
 * coarser. A stone is seen from further up than the soil it lies in is, and
 * at the soil's scale the farmyard frame mips the relief flat.
 */
const PIT_TILE = '0.25'

/**
 * The half of the scape the ground grain never reached.
 *
 * Every term above weighs itself by `scapeFlat` — how horizontal the face is —
 * because a world-space projection smears streaks down anything vertical. That
 * is correct, and it left every wall, gable, hull, jetty timber and granite face
 * in the scape with no surface at all: flat-shaded colour, and nothing at the
 * scale of a plank or a grain of stone. The two materials carry the whole place,
 * so "props have no texture" was really "the injection has a `1 - flat` case
 * nobody had written".
 *
 * This is that case. The projection is turned on its side to match: the
 * horizontal coordinate wraps several times around a stem or along a wall while
 * the vertical one crawls, which is what makes the read run *along* a board
 * rather than across it. One fetch, weighted to nothing on ground the terms
 * above already own, so the two never argue over the same fragment.
 *
 * World height comes from `vViewPosition` the same way the snow line's does —
 * the view matrix is rigid, so a point's height is the camera's less that
 * position projected onto the matrix's second column. No extra varying.
 */
function propGrainFragment (relief: boolean): string {
  const fetch = /* glsl */`
    float scapeUpright = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz);
    vec2 scapeBarkUv   = vec2(
      (vScapeGround.x + vScapeGround.y) * scapeDetailScale * 0.7,
      scapeUpright * scapeDetailScale * 0.16
    );
    // Stretched hard, and then stretched again. Four octaves of value noise pile
    // up around their own mean, so the raw fetch varies by a few per cent and a
    // wall treated with it is a wall you cannot tell from a flat one — measured,
    // not guessed: the first version of this moved 0.00% of the frame. The map
    // is two octaves for the same reason, and the remap is what turns the rest
    // of the range into boards.
    float scapeBark = clamp((texture2D(uBarkMap, scapeBarkUv).r - 0.5) * 2.4 + 0.5, 0.0, 1.0);
  `
  const tint = /* glsl */`
    diffuseColor.rgb *= 1.0 + scapeSteep * (scapeBark - 0.5) * 1.5;

    // Weathering runs downward. The underside of a course of boards and the foot
    // of a wall stay damp longest, so the darker half of the grain also dulls.
    diffuseColor.rgb *= 1.0 - scapeSteep * 0.22 * pow(1.0 - scapeBark, 3.0);
    roughnessFactor   = clamp(roughnessFactor + scapeSteep * (0.5 - scapeBark) * 0.4, 0.05, 1.0);
  `

  // The full path also turns the normal. The grain the walls are tinted with
  // is a broad, stretched field, too smooth to light; the fine one under the
  // soil is the same scale as a board's figure or the pitting on a granite
  // face. So it is read once more on the upright, along the face the way the
  // tint is, and its tangent is laid on the face's own horizontal and vertical.
  // The lite path keeps its one fetch and so has no relief.
  //
  // Let go with the soil's grain, on the same uniform branch, so a frame too
  // wide to resolve it neither fetches it nor shimmers with it.
  const turn = /* glsl */`
    if (scapeGrainKeep > 0.0) {
      vec2 scapePitUv = vec2(vScapeGround.x + vScapeGround.y, scapeUpright) * scapeDetailScale * ${PIT_TILE};
      vec2 scapePit   = texture2D(uGroundNormalMap, scapePitUv).xy * 2.0 - 1.0;
      vec3 scapeAlong = cross(viewMatrix[1].xyz, normal);
      scapeAlong     /= max(length(scapeAlong), 1e-4);

      normal = normalize(normal + (scapePit.x * scapeAlong + scapePit.y * cross(normal, scapeAlong)) *
        scapeSteep * scapeGrainKeep * ${PROP_RELIEF.toFixed(2)});
    }
  `
  const pit = relief ? turn : ''

  return /* glsl */`
  float scapeSteep = (1.0 - scapeFlat) * uPropGrain;

  if (scapeSteep > 0.001) {${fetch}${pit}${tint}  }
`
}

/**
 * The repeat counts the grain and the wear are let go between — see `frame.ts`.
 * The wear tile is seven times the grain's, so it goes at a frame seven times
 * narrower in repeats. Both are gone at the archipelago frame, which therefore
 * marches no relief and fetches neither the normal map nor the wear.
 */
export const GRAIN_REPEATS = [ 40, 120 ] as const
export const WEAR_REPEATS  = [ 5, 14 ] as const

/** The tile the wear map is read at, as a share of the grain's. */
export const WEAR_TILE = 0.14

/**
 * The heath's own map: how many grain tiles one patch of moss or heather spans.
 *
 * A meadow painted one green is the loudest tell in the close frames — real
 * rough grazing is a quilt of moss, sedge, heather and bare peat, each a few
 * tens of metres across. The wear map read at a sixth of its own frequency is
 * a field decorrelated from both the grit and the damp patches, wide enough to
 * read at the archipelago frame, so it is never let go with the zoom.
 */
export const HEATH_TILE = 0.06

/** How far a patch pushes the albedo's hue and its lightness, at full grain. */
export const HEATH_HUE   = 0.3
export const HEATH_LIGHT = 0.2

/**
 * The quilt, weighed by how far the albedo leans green — the same test the
 * season's tint uses — so a barn, a stone or a beach never takes it. One fetch,
 * on the six-tap path only: the phone keeps its single read and an even meadow.
 */
function heathFragment (map: string): string {
  return /* glsl */`
  {
    float heath = texture2D(${map}, vScapeGround * scapeDetailScale * ${HEATH_TILE.toFixed(3)}).r * 2.0 - 1.0;
    vec3 c = diffuseColor.rgb;
    float leaf = clamp((c.g * 2.0 - c.r - c.b) / (c.g + 0.05) * 2.0, 0.0, 1.0) * uDetailStrength;
    vec3 heather = vec3(1.0 + ${HEATH_HUE}, 1.0 - ${HEATH_HUE} * 0.6, 1.0 - ${HEATH_HUE} * 0.1);
    vec3 moss    = vec3(1.0 + ${HEATH_HUE} * 0.25, 1.0 + ${HEATH_HUE} * 0.35, 1.0 - ${HEATH_HUE});
    vec3 hue = heath < 0.0 ? mix(vec3(1.0), heather, -heath) : mix(vec3(1.0), moss, heath);
    diffuseColor.rgb = mix(c, c * hue * (1.0 + heath * ${HEATH_LIGHT}), leaf);
    roughnessFactor = clamp(roughnessFactor + leaf * heath * 0.06, 0.05, 1.0);
  }
`
}

const REPEATS_FRAGMENT = /* glsl */`
  float scapeRepeats   = scapeFrameMetres() * scapeDetailScale;
  float scapeGrainKeep = ${repeatKeepGlsl('scapeRepeats', GRAIN_REPEATS)};
  float scapeWearKeep  = ${repeatKeepGlsl(`scapeRepeats * ${WEAR_TILE.toFixed(2)}`, WEAR_REPEATS)};
`

/**
 * The grit, weighted by how much of it the frame can show. The dirt term's
 * mean, `E[(1 - grain)²]` ≈ 0.25 for a grain centred on a half, stands in for
 * it as it goes, so the ground's brightness is the same at every zoom.
 */
const GRAIN_FRAGMENT = /* glsl */`
  float scapeGrit = scapeAmt * scapeGrainKeep;

  diffuseColor.rgb *= 1.0 + scapeGrit * (grain - 0.5) * 1.6;

  // Dirt collects in the low ground and it never comes back out.
  diffuseColor.rgb *= 1.0 - scapeAmt * 0.22 * mix(0.25, pow(1.0 - grain, 2.0), scapeGrainKeep);

  roughnessFactor = clamp(roughnessFactor + scapeGrit * (0.5 - grain) * 0.24, 0.05, 1.0);
`

/**
 * The soil's one read, on every tier: the grit's tangent in `xy` and the
 * grain it is the gradient of in `a` (`textures/normals.ts`). The albedo
 * mottle and the relief that lights it come out of the same texel, so they
 * cannot disagree — and the phone, which has one fetch to spend on the soil,
 * gets lit grit out of it rather than flat coloured paper.
 */
const SOIL_FRAGMENT = /* glsl */`
  vec4 scapeSoil = texture2D(uGroundNormalMap, scapeUv);
  float grain    = scapeSoil.a;
`

/**
 * The grit turns the normal. The projection is planar and world-space, so the
 * tangent frame is world x and world z with the surface's own up between
 * them: the map's x and y land straight in the ground plane and nothing has to
 * be built. Arithmetic on a texel already fetched — no branch, no second read.
 */
const SOIL_NORMAL_FRAGMENT = /* glsl */`
  vec3 scapeBump = vec3(scapeSoil.x * 2.0 - 1.0, 0.0, scapeSoil.y * 2.0 - 1.0) * ${GROUND_NORMAL_GAIN.toFixed(2)};

  normal = normalize(normal + mat3(viewMatrix) * scapeBump * scapeAmt * scapeGrainKeep);
`

/**
 * Where the ground's detail lies, by how far the face points at the sky.
 *
 * The detail is projected straight down, so a face of slope θ draws it
 * stretched by 1 / cos θ along its fall line. The gate was 0.3–0.9: a bank of
 * 26° already lost half its grit, sward and hummocks, and every turf bank in
 * the close frames was a smooth smear of vertex colour between textured
 * levels. It is full now while the stretch is under 1.8 (56°) and gone where
 * it passes 4 (76°) — the cut faces past that are the crag's (`strata.ts`).
 */
export const FLAT_GATE = [ 0.25, 0.55 ] as const

/**
 * The same soil, for a gpu that cannot afford to look for it three times.
 *
 * One dependent read on the ground itself: the soil texel, grain and tangent
 * together. It gives up the macro octave, the puddles' hollows and the
 * parallax march — not the relief, which used to go with them and left the
 * phone's ground a smooth sheet under any light.
 *
 * This is a steady-frame quality budget, not the context-loss fix. The connected
 * Pixel 10 a/b test traced that failure to the separate shadow-map depth pass.
 * See `quality.detailTaps`.
 */
const DETAIL_FRAGMENT_LITE = /* glsl */`
  #include <normal_fragment_begin>
  float scapeFlat = smoothstep(${FLAT_GATE[0].toFixed(2)}, ${FLAT_GATE[1].toFixed(2)}, vScapeFace.x);
  float scapeAmt  = uDetailStrength * scapeFlat;
  vec2 scapeUv    = vScapeGround * scapeDetailScale;
${REPEATS_FRAGMENT}
${SOIL_FRAGMENT}
${GRAIN_FRAGMENT}
${heathFragment('uDetailMap')}
${SOIL_NORMAL_FRAGMENT}
${HUMMOCK_FRAGMENT}
${MARGIN_FRAGMENT}
${GRAVEL_FRAGMENT}
${SWARD_FRAGMENT}
${propGrainFragment(false)}
${BOARD_FRAGMENT}
${COURSE_FRAGMENT}
${weatheringFragment('uDetailMap')}
`

function detailFragment (steps: number): string {
  return /* glsl */`
  #include <normal_fragment_begin>
  float scapeFlat = smoothstep(${FLAT_GATE[0].toFixed(2)}, ${FLAT_GATE[1].toFixed(2)}, vScapeFace.x);
  float scapeAmt  = uDetailStrength * scapeFlat;
  vec2 scapeUv    = vScapeGround * scapeDetailScale;
${PUDDLE_DECLARE}
${REPEATS_FRAGMENT}
${steps > 0 ? `  if (scapeAmt * scapeGrainKeep > 0.001) {${reliefFragment(steps)}  }\n` : ''}

  // The broad octave is its own map, not this one read slowly. A single field
  // sampled at two frequencies is self-similar by construction, so the patches
  // landed exactly where the grit was already darkest and the two reinforced
  // into a lumpy weave rather than reading as two different histories.
  vec2 wearUv = scapeUv * ${WEAR_TILE.toFixed(2)};
${SOIL_FRAGMENT}
${GRAIN_FRAGMENT}

  // A uniform branch — the keep is the same for every fragment of the frame —
  // so a frame too wide to show the patches does not fetch them.
  if (scapeWearKeep > 0.0) {
    float wear = texture2D(uWearMap, wearUv).r - 0.5;
    float macro = scapeAmt * scapeWearKeep * scapeDetailMacro * wear;
${PUDDLE_HOLLOW}
    diffuseColor.rgb *= 1.0 + macro * 1.15;

    // A damp patch is smoother than the grit in it, and that is most of what
    // tells wet ground from dry at this distance — the albedo barely moves.
    roughnessFactor = clamp(roughnessFactor - macro * 0.3, 0.05, 1.0);
  }
${heathFragment('uWearMap')}

  // The macro octave keeps its albedo and its roughness and deliberately loses
  // its normal. A metre-wide patch of wear is damp ground, not raised ground —
  // there is nothing there to catch the light on.
${SOIL_NORMAL_FRAGMENT}
${HUMMOCK_FRAGMENT}
${MARGIN_FRAGMENT}
${GRAVEL_FRAGMENT}
${SWARD_FRAGMENT}
${propGrainFragment(true)}
${BOARD_FRAGMENT}
${COURSE_FRAGMENT}
${weatheringFragment('uDetailMap')}
`
}

const SEASON_PARS_FRAGMENT = /* glsl */`
  uniform vec3 uSeasonTint;
  uniform float uSeasonTintAmount;
  uniform vec3 uSeasonSnow;
  uniform float uSeasonSnowAmount;
  uniform float uSeasonSnowLine;
  uniform float uSeasonAspect;
  uniform float uSeasonDrift;
`

/**
 * A number, as glsl will read it.
 *
 * Two constants shared between a module and a shader need one formatting, and
 * `toFixed` is the wrong one: it pads, so 1.6 arrives as `1.60` and a program a
 * test pins by its text changes whenever the padding does. What glsl es actually
 * requires is only that a float *have* a point — a bare `2` is an `int` literal
 * and will not promote into a `smoothstep` — so that is the whole rule here.
 */
function glslFloat (value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value)
}

/**
 * The year, applied to a surface.
 *
 * Two materials carry the entire scape, which is what makes a seasonal tint
 * awkward: a flat mix would take the falu red off the barn and the grey off the
 * granite along with the green off the meadow. So the tint weighs itself by how
 * far the albedo leans green — the one thing grass, leaves, moss and heather
 * have in common and paint, stone, sand and water have not — and by how light
 * that green is, which is what separates a birch canopy that goes gold from a
 * spruce that stays black-green all winter. Both terms are arithmetic on a
 * colour the fragment already holds; neither costs a fetch or an attribute.
 *
 * Snow needs world height, to keep it off the beach and off the seabed under the
 * shallows. It gets it without a varying. `vViewPosition` is minus the
 * view-space position, the view matrix is rigid, and the world height of a point
 * is therefore the camera's height less that position projected onto the view
 * matrix's second column — one dot product against one more interpolated float
 * on a program that already argues about its budget with a handset offering
 * sixty components in total.
 *
 * `lie` is how much of a surface snow can settle on. The ground weighs it by the
 * face angle; foliage has no normal varying and takes a constant, because a
 * grass tuft under snow reads as a white lump from every angle this camera has.
 */
function seasonFragment (lie: string, aspect: string, drift: string): string {
  // Interpolated from `landscape/drift.ts` rather than written out here, so the
  // cover a survey measures on the cpu and the cover this program draws are the
  // same four numbers rather than two sets that agree today.
  const band   = glslFloat(SNOW_BAND)
  const wander = glslFloat(SNOW_WANDER)
  const along  = glslFloat(WANDER_ALONG)
  const across = glslFloat(WANDER_ACROSS)

  return /* glsl */`
  float scapeGreen = clamp(
    (diffuseColor.g * 2.0 - diffuseColor.r - diffuseColor.b) / (diffuseColor.g + 0.05),
    0.0,
    1.0
  ) * smoothstep(0.045, 0.16, diffuseColor.g);

  diffuseColor.rgb = mix(diffuseColor.rgb, uSeasonTint, uSeasonTintAmount * scapeGreen);

  // Snow arrives as a wandering line rather than as a thinning sheet — a fixed
  // contour round an island reads as a stripe someone painted on it.
  float scapeWander = sin(vScapeGround.x * ${along}) * cos(vScapeGround.y * ${across});

  // And it comes down the shaded side further than the sunward one, and further
  // again down the side the weather is not on. The line itself moves rather than
  // the cover thinning: a thaw does not fade a snow field out, it eats it from
  // the bottom, and it eats the face that has been in the sun first — while the
  // wind never put any on the face it crosses in the first place. Both are
  // subtracted because a positive amount is a face turned *away* from its agent,
  // and that is the face that keeps its cover lowest.
  float scapeLine = uSeasonSnowLine - uSeasonAspect * (${aspect}) - uSeasonDrift * (${drift});
  float scapeLies = smoothstep(
    scapeLine,
    scapeLine + ${band},
    scapeAltitude + scapeWander * ${wander}
  );
  float scapeSnow = uSeasonSnowAmount * scapeLies * (${lie});
${HUMMOCK_SNOW}
  diffuseColor.rgb = mix(diffuseColor.rgb, uSeasonSnow, scapeSnow);

  // A drift is packed by the wind that built it and a scoured face keeps only
  // what fell straight down, so the lee is the smoother of the two surfaces —
  // which is most of what separates a bank of old snow from a dusting at a low
  // sun, and it costs one mix on a term the fragment is already holding.
  roughnessFactor = mix(
    roughnessFactor,
    mix(0.78, 0.56, clamp(${drift}, 0.0, 1.0)),
    scapeSnow
  );
`
}

/**
 * World height, without a varying.
 *
 * `vViewPosition` is minus the view-space position, the view matrix is rigid,
 * and the world height of a point is therefore the camera's height less that
 * position projected onto the view matrix's second column — one dot product on
 * a program that already argues about its varying budget with a handset
 * offering sixty components in total.
 *
 * Emitted once, ahead of everything that reads it, because two readers wanted
 * it: the snow line, which has needed it since snow learned to stay off the
 * beach, and the swash, which is the beach. A second local would be a second
 * dot product, and a second *name* for it would be the kind of thing that
 * drifts apart.
 */
const ALTITUDE_FRAGMENT = /* glsl */`
  float scapeAltitude = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz);
`

// The rain's film — on the ground and down the walls — is `runoff.ts`.

/** Lying snow settles on what faces the sky, and slides off what does not. */
const GROUND_LIE = 'smoothstep(0.22, 0.72, vScapeFace.x)'

/** A tuft or a bough holds snow whichever way its facets happen to point. */
const FOLIAGE_LIE = '0.55'

/** The ground knows which way it is turned, so its snow line swings with it. */
const GROUND_ASPECT = 'vScapeFace.y'

/** And with the other compass, off the same normal. */
const GROUND_DRIFT = 'vScapeFace.z'

/**
 * Foliage does not.
 *
 * Not an omission: a grass tuft is a billboarded scatter whose facets point
 * every way at once, so it has no aspect to read — and it does not declare the
 * varying that would carry one either. A hillside of grass still changes with
 * the aspect, because the ground it stands in does and the tufts are the
 * shorter thing.
 *
 * The drift reads the same, and for a second reason on top of that one: a tuft
 * standing in a drift is *buried* by it rather than turned out of it, and the
 * hillside it stands on already carries the line the burial would be measured
 * from.
 */
const FOLIAGE_ASPECT = '0.0'

/** The upright grain the one soil knob implies. */
/**
 * The vertex stage every scape material shares, and what each kind adds: the
 * face varying for the ground, the sway's uniforms for foliage, the outline a
 * loose instance is cut to (`loose.ts`).
 */
interface VertexKind {
  wind?:  unknown
  loose?: boolean
}

function scapeVertex (shader: string, extra: VertexKind, up: boolean): string {
  const patched = shader
    .replace('#include <common>', [
      '#include <common>',
      CLOUD_PARS_VERTEX,
      extra.wind ? WIND_PARS_VERTEX : '',
      up ? UP_PARS_VERTEX : '',
      extra.loose ? LOOSE_PARS_VERTEX : '',
    ].join('\n'))
    .replace('#include <project_vertex>', CLOUD_WORLD_VERTEX + (up ? UP_WORLD_VERTEX : ''))

  return extra.loose
    ? patched
      .replace('#include <beginnormal_vertex>', LOOSE_NORMAL_VERTEX)
      .replace('#include <begin_vertex>', LOOSE_VERTEX)
    : patched
}

export function propGrain (detailGrain: number): number {
  return Math.min(1, detailGrain * PROP_GRAIN_GAIN)
}

export function createScapeMaterials (
  config: LiveConfig,
  skip: ScapeSkips = NOTHING_SKIPPED,
  detailTaps = 6,
  textures: TextureCatalogue = createTextureCatalogue(config().seed),
  reliefSteps = 0,

  // Handed in rather than built here, because the lake reads the same four
  // uniforms and two records written from one config are two answers on any
  // frame where only one of them is written. A default for the tests and the
  // prop viewer, which have no lake to disagree with.
  shadow: CloudShadow = createCloudShadow(config, textures),

  // The same arrangement for the same reason: the landscape bakes it once the
  // dressing stands, and both materials read the one map.
  occlusion: SkyOcclusion = createSkyOcclusion(),
): ScapeMaterials {
  // The lite path has one fetch to spend and no relief to march through, so a
  // tier below the full tap budget is a tier with flat soil whatever its relief
  // count says.
  const relief   = detailTaps >= 6 ? Math.max(0, Math.round(reliefSteps)) : 0
  const injected = detailTaps >= 6 ? detailFragment(relief) : DETAIL_FRAGMENT_LITE

  // Asked for by name rather than built here. Every map in the scape is in
  // `textures/catalogue.ts`, which is also what makes the lake's ripple and this
  // ground's grain provably two different noises rather than two names for one.
  const detailMap = textures.get('ground.grain')
  const wearMap   = textures.get('ground.wear')

  // Every tier: the soil's grain and its relief are one texel of this map.
  const normalMap = textures.get('ground.normal')
  const barkMap   = textures.get('prop.bark')

  // The compass, and the one uniform the vertex stage reads. Shared rather than
  // filed with the year, because it is the same bearing for anything that emits
  // the face varying whether or not that material has a season.
  const shadeDir: IUniform<Vector2> = { value: new Vector2() }
  const shadeScratch: Vec2          = { x: 0, z: 0 }

  // The second compass, filed with the first because it is the same kind of
  // thing: a bearing the face varying is resolved against, shared by anything
  // that emits one. It is not the wind the grass sways on — that one veers with
  // the gust and lives in `wind` below. A winter's drift is the base bearing.
  const driftDir: IUniform<Vector2>      = { value: new Vector2() }
  const driftScratch: Vec2               = { x: 0, z: 0 }
  const shared: Record<string, IUniform> = {
    ...shadow.uniforms,
    ...occlusion.uniforms,
    uShadeDir: shadeDir,
    uDriftDir: driftDir,
  }
  const windDir: IUniform<Vector2>     = { value: new Vector2(1, 0) }
  const wind: Record<string, IUniform> = {
    uWindPhase:    { value: 0 },
    uWindStrength: { value: config().wind.strength },
    uWindDir:      windDir,
  }
  const detail: Record<string, IUniform> = {
    uDetailMap:       { value: detailMap },
    uGroundNormalMap: { value: normalMap },
    uWearMap:         { value: wearMap },
    uBarkMap:         { value: barkMap },
    uDetailStrength:  { value: config().terrain.detailGrain },
    uPropGrain:       { value: propGrain(config().terrain.detailGrain) },
  }

  // Both materials share these instances, so the year is written once a frame
  // and both programs read the same numbers — there is no seam where the grass
  // could be in a different week from the ground it stands in.
  const seasonTint: IUniform<Color>      = { value: new Color() }
  const seasonSnow: IUniform<Color>      = { value: new Color() }
  const season: Record<string, IUniform> = {
    uSeasonTint:       seasonTint,
    uSeasonTintAmount: { value: 0 },
    uSeasonSnow:       seasonSnow,
    uSeasonSnowAmount: { value: 0 },
    uSeasonSnowLine:   { value: config().terrain.waterLevel },
    uSeasonAspect:     { value: config().season.snowSwing },
    uSeasonDrift:      { value: config().season.snowDrift },
  }

  // Its own record rather than a field of `season`, because it is its own clock.
  // Both materials share the instance for the same reason they share the year's:
  // the grass and the ground it stands in cannot be in two different showers.
  const weather: Record<string, IUniform> = { uWetAmount: { value: 0 }}

  // The shore. Only the ground reads it — the band is a gradient and a shelter
  // taken off the face varying, and foliage emits none — so unlike the year and
  // the shower there is no second program to keep in step. The foam colour is
  // the palette's own, read every frame like everything else here, because the
  // white the surf is drawn in is a knob and a shore whose lace disagreed with
  // the breaker beside it would be two answers to one question.
  const swashFoam: IUniform<Color>      = { value: new Color(config().palette.foam) }
  const swashRun: IUniform<Vector2>     = { value: new Vector2(1, 0) }
  const swash: Record<string, IUniform> = {
    uSwashFoamColor: swashFoam,
    uSwashRun:       swashRun,
    uSwashLevel:     { value: config().terrain.waterLevel },
    uSwashHeight:    { value: 0 },
    uSwashSteepness: { value: 1 },
    uSwashPhase:     { value: 0 },
    uSwashK:         { value: 0 },
    uSwashReach:     { value: config().swash.reach },
    uSwashSteep:     { value: config().swash.steep },
    uSwashWet:       { value: config().swash.wet },
    uSwashSoak:      { value: config().swash.soak },
    uSwashFoam:      { value: config().swash.foam },
    uSwashLee:       { value: config().swash.lee },
  }

  /**
   * Only the ground carries the face varying the puddles are weighted by, and
   * only its full program reads the wear map the hollows are; every other
   * ground program is the same ground, dry of puddles. See `puddle.ts`.
   */
  function puddleFor (up: boolean, extra: Injection): string {
    return up && extra.detail && detailTaps >= 6 ? PUDDLE_FRAGMENT : ''
  }

  interface Injection {
    wind?:   Record<string, IUniform>
    detail?: Record<string, IUniform>

    /** How lying snow weights itself on this material. Absent means no season. */
    lie?: string

    /** Whether each instance takes its own outline (`loose.ts`). */
    loose?: boolean
  }

  function attachScape (material: MeshStandardMaterial, key: string, extra: Injection = {}): void {
    // The normal varying is written for whoever reads it, and both readers are
    // on the ground: the grain needs it, and so does snow. Foliage has neither,
    // and still declares nothing.
    const up             = Boolean(extra.detail) || extra.lie === GROUND_LIE

    // Tied to the varying rather than chosen alongside it: the aspect lives in
    // `vScapeFace.y`, so a material that does not emit the varying cannot read
    // one, and there is no third state where the two disagree.
    const puddle         = puddleFor(up, extra)
    const aspect         = up ? GROUND_ASPECT : FOLIAGE_ASPECT
    const drift          = up ? GROUND_DRIFT : FOLIAGE_ASPECT
    const normalFragment = [
      // The soil, then the relief and cover the far coast's mesh is too
      // coarse to draw (`massif.ts`) — only a vertex that marks itself takes it.
      extra.detail ? injected + MASSIF_FRAGMENT : '#include <normal_fragment_begin>',
      extra.lie ? ALTITUDE_FRAGMENT : '',
      extra.lie ? wetFragment(extra.lie, up) : '',

      puddle,

      // Between the shower and the year, and in that order for the reason the
      // shower is before the snow: a coast does all three in a week, and what
      // it ends up with is white over wet over whatever the sea left. Only a
      // material that carries the face varying can have a swash on it, because
      // the band is a gradient and a shelter read off that varying — foliage
      // has neither, and a tuft standing in the wash is wet by the sand it is
      // standing in.
      up ? SWASH_FRAGMENT : '',
      extra.lie ? seasonFragment(extra.lie, aspect, drift) : '',

      // Last, so the snow it cuts rock through is the snow the year laid.
      extra.detail ? mottleFragment(detailTaps >= 6) : '',
    ].join('\n')

    // Resolved out here rather than inside the closure. Which uniforms the
    // fragment declares is decided once, when the material is built, and a
    // decision taken per compile is a branch in a function three already
    // considers long enough.
    const detailPars = extra.detail
      ? DETAIL_PARS_FRAGMENT + MOTTLE_PARS_FRAGMENT + MASSIF_PARS_FRAGMENT + HUMMOCK_PARS_FRAGMENT + GRAVEL_PARS_FRAGMENT + SWARD_PARS_FRAGMENT + (detailTaps >= 6 ? DETAIL_FULL_PARS_FRAGMENT : '')
      : ''

    // `?skip=inject` leaves the mesh, the geometry and the vertex colours exactly
    // as they are and takes only the shader patch away — so what draws is the
    // stock `MeshStandardMaterial` the library's own starters run on the handset
    // without trouble. If the scape survives this and dies without it, the
    // injection is the answer; if it dies either way, the injection never was.
    if (!skip.has('inject'))
      material.onBeforeCompile = (program: WebGLProgramParametersWithUniforms) => {
        Object.assign(
          program.uniforms,
          shared,
          extra.wind,
          extra.detail,
          extra.lie ? season : null,
          extra.lie ? weather : null,
          up ? swash : null,
        )

        // The normal varying rides with the ground pass rather than with the
        // cloud shadow, so foliage — which has nothing to read it — never
        // declares a varying it cannot use. Tidy rather than load-bearing: see
        // the note above CLOUD_PARS_VERTEX for what this was once thought to fix.
        program.vertexShader = scapeVertex(program.vertexShader, extra, up)

        // Foliage is the material with the wind in it: it sways, and its far
        // side is lit through the crown (`diffuse.ts`).
        if (extra.wind) {
          program.vertexShader   = program.vertexShader.replace('#include <begin_vertex>', WIND_VERTEX)
          program.fragmentShader = program.fragmentShader.replace('#include <lights_fragment_end>', TRANSMIT_FRAGMENT)
        }

        // No surface is a lambert plate to the direct light (`diffuse.ts`):
        // a canopy by how green its albedo is (foliage outright), a rough
        // solid with a back-scatter and a surge otherwise, snow lambert.
        program.fragmentShader = program.fragmentShader
          .replace('#include <lights_physical_pars_fragment>', diffuseLighting(Boolean(extra.wind)))
          .replace('#include <common>', [
            '#include <common>',
            CLOUD_PARS_FRAGMENT,
            AIR_SHADE_DEFINE('scapeShade'),
            occlusion.glsl,
            up ? UP_PARS_FRAGMENT : '',
            detailPars,
            extra.lie ? WET_PARS_FRAGMENT : '',
            up ? SWASH_PARS_FRAGMENT : '',
            extra.lie ? SEASON_PARS_FRAGMENT : '',
          ].join('\n'))
          .replace('#include <color_fragment>', CLOUD_FRAGMENT)
          .replace('#include <aomap_fragment>', SKY_FRAGMENT)

        if (extra.detail || extra.lie)
          program.fragmentShader = program.fragmentShader
            .replace('#include <normal_fragment_begin>', normalFragment)
      }
    // The taps belong in the key: two materials that differ only by an injected
    // shader are identical as far as three's own cache is concerned, and it
    // would hand the second one the first one's program.
    material.customProgramCacheKey = () => `${key}:${detailTaps}:${relief}:${occlusion.march}`

    // The same key doubles as the material's name, because a name is the only
    // thing three prints when a program fails to link — `Material Name:` on an
    // unnamed material is blank, and a driver that refuses to link without
    // filling in the info log leaves a blank line as the entire diagnosis. An
    // android handset produced six of those in one run.
    material.name = key
  }

  const ground  = kitMaterial({ roughness: 0.96, metalness: 0, flatShading: false })
  const foliage = kitMaterial({ roughness: 0.92, metalness: 0, flatShading: false })
  const loose   = kitMaterial({ roughness: 0.96, metalness: 0, flatShading: false })

  // `?skip=detail` keeps the cloud shadow — one texture fetch — and drops the
  // ground grain, which is six. The two halves of the injection cost very
  // different amounts, so which of them a device cannot take is worth knowing
  // separately: the cloud shadow is the more visible of the two by far.
  const groundInjection: Injection = skip.has('detail') ? { lie: GROUND_LIE } : { detail, lie: GROUND_LIE }
  attachScape(ground, 'scape-ground', groundInjection)
  // A program of its own, compiled only where a loose family is drawn.
  attachScape(loose, 'scape-loose', { ...groundInjection, loose: true })
  attachScape(foliage, 'scape-foliage', { wind, lie: FOLIAGE_LIE })

  markShared(ground)
  markShared(foliage)
  markShared(loose)

  return {
    ground,
    foliage,
    loose,

    // Uniforms are refreshed from the config every frame rather than captured
    // at build. The scape's tuning surface is the config object, and a knob
    // that only takes effect on reload is not a knob.
    update (breeze, year, sky, shore) {
      // The cloud shadow is not written here. `cloud-shadow.ts` owns the four
      // uniforms these materials share with the lake, and the landscape
      // advances it once a frame — one shadow for the ground, the grass and
      // the sound, rather than three that agree most of the time.
      windDir.value.set(breeze.dirX, breeze.dirZ)
      wind.uWindPhase.value        = breeze.travel
      wind.uWindStrength.value     = breeze.strength
      detail.uDetailStrength.value = config().terrain.detailGrain
      detail.uPropGrain.value      = propGrain(config().terrain.detailGrain)

      seasonTint.value.copy(year.tint)
      seasonSnow.value.copy(year.snowColor)
      season.uSeasonTintAmount.value = year.tintAmount
      season.uSeasonSnowAmount.value = year.snow
      season.uSeasonSnowLine.value   = year.snowLine
      season.uSeasonAspect.value     = config().season.snowSwing
      season.uSeasonDrift.value      = config().season.snowDrift
      weather.uWetAmount.value       = sky.wet

      // The shore, off the one sea. The run bearing and the phase are the
      // dominant swell train's own, handed over rather than re-derived, so the
      // bore walking up a beach and the crest that raised it are one wave.
      swashFoam.value.set(config().palette.foam)
      swashRun.value.set(shore.runX, shore.runZ)
      setSwash(swash, shore, config().swash)

      // Read here rather than resolved once at build, for the reason every
      // other line in this function is: `daylight.azimuth` is a slider, and a
      // scape whose sun can be swung round without the moss and the snow
      // following it has two compasses.
      shadeDirection(config().daylight.azimuth, shadeScratch)
      shadeDir.value.set(shadeScratch.x, shadeScratch.z)
      driftDirection(config().wind.bearing, driftScratch)
      driftDir.value.set(driftScratch.x, driftScratch.z)
    },

    dispose () {
      // The catalogue's textures belong to the catalogue. Whoever built it frees
      // it — freeing a shared map from one of its consumers is how the *other*
      // consumer ends up sampling a disposed texture after a rebuild.
      ground.dispose()
      foliage.dispose()
      loose.dispose()
    },
  }
}

// perf: three materials for the entire scape — the ground, the foliage and the
// loose ground (one more compile, only where a loose family is drawn), and
// every mesh and InstancedMesh shares them.
