import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import type { IUniform, OrthographicCamera } from 'three'
import { defineModule, smoothstep } from 'threejs-scene'
import { DEVELOP_FRAGMENT } from './film.ts'
import { henyeyGreenstein } from './phase.ts'
import { CLOUD_CUT, CLOUD_SHADOW_GLSL, DECK_SOLID, cloudHeap, drawnDeck, skyCover } from './cloud-shadow.ts'
import type { CloudShadow } from './cloud-shadow.ts'
import type { LiveConfig, ScapeConfig, ScapeModule } from './config.ts'
import type { DaylightState } from './daylight.ts'
import { SKY_FILL } from './sky-light.ts'
import { CLOUD_TALL, CLOUD_VOLUME_GLSL, EDGE_DEPTH, EYE_STEPS, cloudOpacity, cloudTall } from './cloud-volume.ts'
import { deckReveal, deckViewSize } from './sky-deck.ts'
import { LAYER } from './layers.ts'


export interface CloudOptions {
  camera: OrthographicCamera
  config: LiveConfig

  /** Live sky state, so the deck is lit by the same clock as everything else. */
  daylight: DaylightState

  /**
   * The placed cloud field: the map, drift, bank and downsun throw every shadow
   * on the ground and on the water is read through. The deck draws the same
   * field at the cloud's own place, so there is one cloud and not two.
   */
  shadow: CloudShadow

}

/** The most of the frame a cloud's core hides, at full cover. Its thin edge lets the sea through. */
export const DECK_ALPHA = 0.9

/**
 * The deck's light, as a surface in the scene rather than a tint of the sky.
 *
 * It was the horizon colour times 1.22 on a lit facet and 0.52 in the lee.
 * Under a front the horizon is the overcast's grey, so a rain front seen from
 * above printed as dirty cotton — but the tops of a front stand in the sun:
 * the veil is what the cloud does to the ground under it, not to itself. So a
 * top is lambertian at a thick cumulus' albedo under the *unveiled* key and the
 * clear dome above it, in the same linear units every lit material in the
 * frame is shaded in (three's `BRDF_Lambert`: albedo over π times irradiance),
 * and goes through the same exposure and film — a sunlit top is several times
 * the turf under it, and the shoulder of the film is what keeps it from paper.
 */
export const CLOUD_ALBEDO = 0.85

/**
 * The lee's light, as shares of the dome and the key: a side turned from the
 * sun sees part of the sky, and the light that went in the sunlit side comes
 * out of it diffused — a lee is grey, never black.
 */
export const LEE_SKY = 0.6
export const LEE_KEY = 0.14

/**
 * The hue of the sky a lee is lit by, against the dome's mean. The dome every
 * lit surface shares is averaged down to its hazy rim; a crown stands above the
 * haze and its lee faces the clear blue overhead. Luminance (rec. 709) of one,
 * so it moves the hue of a cloud's shade and not the depth of it.
 */
export const LEE_HUE = [ 0.89, 1.01, 1.22 ] as const

/**
 * The silver lining: light scattered forward through a cloud's thin fringe
 * toward an eye looking into the sun (Henyey–Greenstein, `LINING_G` the
 * asymmetry of cloud droplets' scattering, as a share of the key).
 */
export const LINING_G    = 0.75
export const LINING_GAIN = 0.12

export interface DeckLight {
  lit:    [number, number, number]
  lee:    [number, number, number]
  lining: [number, number, number]
}

/**
 * The deck's three colours in linear radiance, for the key (colour × strength,
 * unveiled), the dome (colour × strength) and the cosine between the eye's ray
 * and the key: `lit` on a facet square to the sun, `lee` turned from it, and
 * `lining` on a fringe with the sun behind it. The glsl mixes them.
 */
