import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three'
import { createSeededRng, defineModule } from 'threejs-scene'
import { FRONT_SCATTER, frontVeil } from './exposure.ts'
import { MATTER_FRAGMENT } from './film.ts'
import { iceblink } from './ground-bounce.ts'
import type { LiveConfig, ScapeConfig, ScapeModule } from './config.ts'
import type { DaylightState } from './daylight.ts'
import type { AtmosphereQuality } from './quality.ts'
import type { SeasonState } from './season.ts'
import type { WeatherState } from './weather.ts'
import type { WindState } from './wind.ts'
import { kilnBurn } from './landscape/kiln.ts'
import { LAYER } from './layers.ts'
import { SKY_FILL } from './sky-light.ts'


/**
 * One flue, at its mouth, in world metres.
 *
 * Published by the landscape rather than found here, the way the lantern hubs
 * are: where a chimney *is* is a fact about the survey and the prop's own frame
 * — see `FARMHOUSE_CHIMNEY` in `props/buildings.ts` — and what comes out of it
 * is this module's business.
 */
export interface HearthStack {
  x: number
  y: number
  z: number

  /**
   * True for a flue that only draws while the lime kiln is being fired.
   *
   * The one thing this module needs to know about a stack beyond where it is,
   * and it is a *lane* rather than a strength: every hearth in the archipelago
   * shares one density and every kiln shares another, so the whole archipelago
   * is still one draw call off one static buffer. A per-stack number would have
   * meant a uniform per plume or a re-upload per frame, and the difference it
   * would buy is between two fires neither of which is ever seen beside the
   * other.
   *
   * Absent is a house fire, which is what all but one flue on an island is.
   */
  kiln?: boolean
}

export interface HearthOptions {
  config:  LiveConfig
  quality: AtmosphereQuality

  /** Every stack in the archipelago. Empty is a scape with nothing to smoke. */
  stacks: readonly HearthStack[]

  /** The front, whose veil takes the key off a plume as it does off the yard. */
  weather: WeatherState

  /** Live sky. Unlit geometry, so the light has to be handed to it. */
  daylight: DaylightState

  /**
   * Live year. What decides how hard the fires are banked — see
   * {@link hearthDensity}. One year in the scape, so this is the same instant
   * the grass is withered by rather than a second sample of it.
   */
  season: SeasonState

  /**
   * The scape's one wind. The column is laid over by it and wanders on it, and
   * both stop when it does.
   */
  wind: WindState
}

const TAU = Math.PI * 2

/**
 * Radius of a puff where it leaves the flue, in metres: the bore of the stack,
 * with the first air already in it. World metres at every zoom.
 */
const MOUTH_RADIUS = 0.6

/** How much wider a puff is at the top of its climb than at the mouth. */
const SPREAD = 6

/**
 * How much deeper a puff is at its middle, at the flue, than `puffDepth`'s: the
 * column thins as it opens and tears, and is as dense as it was a third of the way up.
 */
const PUFF_CORE = 3

/** Metres a plume wanders either side of the wind, at the top of its climb. */
const WANDER = 1.6

/**
 * Metres a puff stands off the axis of its own column, at the top of the climb.
 *
 * Shape rather than motion, and that distinction is the reason it is a separate
 * constant from {@link WANDER}: this is fixed per puff and carried by nothing,
 * so it survives a capture with every speed in the scape at zero. Without it a
 * windless still is a perfect cone of evenly growing discs — which is what a
 * plume looks like only in a diagram.
 */
const RAGGED = 0.6

/** How far a puff's own size may fall either side of the nominal one. */
const SIZE_SPREAD = 0.4

/**
 * How dense the smoke stands, 0..1.
 *
 * Pure, and exported because it is the claim the module makes: a hearth is lit
 * all year — there is a sauna to heat and a meal to cook in July — and banked
 * harder as the year closes down. `season.growth` is the year's own measure of
 * how much of the growing season is up, so the cold is what is left of it, and
 * there is no second winter curve to keep in step with the first.
 *
 * Clamped at 1 rather than left to run over: `hearth.smoke` is what a plume's
 * opacity is scaled by, and an opacity past 1 is a plume that stops answering
 * its own knob.
 */
