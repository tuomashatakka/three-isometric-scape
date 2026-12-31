import {
  Color,
  DataTexture,
  Fog,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  Vector3,
  Vector4,
} from 'three'
import type {
  DirectionalLight,
  HemisphereLight,
  Object3D,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { defineModule } from 'threejs-scene'
import type { SceneContext } from 'threejs-scene'
import { standardLighting } from 'threejs-scene/modules/lighting'
import { deckMeanShade, skyCover } from './cloud-shadow.ts'
import { airBeamShare, airGlow, airLift } from './phase.ts'
import { airHaze, burnOff, dampAir, groundFogAmount, hazeExtinction, showerExtinction, installAerialPerspective, packFogFar, packFogNear, seaSmokeShare } from './aerial.ts'
import { haarAmount } from './haar.ts'
import { seaSmokeAmount, snowAmount } from './season.ts'
import type { FloorState } from './place-light.ts'
import { groundAlbedo, groundBounce, iceblink } from './ground-bounce.ts'
import { luminance } from './white-balance.ts'
import { airPolarised, planeLevel } from './polariser.ts'
import { gradeAmount, installDirectFilm, mesopic, nightAmount, packExposure } from './film.ts'
import { SKY_FILL, installSkyLight } from './sky-light.ts'
import { landmassTerrain } from './config.ts'
import type { LiveConfig, ScapeConfig, ScapeModule } from './config.ts'
import { createDaylight } from './daylight.ts'
import { FRONT_SCATTER, adaptExposure, isCut, frontVeil, groundKey, incidentLight, landShare, meteredExposure, overcast } from './exposure.ts'
import type { DaylightState } from './daylight.ts'
import type { AtmosphereQuality } from './quality.ts'
import type { WeatherState } from './weather.ts'
import type { WindState } from './wind.ts'


/** The atmosphere module, plus the sun position the post chain needs for god rays. */
export interface Atmosphere {
  module: ScapeModule

  /** Sun position in world space, refreshed every frame. Read it, never write it. */
  sunPosition: Vector3

  /** The ground the rig is lit with, refreshed every frame (`place-light.ts`). Read only. */
  floor: FloorState

  /** Live sky state — what time of day it is, resolved into colours. Read only. */
  daylight: DaylightState
}

export interface AtmosphereOptions {
  camera:  OrthographicCamera
  config:  LiveConfig
  quality: AtmosphereQuality

  /**
   * Whether the shadow map will actually be rebuilt on this frame.
   *
   * The fitted frustum is written into `sun.shadow.camera` and read only when
   * the map renders, so fitting it on a frame that will reuse the last map is
   * work with nowhere to go. `scene/runtime.ts` owns the cadence and answers
   * this; without one, every frame draws its own map and every frame needs a fit.
   */
  shadowDue?(): boolean

  /**
   * No post chain on this build: the film develops inside the materials
   * (`film.ts`), and the exposure uniform carries the grade's strength too.
   */
  directFilm?: boolean

  /** The wind and the front, for the night bank: a calm after rain is what fills the low ground. Absent, no bank. */
  wind?:    WindState
  weather?: WeatherState
}


interface LightingRig {
  scene: Scene
  sun:   DirectionalLight
  hemi:  HemisphereLight
}

const SUN_DISTANCE = 150
const MAX_FOG      = 0.94
const SKY_STEPS    = 64

/** Canopy clearance over the terrain's own relief, in metres. */
const CANOPY = 7

const corner   = new Vector3()
const ground   = [ new Vector3(), new Vector3(), new Vector3(), new Vector3() ]
const right    = new Vector3()
const up       = new Vector3()
const forward  = new Vector3()
const lightX   = new Vector3()
const lightY   = new Vector3()
const lightZ   = new Vector3()
const eyeRay   = new Vector3()
const eyeUp    = new Vector3()
const focus    = new Vector3()
const WORLD_UP = new Vector3(0, 1, 0)
const FALLBACK = new Vector3(0, 0, 1)


function isDirectionalLight (object: Object3D): object is DirectionalLight {
  return (object as DirectionalLight).isDirectionalLight === true
}

function isHemisphereLight (object: Object3D): object is HemisphereLight {
  return (object as HemisphereLight).isHemisphereLight === true
}

function mountLighting (
  ctx: SceneContext,
  lighting: ScapeModule,
): LightingRig | null {
  const before = ctx.scene.children.length
  lighting.build(ctx)

  const added = ctx.scene.children.slice(before)
  const sun   = added.find(isDirectionalLight)
  const hemi  = added.find(isHemisphereLight)
  if (!sun || !hemi)
    return null

  sun.shadow.bias       = -0.0004
  sun.shadow.normalBias = 0.035
  sun.shadow.radius     = 2
  return { scene: ctx.scene, sun, hemi }
}

function visibleGround (
  camera: OrthographicCamera,
  target: Vector3,
  viewSize: number,
): Vector3[] {
  right.setFromMatrixColumn(camera.matrixWorld, 0)
  up.setFromMatrixColumn(camera.matrixWorld, 1)
  forward.setFromMatrixColumn(camera.matrixWorld, 2).negate()

  const aspect     = camera.right !== camera.left
    ? (camera.right - camera.left) / (camera.top - camera.bottom)
    : 1
  const halfHeight = viewSize / 2
  const halfWidth  = halfHeight * aspect
  let index        = 0

  for (const sx of [ -1, 1 ])
    for (const sy of [ -1, 1 ]) {
      corner.copy(target)
        .addScaledVector(right, sx * halfWidth)
        .addScaledVector(up, sy * halfHeight)

      const travel = Math.abs(forward.y) < 1e-4
        ? 0
        : (target.y - corner.y) / forward.y
      ground[index].copy(corner).addScaledVector(forward, travel)
      index += 1
    }

  return ground
}

function fitShadow (
  sun: DirectionalLight,
  camera: OrthographicCamera,
  target: Vector3,
  viewSize: number,
  tallest: number,
): void {
  const corners = visibleGround(camera, target, viewSize)

  lightZ.copy(sun.position).sub(sun.target.position)
    .normalize()
  lightX.crossVectors(WORLD_UP, lightZ)
  if (lightX.lengthSq() < 1e-6)
    lightX.crossVectors(FALLBACK, lightZ)
  lightX.normalize()
  lightY.crossVectors(lightZ, lightX).normalize()

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity

  for (const point of corners) {
    corner.copy(point).sub(sun.target.position)

    const x = corner.dot(lightX)
    const y = corner.dot(lightY)
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }

  // Margin for what stands *outside* the visible ground yet still throws a
  // shadow into it. The terrain casts too, and it is by far the tallest thing
  // here — a margin sized for a spruce clips every ridge shadow at the frame
  // edge, which is what makes hills look like they are lit from inside.
  const reach   = tallest / Math.max(0.25, lightZ.y)
  const shadow  = sun.shadow.camera
  shadow.left   = minX - reach
  shadow.right  = maxX + reach
  shadow.bottom = minY - reach
  shadow.top    = maxY + reach
  shadow.near   = 1
  shadow.far    = SUN_DISTANCE * 2 + reach
  shadow.updateProjectionMatrix()
}

function readCameraFocus (camera: OrthographicCamera): Vector3 {
  const target = camera.userData.target as readonly [number, number, number] | undefined
  if (target)
    focus.set(target[0], target[1], target[2])
  else
    focus.set(0, 0, 0)
  return focus
}

export function createAtmosphereLayer ({
  camera,
  config,
  quality,
  shadowDue = () => true,
  directFilm = false,
  wind,
  weather,
}: AtmosphereOptions): Atmosphere {
  // Read once, for the things built once: the lights' colours, the fog's, and
  // the bounce anchor. Nothing on the overlay writes a palette entry, and a
  // light's colour is set at construction — the per-frame reads below all go
  // back to the store instead.
  const authored = config()
  installAerialPerspective(authored.atmosphere.hazeHeight, authored.terrain.waterLevel, {
    ceiling: authored.terrain.waterLevel + authored.haar.top,
    depth:   authored.haar.depth,
  })
  installSkyLight()

  const daylight = createDaylight(config)

  // The iris's own value: on the direct path the uniform is not the exposure
  // alone, so the adaptation reads this and never the renderer.
  let exposure = 1

  /** What the meter reads off the light the rig casts this frame (`exposure.ts`). */
  let metered = 1

  /** The share of the key the front takes this frame. */
  let veil = 0
  // The mist the frame is in this frame: the dry-day mist thickened by the wet (`dampAir`).
  let mist = 0

  /** The snow lying this week, 0..1: the air over it is lit from both sides. */
  let lying = 0

  function expose (renderer: WebGLRenderer, next: number): void {
    exposure                     = next
    renderer.toneMappingExposure = directFilm
      ? packExposure(next, gradeAmount(config().look), config().look.lens, nightAmount(sky.day))
      : next
  }

  // `sky` is the live state object, and `direction` is its vector — both are
  // mutated in place by `sample`, never reassigned, so everything downstream can
  // hold the reference instead of being pushed a new one every frame.
  const sky         = daylight.sample(config().daylight.time, config().season.time)
  const direction   = sky.direction
  const sunPosition = new Vector3()
  const horizon     = new Color()
  const turf        = new Color(authored.palette.meadow)
  const snow        = new Color(authored.palette.snow)
  const floor       = new Color()
  const lit         = { mean: new Color(), snow: new Vector4() }
  const tallest     = Math.max(
    ...authored.archipelago.landmasses.map(
      landmass => landmassTerrain(authored, landmass).height,
    ),
  ) + CANOPY

  const lighting = standardLighting<ScapeConfig>({
    env: false,
    sun: {
      color:         sky.sun.getHex(),
      intensity:     authored.atmosphere.sunStrength,
      position:      [ direction.x, direction.y, direction.z ],
      shadowMapSize: quality.shadowMapSize,
      shadowFrustum: 64,
      shadowFar:     400,
    },
    hemi: {
      skyColor:    authored.atmosphere.hemiSky,
      groundColor: 0x000000,
      // Set every frame from the sun's own light (`skyBeamShare` in sky-light.ts).
      intensity:   0,
    },
  })

  const fog             = new Fog(authored.palette.fog, 1, 2)
  const skyData         = new Uint8Array(SKY_STEPS * 4)
  const skyTexture      = new DataTexture(skyData, 1, SKY_STEPS, RGBAFormat)
  skyTexture.colorSpace = SRGBColorSpace
  skyTexture.magFilter  = LinearFilter
  skyTexture.minFilter  = LinearFilter

  let rig: LightingRig | null                 = null
  let ownerScene: Scene | null                = null
  let previousFog: Scene['fog']               = null
  let previousBackground: Scene['background'] = null

  // What the ramp was last painted from. These two colours are the entire input
  // to `paintSky`, so colours that match can only produce bytes that match.
  const paintedHorizon = new Color()
  const paintedTop     = new Color()

  let painted = false

  /**
   * Repaint the sky ramp, and only hand it to the gpu when it has actually
   * changed.
   *
   * This used to set `needsUpdate` on every frame, which is what cost the scape
   * its context on an android handset. A texture marked dirty is re-uploaded,
   * and re-uploading one that in-flight draw calls still reference makes a
   * tile-based driver ghost a fresh backing store rather than overwrite the live
   * one. At thirty frames a second those pile up until the allocator has nothing
   * left to give, and the failure surfaces at the next surface allocation:
   *
   *     WebGL warning: <Present>: Swap chain surface creation failed.
   *     WebGL context was lost.
   *
   * Which is why the loss was always somewhere around fifteen to twenty seconds
   * in, why it never depended on the tier, the resolution or the post chain, and
   * why the library's own starters — which upload no textures at all — never
   * showed it.
   *
   * The ramp is eight-bit, so the comparison is exact rather than a tolerance:
   * whenever the quantised bytes come out the same the upload was a no-op that
   * cost a buffer anyway. On a slow dawn that is almost every frame.
   */
  function paintSky (): void {
    // Cheaper still than finding out the bytes match: notice that the colours
    // they would have been computed from match, and never run the ramp at all.
    // On a stopped clock — which is most of the time anyone spends looking at a
    // paused scape — that is sixty-four texels and a hundred and ninety-two
    // gamma curves a frame that never happen.
    if (painted && paintedHorizon.equals(horizon) && paintedTop.equals(sky.skyTop))
      return

    paintedHorizon.copy(horizon)
    paintedTop.copy(sky.skyTop)
    painted = true

    let changed = false

    for (let index = 0; index < SKY_STEPS; index += 1) {
      const t      = index / (SKY_STEPS - 1)
      const amount = t * t
      const offset = index * 4

      const top = sky.skyTop

      const r = Math.round((horizon.r + (top.r - horizon.r) * amount) ** (1 / 2.2) * 255)
      const g = Math.round((horizon.g + (top.g - horizon.g) * amount) ** (1 / 2.2) * 255)
      const b = Math.round((horizon.b + (top.b - horizon.b) * amount) ** (1 / 2.2) * 255)

      if (skyData[offset] !== r || skyData[offset + 1] !== g || skyData[offset + 2] !== b)
        changed = true

      skyData[offset]     = r
      skyData[offset + 1] = g
      skyData[offset + 2] = b
      skyData[offset + 3] = 255
    }

    if (changed)
      skyTexture.needsUpdate = true
  }

  function scatter (): void {
    horizon.copy(sky.horizon)
    // The air's light leans by its phase (`phase.ts`): toward the sun's colour
    // when the eye's ray runs near the beam through a haze, toward the dome's
    // when the sun is high or behind. One colour, so the fog, the sky's lower
    // band and everything hazed in the frame lean together.
    eyeRay.setFromMatrixColumn(camera.matrixWorld, 2).negate()
    eyeUp.setFromMatrixColumn(camera.matrixWorld, 1)
      .normalize()

    // Its amount leans by the same phase (`airLift`): a haze into a low sun
    // is bright, the same haze with the sun behind is dark and clear. Both go
    // with the key's unveiled share — a shut front scatters the beam evenly,
    // so the air under it has no bearing to lean toward and is the cloud's grey.
    const haze   = Math.min(1, airHaze(config().atmosphere.fogDensity, mist) * 1.4)
    const reach  = Math.max(1e-6, direction.length())
    const cosine = eyeRay.dot(direction) / reach
    const beam   = airBeamShare(skyCover(config().atmosphere.cloudCover, config().weather.rain), 1 - veil)
    const glow   = airGlow(cosine, haze, direction.y / reach, beam)

    if (glow > 0)
      horizon.lerp(sky.sun, glow)
    else
      horizon.lerp(sky.skyTop, -glow)

    // The filter on the lens takes the air's polarised share (`polariser.ts`).
    sky.airLift = airLift(cosine, haze, direction.y / reach, beam) *
      airPolarised(cosine, planeLevel(eyeRay, direction, eyeUp), beam * (1 - haze))
    horizon.multiplyScalar(sky.airLift * iceblink(lying))

    // The air is stated as it prints. On the direct path it goes in past the
    // iris; a chain mixes it into the scene and exposes both, which opened it up
    // with the land: at a daylight stop the desktop's islands stood in a veil two
    // to five times the phone's. So a chain is handed it with the iris divided out.
    sky.printed = directFilm ? 1 : 1 / Math.max(exposure, 1e-3)
    fog.color.copy(horizon).multiplyScalar(sky.printed)

    // three mixes the fog in *after* the tone-mapping stage, so on the direct
    // path the air never passes through the film's eye: it is seen here
    // instead, once a frame. A chain sees it in the lens, with the surface.
    if (directFilm) {
      const seen = mesopic([ fog.color.r, fog.color.g, fog.color.b ], nightAmount(sky.day) * gradeAmount(config().look))
      fog.color.setRGB(seen[0], seen[1], seen[2])
    }
    paintSky()
  }

  function reframe (elapsed: number, delta: number): void {
    camera.updateMatrixWorld()

    // The clock lives in the config, so scrubbing the overlay's time slider and
    // letting the cycle run are the same operation on the same number.
    const clock = config().daylight
    clock.time  = (clock.time + delta * clock.speed / 60) % 1
    // The year is the other clock's number in the same config, so the arc the
    // sun is on this week is read rather than tracked — one authority for the
    // year, whichever module happens to be advancing it.
    daylight.sample(clock.time, config().season.time)
    // Under a front the sky is the cloud's grey, not the clear dome's blue:
    // the dome, the haze, the hemisphere and the key all lose their chroma by
    // the veil (`exposure.ts`), so the sea mirrors an overcast too.
    veil  = weather ? frontVeil(weather.fall) : 0
    lying = snowAmount(config().season.time) * config().season.snow
    overcast(sky.horizon, veil, sky.day)
    overcast(sky.skyTop, veil, sky.day)
    overcast(sky.hemiSky, veil, sky.day)
    overcast(sky.sun, veil, sky.day)

    const target   = readCameraFocus(camera)
    const viewSize = camera.userData.viewSize as number ?? config().camera.viewSize
    const breath   = 1 + (
      Math.sin(elapsed * 0.041) * 0.6 +
      Math.sin(elapsed * 0.017) * 0.4
    ) * config().atmosphere.fogBreath
    mist             = dampAir(config().atmosphere.mistAmount, weather?.wet ?? 0)

    const haze       = hazeExtinction(airHaze(config().atmosphere.fogDensity, mist), breath, MAX_FOG)
    // A shower closes the distance: the fall's extinction adds to the haze's
    // (`showerExtinction`), so a squall takes the far shore and a snow shower
    // the next island, while the yard, metres from its eye, stays clear.
    const extinction = weather ? showerExtinction(haze, weather.fall, weather.sleet, weather.hail) : haze

    // `near` is not a distance here: the aerial chunk reads it as the ground
    // fog's optical depth with the night bank in its fraction, and the clear
    // radius is compiled in. See `haar.ts`.
    const bank = wind && weather ? haarAmount(config().haar, sky.day, wind.strength, weather.wet, mist) : 0
    // The front veils the key and scatters part of it into the sky
    // (`exposure.ts`): a squall falls through grey light, not through sun.
    // The deck's shade blocks only the sun the front has left .
    const shade = deckMeanShade(skyCover(config().atmosphere.cloudCover, config().weather.rain)) * (1 - veil)
    // The sun lifts the night's fog by what of its beam reaches the ground
    // (`burnOff`): a clear noon has none, a front keeps a mist all day.
    const burn = burnOff(direction.y / Math.max(1e-6, direction.length()), 1 - veil - shade)
    fog.near   = packFogNear(groundFogAmount(mist, breath, sky.day, burn), bank)
    // The sea smoke rides the extinction length's fraction: the same fog on
    // the ground as the mist, decided by the year — the water steams in the
    // weeks it is open under a winter sky. See `seaSmoke` in `aerial.ts`.
    fog.far  = packFogFar(extinction, seaSmokeShare(seaSmokeAmount(config().season.time), mist))
    scatter()

    if (!rig)
      return

    rig.sun.color.copy(sky.sun)
    rig.sun.intensity = sky.sunStrength * (1 - veil)
    // What is left of the key under the front is scattered forward through
    // the cloud, not a disc: its shadow map fades with the veil, so a squall
    // casts no hard shadow of a post across the yard.
    rig.sun.shadow.intensity = 1 - veil
    rig.hemi.color.copy(sky.hemiSky)

    // The floor is the ground under this light, as it lies this week: turf or
    // snow, sunlit or under the deck (`ground-bounce.ts`). It replaced a fixed
    // olive and a second directional light aimed up from the anti-sun.
    rig.hemi.groundColor.copy(groundBounce(floor, {
      turf,
      snow,
      cover:        lying,
      sky:          sky.hemiSky,
      skyIntensity: rig.hemi.intensity,
      key:          sky.sun,
      keyIntensity: rig.sun.intensity,
      keyHeight:    direction.y,
      shade,
    }))
    lit.snow.set(snow.r, snow.g, snow.b, Math.min(1, lying))
    rig.hemi.intensity = sky.hemiStrength * SKY_FILL * (1 + FRONT_SCATTER * veil)
    // The meter reads the light, then the ground it is pointed at (`groundKey`).
    metered = meteredExposure(
      incidentLight(rig.sun.color, rig.sun.intensity, direction.y, rig.hemi.color, rig.hemi.intensity, shade),
      sky.day,
      groundKey(luminance(groundAlbedo(lit.mean, turf, snow, lying)), landShare(viewSize)),
      lying,
    )

    rig.sun.position.copy(target).addScaledVector(direction, SUN_DISTANCE)
    sunPosition.copy(rig.sun.position)
    rig.sun.target.position.copy(target)
    rig.sun.target.updateMatrixWorld()

    if (rig.sun.castShadow && shadowDue())
      fitShadow(rig.sun, camera, target, viewSize, tallest)
  }

  /** The hour, the week and the frame at the last tick, to tell a cut from a drift. */
  let last = { clock: 0, year: 0, view: 1 }

  function sceneNow (): typeof last {
    return {
      clock: config().daylight.time,
      year:  config().season.time,
      view:  camera.userData.viewSize as number ?? config().camera.viewSize,
    }
  }

  const module = defineModule<ScapeConfig>({
    name: 'atmosphere',

    build (ctx) {
      ownerScene        = ctx.scene
      previousFog       = ctx.scene.fog
      previousBackground = ctx.scene.background
      rig = mountLighting(ctx, lighting)

      if (rig)
        rig.sun.castShadow = quality.shadows

      ctx.scene.fog        = fog
      ctx.scene.background = skyTexture

      reframe(0, 0)
      last = sceneNow()
      installDirectFilm(ctx.renderer, directFilm)
      expose(ctx.renderer, metered)
    },

    update (_state, frame, ctx) {
      reframe(frame.elapsed, frame.delta)

      // The iris follows the meter (`exposure.ts`), but a scrub of the hour or
      // the week and a jump of the frame are cuts, not drifts, and are metered at
      // once. Adapting through them printed each pose of a tour at the last one's stop.
      const now = sceneNow()
      const cut = isCut(last, now)
      last      = now
      expose(ctx.renderer, cut ? metered : adaptExposure(exposure, metered, frame.delta))
    },

    dispose () {
      if (ownerScene?.fog === fog)
        ownerScene.fog = previousFog
      if (ownerScene?.background === skyTexture)
        ownerScene.background = previousBackground

      skyTexture.dispose()
      lighting.dispose?.()

      rig                = null
      ownerScene         = null
      previousFog        = null
      previousBackground = null
    },
  })

  return { module, sunPosition, floor: lit, daylight: sky }
}

// perf: one sky texture upload while the view changes, one aerial-haze update
// and a colour resolve per frame; no render-loop allocations and no extra
// draws. The sky ramp is only recomputed when the colours behind it moved, and
// the shadow frustum is only refitted on the frames the map is rebuilt on.