export function deckLight (key: readonly number[], dome: readonly number[], toward: number): DeckLight {
  const k       = CLOUD_ALBEDO / Math.PI
  const forward = Math.max(0, henyeyGreenstein(toward, LINING_G) - 1) * LINING_GAIN
  const each    = (f: (key: number, dome: number, hue: number) => number): [number, number, number] =>
    [ 0, 1, 2 ].map(i => f(key[i], dome[i], LEE_HUE[i])) as [number, number, number]

  return {
    lit:    each((s, d) => k * (s + d)),
    lee:    each((s, d, hue) => k * (LEE_SKY * d * hue + LEE_KEY * s)),
    lining: each(s => k * s * forward),
  }
}

/**
 * The light at a cloud's base, of a crown's: the sky a point on a flank sees
 * narrows as it goes down, to the neighbour's flank and the sea.
 */
export const BASE_LIGHT = 0.42

/**
 * The step toward the sun a heap's broad slope is read over, in metres, and the
 * metres of crown a unit of the field is worth to it. A cloud is a hill before
 * it is a heap of turrets: over 40 m, across the eye and not the sun, the slope
 * was lost in the billows' own, and a big cloud printed one white from end to end.
 * The slope saturates at {@link FLANK_STEEP}, so a steep flank keeps its turrets.
 */
export const FLANK_STEP = 110
export const FLANK_RISE = 1500
export const FLANK_STEEP = 1.1

/** The slope of a flank toward the sun, for the field's rise over {@link FLANK_STEP}: the glsl's twin. */
export function flankSlope (rise: number): number {
  const slope = rise * FLANK_RISE / FLANK_STEP

  return slope / Math.sqrt(1 + (slope / FLANK_STEEP) ** 2)
}

/** The most a billow stands over its own mean: past it a ray through clear sky has nothing to ask. */
const BILLOW_REACH = 0.7

/** The footprint the eye's march filters the billows over, in strides between two slices. */
const SLICE_BLUR = 0.8

/** Under this much cover there is nothing to draw. */
const CLEAR = 0.01

/** How far past the world the deck runs, as a multiple of the world's width. */
const DECK_REACH = 4.4

// The cover past which a core is as dense as it gets is the shadow's and the
// mirror's too (`DECK_SOLID` in cloud-shadow.ts): how much sky is clouded is
// the field's cut (`coverLift`), so cover and the camera's climb only fade the
// deck in over the first stretch, and then the core hides what is under it.
export { DECK_SOLID }

/**
 * The deck's alpha for a raw field, the heap of billows on it (`billow`,
 * centred on zero), how much of the cloud map the frame resolves (`keep`), the
 * sky's cover and how far back the camera stands: the glsl's twin. How much is
 * hidden is the optical depth of the column ({@link cloudOpacity}), so an edge
 * thins to nothing and has no outline of its own; cover and the climb only fade
 * the deck in.
 */
export function deckAlpha (raw: number, billow: number, keep: number, cover: number, reveal: number): number {
  return cloudOpacity(cloudTall(cloudHeap(raw, billow, keep) - CLOUD_CUT)) * deckFade(cover, reveal)
}

/** The alpha of a cloud no eye sees through. */
export function deckFade (cover: number, reveal: number): number {
  return smoothstep(0, DECK_SOLID, cover * reveal) * DECK_ALPHA
}

/**
 * The share of the key a top's facet catches, 0..1: a wrapped lambert,
 * because a cloud scatters light round its own curve and a lee is never black.
 */
export const TOP_WRAP = 0.2

/**
 * The light a hollow between two turrets keeps, of a crown's: its sky is mostly
 * cloud. It is a share of all of it, dome and lee included, because a sunlit
 * deck stands three stops over the land the iris is set for: taken off the key
 * alone, both sides of every turret printed the same paper white.
 */
export const HOLLOW_LIGHT = 0.4

export function topLight (facing: number): number {
  return Math.min(1, Math.max(0, (facing + TOP_WRAP) / (1 + TOP_WRAP)))
}