/**
 * How dense the kiln smoke stands, 0..1.
 *
 * Pure, and the second claim this module makes: a kiln is not a hearth. The
 * house fires above never reach zero — there is a meal to cook in July — and
 * this one is zero for most of the year and full for a fortnight of it.
 *
 * Clamped at 1 for the reason {@link hearthDensity} is, which makes `kiln.draw`
 * headroom rather than brightness: a draw over one does not make the plume
 * denser than an opacity of one, it makes the burn come up faster and hold at
 * full across the whole window instead of peaking for a single week. That is
 * what a kiln actually does — it is lit once, it runs, and it is let out.
 */
export function kilnDensity (config: ScapeConfig, phase: number): number {
  const draw = Math.max(0, config.kiln.draw)

  return Math.min(1, draw * kilnBurn(phase, config.kiln.burn, config.kiln.peak))
}

export function hearthDensity (config: ScapeConfig, growth: number): number {
  const smoke = Math.max(0, config.hearth.smoke * config.windows.glow)
  const cold  = Math.min(1, Math.max(0, 1 - growth))

  return Math.min(1, smoke * (1 + Math.max(0, config.hearth.winter) * cold))
}

/** Puffs in the plume `hearth.smoke` is an opacity for: the phone's. */
export const PLUME_PUFFS = 8

/**
 * One puff's optical depth through its middle, at the flue, in a plume of
 * `puffs`: `density` is what eight of them hide each, and depths add, so the
 * column is as thick on every tier. What it hides is `opticalCover`'s law, the
 * clouds' own.
 */
export function puffDepth (density: number, puffs: number): number {
  return -Math.log(1 - Math.min(0.98, Math.max(0, density))) * PLUME_PUFFS / Math.max(1, puffs)
}

/**
 * How far downwind the top of a plume has been laid over, in metres.
 *
 * Pure, and the whole of the wind coupling. The response is dimensionless and
 * the rise is metres, so the answer is metres — which is what keeps a plume the
 * same shape on a wider world. It reaches zero on a still day without
 * `hearth.drag` being touched, because the strength it multiplies is the scape's
 * one wind rather than a breeze of this module's own.
 */
export function plumeLean (config: ScapeConfig, strength: number): number {
  return config.hearth.rise * Math.max(0, config.hearth.drag) * Math.max(0, strength)
}

/**
 * A column of smoke, as a stack of screen-facing puffs.
 *
 * `position` carries the quad's own corner rather than a place: every part of
 * where a puff actually is — how far it has climbed, how far the wind has taken
 * it, how wide it has opened out — happens in the vertex stage, because every
 * part of it moves.
 *
 * The billboard is built in *view* space rather than around the vertical axis,
 * and that is deliberate. The camera's yaw is a live control, and a plume
 * billboarded about `y` shears visibly as the scape is turned; offsetting the
 * quad in view space faces it squarely at any heading and at any tilt, which is
 * the one thing a puff of smoke has to do to read as round.
 */
