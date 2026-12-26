import {
  Color,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import type { IUniform, Texture, WebGLProgramParametersWithUniforms } from 'three'
import { AIR_SHADE_DEFINE } from '../cloud-shadow.ts'
import type { CloudShadow } from '../cloud-shadow.ts'
import type { LiveConfig, ScapeConfig } from '../config.ts'
import { createDaylight, keyShare, sunHeight } from '../daylight.ts'
import type { AtmosphereQuality } from '../quality.ts'
import type { SeasonState } from '../season.ts'
import type { TextureCatalogue } from '../textures/catalogue.ts'
import { seaChopGlsl, setSlick } from './water-slick.ts'
import type { WeatherState } from '../weather.ts'
import type { TideState } from '../tide.ts'
import type { WindState } from '../wind.ts'
import type { BoatWakeEmitter } from './boats.ts'
import type { HeightField } from './height.ts'
import { LAYER } from '../layers.ts'
import { roostAmount } from './roost.ts'
import { MAX_DEPTH, bakeShoreMask } from './shore-mask.ts'
import { coastUniforms } from './coastline.ts'
import type { FarShore } from './farshore.ts'
import { setCaps } from './water-caps.ts'
import { bakeShelterMask } from './shelter.ts'
import { setSwell, swellRate, swellWavenumber } from './swell.ts'
import {
  WATER_NORMAL_FRAGMENT,
  WATER_NORMAL_FRAGMENT_LITE,
  WATER_ONE_SUN_FRAGMENT,
  WATER_PARS_FRAGMENT,
  WATER_PARS_VERTEX,
  WATER_SWELL_VERTEX,
  WATER_WORLD_VERTEX,
  waterColorFragment,
} from './water-shader.ts'
import { SURGE_RATE, surfReach } from './water-surf.ts'
import { CAUSTIC_RATE, causticStrength } from './water-floor.ts'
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
 * See `shore-mask.ts` and `water-surf.ts`.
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
 * Ripple-map UV travelled per unit of wind travel.
 *
 * Measured, not chosen. The offset used to advance at `elapsed * 0.014` and the
 * default wind travels at `speed * strength` = 1.215 per second, so 0.0115
 * leaves the sea's texture moving at the rate it always did.
 */
const RIPPLE_DRIFT = 0.0115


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
    uFloeSnow:         { value: new Color(config().palette.snow) },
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

    // The net's strength and phase; its reach and cell are the water's own
    // (water-floor.ts), compiled in.
    uCaustics:     { value: 0 },
    uCausticPhase: { value: 0 },
    ...shadow.uniforms,
  }

  // Opaque at the material level, and let the shader's alpha ramp do the
  // fading. At 0.92 the deep water leaks 8% of whatever is behind it, which
  // over open sea means the terrain plane's own square edge shows through as a
  // faint rectangle around the island.
  const material = new MeshStandardMaterial({
    name:        'water-surface',
    color:       0xffffff,
    transparent: true,
    opacity:     1,
    roughness:   1,
    depthWrite:  false,
  })

  material.onBeforeCompile = (program: WebGLProgramParametersWithUniforms) => {
    Object.assign(program.uniforms, uniforms)

    program.vertexShader = program.vertexShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS_VERTEX}`)
      .replace('#include <begin_vertex>', WATER_SWELL_VERTEX)
      .replace('#include <project_vertex>', WATER_WORLD_VERTEX)

    program.fragmentShader = program.fragmentShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS_FRAGMENT}\n${AIR_SHADE_DEFINE}\n${seaChopGlsl(!lite)}`)
      .replace('#include <map_fragment>', waterColorFragment(!lite))
      .replace('#include <normal_fragment_begin>', lite ? WATER_NORMAL_FRAGMENT_LITE : WATER_NORMAL_FRAGMENT)
      .replace('#include <aomap_fragment>', WATER_ONE_SUN_FRAGMENT)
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