/**
 * How far the deck's *depth* stands above its height, in metres: enough that
 * no hill reaches it. The deck sat at its drawn height (`DRAWN_DECK`, 34 m, the
 * height its shadow is thrown from) and the far shore's hinterland climbs past
 * twice that, so the land cut the sheet along its own 34 m contour — a white
 * rim traced round every far coast in the archipelago frames, the cloud gone
 * over every hill behind it. An orthographic frame cannot see how far along
 * its axis a sheet lies, so the deck slides toward the camera by the lift over
 * the axis' sine: every pixel stays where it was and nothing stands in front
 * of it. A perspective camera would see the slide, and keeps the sheet where
 * it is.
 */
export function deckLift (cloudHeight: number, hills: number): number {
  return Math.max(0, hills - cloudHeight) + DECK_CLEARANCE
}

/** Metres the lifted deck stands clear of the highest hill. */
const DECK_CLEARANCE = 8

const DECK_VERTEX = /* glsl */`
  uniform float uDeckLift;
  varying vec3 vDeckWorld;
  void main () {
    vec4 world  = modelMatrix * vec4(position, 1.0);
    vDeckWorld  = world.xyz;
    if (projectionMatrix[2][3] == 0.0) {
      vec3 forward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      world.xyz   -= forward * (uDeckLift / max(-forward.y, 0.05));
    }
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const DECK_FRAGMENT = /* glsl */`
${CLOUD_SHADOW_GLSL}
  uniform vec3 uLit;
  uniform vec3 uShade;
  uniform vec3 uLining;
  uniform vec3 uSunDir;
  uniform float uDeckAlpha;
  varying vec3 vDeckWorld;