const HEARTH_VERTEX = /* glsl */`
  attribute vec3  aStack;
  attribute vec4  aPuff;
  attribute float aKiln;

  uniform float uCycle;
  uniform float uRise;
  uniform float uLean;
  uniform vec2  uHeading;
  uniform float uSway;

  varying vec2  vOffset;
  varying float vAge;
  varying float vKiln;
  varying float vSeed;

  void main () {
    // Evenly spaced along one shared climb, so a count is continuity rather
    // than reach: the puffs are a queue up the column, not a crowd around it.
    float age  = fract(aPuff.x + uCycle);
    float lift = age * uRise;

    // Quadratic in the age, because a puff keeps whatever the wind has already
    // given it and is given more every second it stays up. Linear drift reads
    // as a rigid tilted stick.
    vec2 blown = uHeading * uLean * age * age;

    // Its own wander across the wind, so ten stacks in one breeze are not ten
    // copies of one plume. Carried by the wind's own travel, which means it
    // stops dead when the wind does.
    vec2 across  = vec2(-uHeading.y, uHeading.x);
    float wander = sin(uSway * 0.4 + aPuff.y + age * 2.7) * aPuff.z *
      ${WANDER.toFixed(3)} * age;

    // Fixed per puff and carried by nothing, so a still with every speed at zero
    // is a plume rather than a cone.
    vec2 ragged = vec2(cos(aPuff.y), sin(aPuff.y)) * aPuff.z * ${RAGGED.toFixed(3)} * age;

    vec3 centre = aStack + vec3(
      blown.x + across.x * wander + ragged.x,
      lift,
      blown.y + across.y * wander + ragged.y
    );

    // Opens out as it rises. The mouth radius is the bore of the flue and the
    // spread is what the air does to it on the way up.
    float radius = ${MOUTH_RADIUS.toFixed(3)} * aPuff.w * (1.0 + ${SPREAD.toFixed(3)} * age);

    vec4 view = modelViewMatrix * vec4(centre, 1.0);
    view.xy  += position.xy * radius;

    vOffset = position.xy;
    vAge    = age;
    vKiln   = aKiln;
    vSeed   = aPuff.y;

    gl_Position = projectionMatrix * view;
  }
`

/**
 * Smoke as a body: how much of it the eye looks through, and which side the sun is on.
 *
 * Each puff is a ball. Its optical depth is the ball's chord, thinner as the
 * puff opens (the same smoke spread over a wider column, so depth goes as one
 * over the radius) and torn by two octaves of noise that bite deeper with age:
 * a column at the flue, rags at the top. It was a round falloff at one opacity
 * all the way up, which printed as a white jet with a rounded foot.
 */
const HEARTH_FRAGMENT = /* glsl */`
  uniform vec3  uLit;
  uniform vec3  uShade;
  uniform vec3  uSunView;
  uniform float uDepth;
  uniform float uBurn;

  varying vec2  vOffset;
  varying float vAge;
  varying float vKiln;
  varying float vSeed;

  float smokeHash (vec2 p) {
    p = fract(p * vec2(0.1031, 0.1137));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x * 7.13);
  }

  float smokeNoise (vec2 p) {
    vec2 cell = floor(p);
    vec2 f    = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(smokeHash(cell), smokeHash(cell + vec2(1.0, 0.0)), f.x),
      mix(smokeHash(cell + vec2(0.0, 1.0)), smokeHash(cell + vec2(1.0, 1.0)), f.x),
      f.y);
  }

  void main () {
    float r2 = dot(vOffset, vOffset);
    if (r2 >= 1.0)
      discard;

    // The puff turns over as it climbs, and its rags are the puff's own.
    vec2 at    = vOffset * 1.7 + vec2(vSeed * 7.0 + 40.0, vSeed * 3.0 + 40.0 - vAge * 2.0);
    float torn = smokeNoise(at) * 0.65 + smokeNoise(at * 2.3 + 11.0) * 0.35;
    float bite = mix(0.15, 0.62, vAge);
    float body = smoothstep(bite - 0.22, bite + 0.3, torn);

    // The chord of a soft ball: squared, so its rim has no outline.
    float chord = 1.0 - r2;
    float tau   = mix(uDepth, uBurn, vKiln) * ${PUFF_CORE.toFixed(2)} * chord * chord * body
                / (1.0 + ${SPREAD.toFixed(3)} * vAge)
                * smoothstep(0.0, 0.04, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
    float alpha = 1.0 - exp(-tau);

    if (alpha < 0.004)
      discard;

    // Lit on the sun's side and through the thin of it; the lee keeps the sky.
    vec3 n     = vec3(vOffset, sqrt(chord));
    float lit  = clamp((dot(n, uSunView) + 0.5) / 1.5, 0.0, 1.0) * mix(0.55, 1.0, torn);

    gl_FragColor = vec4(mix(uShade, uLit, lit), alpha);
${MATTER_FRAGMENT}  }
`

/**
 * Every plume in the archipelago, as one static buffer.
 *
 * Four vertices and two triangles a puff, and nothing is instanced — for the
 * reason the gulls are not: an `InstancedMesh` of a two-triangle geometry spends
 * a 4×4 matrix per puff to say what seven floats already say, and the vertex
 * stage has to place the corner from the age regardless.
 *
 * Deterministic: every draw comes from one forked rng, so adding a stack changes
 * that stack's plume and no other.
 */
export function hearthGeometry (
  stacks: readonly HearthStack[],
  puffs:  number,
  seed:   number,
): BufferGeometry {
  const rng      = createSeededRng(seed)
  const geometry = new BufferGeometry()
  const count    = Math.max(0, Math.floor(puffs))
  const total    = stacks.length * count
  const position = new Float32Array(total * 4 * 3)
  const stack    = new Float32Array(total * 4 * 3)
  const puff     = new Float32Array(total * 4 * 4)
  const lane     = new Float32Array(total * 4)
  const index    = new Uint32Array(total * 6)
  const corners  = [ -1, -1, 1, -1, 1, 1, -1, 1 ]

  let slot = 0

  for (const mouth of stacks)
    for (let which = 0; which < count; which += 1) {
      // The slot along the climb is the index and not a draw, so the queue is
      // evenly spaced however many puffs the tier affords. Only the character of
      // a puff — when it wanders, which way, how big — is random.
      const habits = [ which / count, rng.next() * TAU, rng.range(-1, 1), 1 - SIZE_SPREAD * 0.5 + SIZE_SPREAD * rng.next() ]
      const base   = slot * 4

      for (let corner = 0; corner < 4; corner += 1) {
        const vertex = base + corner

        position[vertex * 3]     = corners[corner * 2]
        position[vertex * 3 + 1] = corners[corner * 2 + 1]
        position[vertex * 3 + 2] = 0

        stack[vertex * 3]     = mouth.x
        stack[vertex * 3 + 1] = mouth.y
        stack[vertex * 3 + 2] = mouth.z

        for (let part = 0; part < 4; part += 1)
          puff[vertex * 4 + part] = habits[part]

        lane[vertex] = mouth.kiln ? 1 : 0
      }

      const triangles = [ base, base + 1, base + 2, base, base + 2, base + 3 ]

      for (let corner = 0; corner < 6; corner += 1)
        index[slot * 6 + corner] = triangles[corner]

      slot += 1
    }

  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('aStack', new BufferAttribute(stack, 3))
  geometry.setAttribute('aPuff', new BufferAttribute(puff, 4))
  geometry.setAttribute('aKiln', new BufferAttribute(lane, 1))
  geometry.setIndex(new BufferAttribute(index, 1))

  return geometry
}

/**
 * The smoke over the farmsteads.
 *
 * One draw call for every chimney and flue in the archipelago, from one static
 * buffer with two scalars advancing it: how far round its climb the column has
 * come, and how far the wind has travelled while it did. Nothing is respawned
 * and nothing is uploaded per frame.
 *
 * @returns `null` on a tier with no puffs to give, and on an archipelago with no
 *   hearth in it — a graceful absence rather than a poor version.
 */