${CLOUD_VOLUME_GLSL}

  void main () {
    // The cloud at its own place: the shadow's lookup is the cloud upsun of the
    // ground, so the throw is added back to find the cloud over this point.
    vec2 base   = vDeckWorld.xz + uCloudThrow;
    vec2 across = dFdx(base);
    vec2 down   = dFdy(base);

    // The eye's ray, from the crowns' height down to the base: metres along the
    // level for each metre up. A steep floor keeps a low camera's ray in reach.
    vec3 toEye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec2 lean  = toEye.xz / max(toEye.y, 0.4);

    // The field under the billows is wide and smooth, so along so short a ray it
    // is a line: read at the ends. Clear sky leaves here.
    float low   = scapeCloudOver(base);
    float high  = scapeCloudOver(base + lean * ${CLOUD_TALL.toFixed(1)});
    float swing = scapeBillowLean();
    if (max(low, high) + swing * ${BILLOW_REACH.toFixed(2)} < 0.0) discard;

    // eyeHit (cloud-volume.ts): the first top the ray gets under, and how far
    // under it gets. A turret is narrower than a slice, and a march that saw it
    // drew every slice as a terrace, so the ray is asked of the cells alone,
    // filtered to the slice's own stride.
    vec2 stride  = lean * ${(CLOUD_TALL / EYE_STEPS * SLICE_BLUR).toFixed(2)};
    vec2 wide    = length(stride) > length(across) ? stride : across;
    float last   = scapeBillowCell(base + lean * ${CLOUD_TALL.toFixed(1)}, wide, down);
    float before = scapeCloudTall(high + swing * last) - ${CLOUD_TALL.toFixed(1)};
    float height = 0.0;
    float deep   = 0.0;
    float soft   = 0.0;
    for (int i = 1; i <= ${EYE_STEPS}; i++) {
      float share = 1.0 - float(i) * ${(1 / EYE_STEPS).toFixed(6)};
      float at    = ${CLOUD_TALL.toFixed(1)} * share;
      float here  = scapeBillowCell(base + lean * at, wide, down);
      float under = scapeCloudTall(mix(low, high, share) + swing * here) - at;
      if (under > 0.0 && deep <= 0.0) {
        float back = under / max(under - before, 1e-3);
        height     = at + ${(CLOUD_TALL / EYE_STEPS).toFixed(4)} * back;
        soft       = mix(here, last, back);
      }
      deep   = max(deep, under);
      before = under;
      last   = here;
    }
    if (deep <= 0.0) discard;

    // And there the turrets themselves: what they add to the top, and to its
    // light. They face the eye, at the height of a middling flank.
    vec3 billow = scapeBillow(base + lean * height, base + lean * ${(CLOUD_TALL / 2).toFixed(1)}, across, down);
    float over  = mix(low, high, height * ${(1 / CLOUD_TALL).toFixed(6)});
    float lift  = scapeCloudTall(over + swing * billow.x) - scapeCloudTall(over + swing * soft);
    deep        = deep + lift;
    height      = clamp(height + lift, 0.0, ${CLOUD_TALL.toFixed(1)});
    float body  = scapeCloudOpacity(deep);
    if (body < ${CLEAR.toFixed(2)}) discard;

    // The facet the eye landed on: the cloud's own flank, off the ray's middle
    // and one read toward the sun (the light asks for no other bearing), and the
    // billows', which the map carries in green and blue. Neither jumps between
    // neighbouring pixels.
    vec3 sun     = normalize(uSunDir);
    vec2 bearing = sun.xz / max(length(sun.xz), 1e-4);
    float sunny  = scapeCloudOver(base + lean * ${(CLOUD_TALL / 2).toFixed(1)} + bearing * ${FLANK_STEP.toFixed(1)});
    float flank  = (sunny - (low + high) * 0.5) * ${(FLANK_RISE / FLANK_STEP).toFixed(3)};
    flank       /= sqrt(1.0 + flank * flank * ${(1 / FLANK_STEEP ** 2).toFixed(4)});
    vec2 slope   = bearing * flank + billow.yz;
    vec3 n       = normalize(vec3(-slope.x, 1.0, -slope.y));

    // Lit where it faces the sun, wrapped round the curve because a cloud
    // scatters light round itself, by what the volume lets through: at a low sun
    // a turret shades the one behind it.
    float facing = dot(n, sun);
    float wrap   = clamp((facing + ${TOP_WRAP.toFixed(2)}) / ${(1 + TOP_WRAP).toFixed(2)}, 0.0, 1.0);
    wrap        *= scapeCloudSunward(base + lean * height, height, sun, bearing);

    // The crown is bright and the base grey, and the hollows between turrets
    // hold shade, from the sky as much as from the sun.
    float up     = height * ${(1 / CLOUD_TALL).toFixed(6)};
    float depth  = smoothstep(0.0, ${(EDGE_DEPTH * 2).toFixed(1)}, deep);
    float hollow = smoothstep(-0.55, 0.3, billow.x);
    vec3 colour  = mix(uShade, uLit, wrap) * mix(${HOLLOW_LIGHT.toFixed(2)}, 1.0, hollow) * mix(${BASE_LIGHT.toFixed(2)}, 1.0, smoothstep(0.0, 0.7, up));

    // The fringe is thin enough to see the sun through: an eye looking into
    // it gets the light the droplets scattered forward (uLining, zero with the
    // sun behind the eye).
    colour      += uLining * (1.0 - depth) * smoothstep(0.0, 0.6, wrap);

    gl_FragColor = vec4(colour, body * uDeckAlpha);
${DEVELOP_FRAGMENT}  }
`

/**
 * The deck: the cloud each shadow is cast by, seen from above.
 *
 * It was two or three sheets of a private 128² alpha bake, scrolled on their
 * own drifts, with nothing to do with the shadow on the ground or the sky in
 * the sea. From the archipelago frame that was white wisps laid over every
 * island and the open water, and no cloud stood over its own shadow. Now it is
 * one sheet reading the shadow's own field (`scapeCloudField`), its downsun
 * throw undone, so a cloud, the shadow it casts and its image in the sea are
 * one field in three places. And the sheet is a window, not a drawing: the eye's
 * ray goes on through it to the top it meets (`cloud-volume.ts`), so a cumulus
 * has a crown that leans up the frame and hides what is behind it, a flank and a
 * grey base. Only its outline is thin, and the sky between clouds is clear.
 *
 * It fades in as the camera climbs past it (`deckReveal`), as before: zoomed
 * in, the camera stands under it and an overhead sheet could only cover the
 * picture.
 */
export function createCloudLayer ({ camera, config, daylight, shadow }: CloudOptions): ScapeModule {
  const size                      = config().archipelago.worldSize * DECK_REACH
  const geometry                  = new PlaneGeometry(size, size)
  const lit: IUniform<Color>      = { value: new Color() }
  const shade: IUniform<Color>    = { value: new Color() }
  const lining: IUniform<Color>   = { value: new Color() }
  const forward                   = new Vector3()
  const sunDir: IUniform<Vector3> = { value: new Vector3(0, 1, 0) }
  const opacity: IUniform<number> = { value: 0 }
  const lift: IUniform<number>    = { value: deckLift(drawnDeck(config().atmosphere.cloudHeight), config().farShore.rise) }

  const material = new ShaderMaterial({
    name:           'cloud-deck',
    vertexShader:   DECK_VERTEX,
    fragmentShader: DECK_FRAGMENT,
    uniforms:       { ...shadow.uniforms, uLit: lit, uShade: shade, uLining: lining, uSunDir: sunDir, uDeckAlpha: opacity, uDeckLift: lift },
    transparent:    true,
    depthWrite:     false,
    side:           DoubleSide,

    // Unfogged on purpose: the deck is the furthest thing in the frame by the
    // camera's distance, and fog would dissolve every cloud as it came in view.
    fog: false,
  })

  const mesh         = new Mesh(geometry, material)
  mesh.name          = 'cloud-deck'
  mesh.rotation.x    = -Math.PI / 2
  mesh.position.y    = config().terrain.waterLevel + drawnDeck(config().atmosphere.cloudHeight)
  mesh.renderOrder   = LAYER.clouds
  mesh.frustumCulled = false
  mesh.visible       = false

  return defineModule<ScapeConfig>({
    name: 'sky-clouds',

    build (ctx) {
      ctx.scene.add(mesh)
    },

    update (_state) {
      const reveal = deckReveal(deckViewSize(camera, config), config().camera)
      const cover  = skyCover(config().atmosphere.cloudCover, config().weather.rain)
      const alpha  = deckFade(cover, reveal)

      mesh.visible = alpha > 0.01
      if (!mesh.visible)
        return

      // Lit by the same key and dome as every surface, before the front's
      // veil — the tops are above it (\`deckLight\`). The night needs no case:
      // the key is the moon's then, and the film's eye takes the rest.
      const { sun, sunStrength, hemiSky, hemiStrength } = daylight
      const fill                                        = hemiStrength * SKY_FILL
      forward.setFromMatrixColumn(camera.matrixWorld, 2).negate()

      const light = deckLight(
        [ sun.r * sunStrength, sun.g * sunStrength, sun.b * sunStrength ],
        [ hemiSky.r * fill, hemiSky.g * fill, hemiSky.b * fill ],
        forward.dot(daylight.direction),
      )
      lit.value.setRGB(...light.lit)
      shade.value.setRGB(...light.lee)
      lining.value.setRGB(...light.lining)

      sunDir.value.copy(daylight.direction)
      opacity.value = alpha
    },

    dispose () {
      mesh.removeFromParent()
      material.dispose()
      geometry.dispose()
    },
  })
}

// perf: one unlit transparent quad, drawn only once the camera has climbed past
// it, with no bake and no texture of its own. In texture reads (a raw field is
// three: the untiled lookup and the bank; a heap is five): clear sky is two raw
// fields, 6; a gap beside a cloud adds the seven cells of the march, 13; a cloud
// adds the turrets where the eye landed, one raw field and two heaps, all three
// toward the sun, 28, where the flat deck took 26. Per frame two colours, a
// direction and an alpha.