export function createHearthSmoke ({
  config,
  quality,
  stacks,
  daylight,
  season,
  weather,
  wind,
}: HearthOptions): ScapeModule | null {
  if (quality.hearthPuffs < 1 || stacks.length === 0)
    return null

  const geometry = hearthGeometry(stacks, quality.hearthPuffs, config().seed ^ 0x3f0d)
  const material = new ShaderMaterial({
    name:           'hearth',
    vertexShader:   HEARTH_VERTEX,
    fragmentShader: HEARTH_FRAGMENT,
    transparent:    true,
    depthWrite:     false,
    side:           DoubleSide,

    // One pass rather than the back-then-front pair three splits a transparent
    // double-sided material into. A puff is flat: the two cover the same pixels.
    forceSinglePass: true,

    // Unfogged, the way the gulls are; its light is worked out in `update`.
    fog:      false,
    uniforms: {
      uCycle:   { value: 0 },
      uRise:    { value: config().hearth.rise },
      uLean:    { value: 0 },
      uHeading: { value: new Vector2(1, 0) },
      uSway:    { value: 0 },
      uLit:     { value: new Color() },
      uShade:   { value: new Color() },
      uSunView: { value: new Vector3() },
      uDepth:   { value: 0 },
      uBurn:    { value: 0 },
    },
  })

  const mesh       = new Mesh(geometry, material)
  mesh.name        = 'hearth-smoke'
  mesh.renderOrder = LAYER.hearth
  mesh.visible     = false

  // Every vertex is placed by the shader from an age that changes, so the
  // bounding volume three would cull against describes a box no puff is in.
  mesh.frustumCulled = false

  const lit     = material.uniforms.uLit.value as Color
  const shade   = material.uniforms.uShade.value as Color
  const sunView = material.uniforms.uSunView.value as Vector3
  const heading = material.uniforms.uHeading.value as Vector2
  const smoke   = new Color()

  // Climbs, not seconds. Keeping the integral is what lets the rate be turned
  // down to zero and back up without the whole column jumping to where it would
  // have been had it never stopped — the same reason the flock keeps radians.
  let climbed = 0

  return defineModule<ScapeConfig>({
    name: 'hearth-smoke',

    build (ctx) {
      ctx.scene.add(mesh)
    },

    update (_state, frame, ctx) {
      const live    = config()
      const density = hearthDensity(live, season.growth)
      const burn    = kilnDensity(live, season.phase)

      material.uniforms.uDepth.value = puffDepth(density, quality.hearthPuffs)
      material.uniforms.uBurn.value  = puffDepth(burn, quality.hearthPuffs)
      mesh.visible                   = Math.max(density, burn) > 0.004

      if (!mesh.visible)
        return

      const rise = Math.max(0.01, live.hearth.rise)

      // In climbs rather than metres, so a plume given a longer rise stretches
      // where it stands instead of jumping a fraction of a column.
      climbed = (climbed + frame.delta * Math.max(0, live.hearth.speed) / rise) % 1

      material.uniforms.uCycle.value = climbed
      material.uniforms.uRise.value  = rise
      material.uniforms.uLean.value  = plumeLean(live, wind.strength)
      material.uniforms.uSway.value  = wind.travel

      heading.set(wind.dirX, wind.dirZ)

      // In the cold it is steam as much as smoke, and steam is white.
      smoke.set(live.palette.smoke).lerp(season.snowColor, season.snow)

      // The key and the dome in the scene's own linear units, on an albedo over
      // pi, the way the deck and every lit material take them.
      const { sun, sunStrength, hemiSky, hemiStrength } = daylight
      const veil                                        = frontVeil(weather.fall)
      const dome                                        = hemiStrength * SKY_FILL * (1 + FRONT_SCATTER * veil) *
        iceblink(season.snow) / Math.PI

      shade.copy(hemiSky).multiplyScalar(dome)
      lit.copy(sun).multiplyScalar(sunStrength * (1 - veil) / Math.PI)
        .add(shade)
        .multiply(smoke)
      shade.multiply(smoke)
      sunView.copy(daylight.direction).transformDirection(ctx.camera.matrixWorldInverse)
    },

    dispose () {
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  })
}

// perf: one draw call for every hearth in the archipelago, one program, one
// static buffer, and no allocation per frame. A puff is four vertices and two
// triangles, so the desktop tier's ten stacks at eleven puffs are 440 vertices —
// less geometry than a single spruce — and the system is absent rather than
// cheap on the tier that cannot afford a transparent pass it does not need.
