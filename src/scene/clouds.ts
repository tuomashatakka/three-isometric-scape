import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import type { IUniform, OrthographicCamera } from 'three'
import { defineModule, smoothstep } from 'threejs-scene'
import { henyeyGreenstein } from './phase.ts'
import { BILLOW_WIDE, BILLOW_NEAR, CLOUD_CUT, CLOUD_SHADOW_GLSL, cloudHeap, drawnDeck, skyCover } from './cloud-shadow.ts'
import type { CloudShadow } from './cloud-shadow.ts'
import type { LiveConfig, ScapeConfig, ScapeModule } from './config.ts'
import type { DaylightState } from './daylight.ts'
import { SKY_FILL } from './sky-light.ts'
import { cloudVolumeGlsl } from './cloud-volume.ts'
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
  const each    = (f: (key: number, dome: number) => number): [number, number, number] =>
    [ 0, 1, 2 ].map(i => f(key[i], dome[i])) as [number, number, number]

  return {
    lit:    each((s, d) => k * (s + d)),
    lee:    each((s, d) => k * (LEE_SKY * d + LEE_KEY * s)),
    lining: each(s => k * s * forward),
  }
}

/**
 * How tall a whole unit of the raw field stands, in metres: the relief the
 * tops are shaded by. A fair-weather cumulus is a few hundred metres deep; the
 * deck is drawn as a sheet, so the height is only ever a slope for the light.
 */
export const TOP_RELIEF = 160

/** The step the top's slope is read over, in metres: a cell of a cumulus field. */
export const TOP_STEP = 40

/** Where a cloud's edge is cut, on the cut field: thinner than this is clear sky. */
const EDGE_CUT = 0.04

/**
 * The field's width over which a cloud's edge goes from clear sky to body: a
 * twelfth of the shadow's own soft edge, so the deck has an edge and its shadow
 * on the ground keeps the penumbra a shadow cast from 34 m has.
 */
export const DECK_EDGE = 0.12

/** The share of the core's opacity a cloud's thin fringe keeps. */
export const DECK_FRINGE = 0.45

/** How far past the world the deck runs, as a multiple of the world's width. */
const DECK_REACH = 4.4

/**
 * The product of cover and reveal past which a core is as dense as it gets.
 *
 * The deck's opacity was cover × reveal: at the archipelago frame (cover 0.5,
 * the camera most of the way out) every core was half transparent, and a
 * cumulus over the far coast printed as a grey-brown smear of land through
 * cloud. A cumulus core is opaque from any distance; how much sky is clouded
 * is the field's cut (`skyCover`), so cover and the camera's climb only fade
 * the deck in over the first stretch, and then the core hides what is under it.
 */
export const DECK_SOLID = 0.25

/**
 * How much of a cloud the eye sees through, given its cut field (0..1), the
 * sky's cover and how far back the camera stands: the deck's alpha, the same
 * arithmetic as the glsl. A cloud is dense: the core is opaque well before
 * the field is, and only the last fringe is thin.
 */
export function deckAlpha (field: number, cover: number, reveal: number): number {
  return smoothstep(EDGE_CUT, 0.6, field) * smoothstep(0, DECK_SOLID, cover * reveal) * DECK_ALPHA
}

/**
 * The deck's body, 0..1, for the raw field, the heap of billows on it
 * (`billow`, centred on zero) and how much of the cloud map the frame resolves
 * (`keep`): the glsl's twin. The heap is the shadow's ({@link cloudHeap}), the
 * edge narrower than the shadow's penumbra.
 */
export function deckBody (raw: number, billow: number, keep: number): number {
  return smoothstep(CLOUD_CUT, CLOUD_CUT + DECK_EDGE, cloudHeap(raw, billow, keep))
}

/**
 * The share of the key a top's facet catches, 0..1: a wrapped lambert,
 * because a cloud scatters light round its own curve and a lee is never black.
 */
export const TOP_WRAP = 0.45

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
${cloudVolumeGlsl(CLOUD_CUT)}

  void main () {
    // The cloud at its own place: the shadow's lookup is the cloud upsun of the
    // ground, so the throw is added back to find the cloud over this point.
    vec2 at   = vDeckWorld.xz + uCloudThrow;
    // The heap — the shadow's own, billows and all (cloud-shadow.ts) — and
    // the raw field under it, which is the top's height.
    vec4 heaped  = scapeCloudHeap(at);
    float heap   = heaped.x;
    float billow = heaped.y;
    float raw    = heap - mix(${BILLOW_WIDE.toFixed(2)}, ${BILLOW_NEAR.toFixed(2)}, scapeCloudKeep()) * billow;
    float body   = smoothstep(${CLOUD_CUT.toFixed(2)}, ${(CLOUD_CUT + DECK_EDGE).toFixed(2)}, heap);
    if (body < ${EDGE_CUT.toFixed(2)}) discard;

    // The top's height is the raw field, which keeps rising inside the cut;
    // its slope, two reads a step apart, is the broad facet the sun lights, and
    // the billows' own slope (the map carries it in green and blue) heaps the
    // turrets on it. No screen derivatives: taken over a pixel quad, on a field
    // this minified they stipple the deck into grit.
    float hx    = scapeCloudRaw(at + vec2(${TOP_STEP.toFixed(1)}, 0.0)) - raw;
    float hz    = scapeCloudRaw(at + vec2(0.0, ${TOP_STEP.toFixed(1)})) - raw;
    vec2 slope  = vec2(hx, hz) * ${(TOP_RELIEF / TOP_STEP).toFixed(2)}
                + heaped.zw;
    vec3 n      = normalize(vec3(-slope.x, 1.0, -slope.y));

    // Lit on the facets turned to the sun, wrapped round the curve because a
    // cloud scatters light round itself and a lee is never black.
    vec3 sun     = normalize(uSunDir);
    float facing = dot(n, sun);
    float wrap   = clamp((facing + ${TOP_WRAP.toFixed(2)}) / ${(1 + TOP_WRAP).toFixed(2)}, 0.0, 1.0);

    // And through the cloud toward the sun: a turret behind a taller one, or
    // a flank under its own crown, is lit by what the volume lets through
    // (cloud-volume.ts) — at a low sun a cloud shades its neighbour.
    wrap        *= scapeCloudSunward(at, heap, sun);

    // A thick core is brighter from above than a thin edge — more of the light
    // that went in comes back out of the top — and the edge shows the grey of
    // the cloud's own underside through it. The hollows between turrets hold
    // shade: light that went into them came out of a neighbour's side.
    float depth  = smoothstep(${CLOUD_CUT.toFixed(2)}, ${(CLOUD_CUT + 0.3).toFixed(2)}, heap);
    float hollow = smoothstep(-0.7, 0.5, billow);
    float lit    = wrap * mix(0.6, 1.0, depth) * mix(0.55, 1.0, hollow);
    vec3 colour  = mix(uShade, uLit, lit);

    // The fringe is thin enough to see the sun through: an eye looking into
    // it gets the light the droplets scattered forward (uLining, zero with the
    // sun behind the eye).
    colour      += uLining * (1.0 - depth) * smoothstep(0.0, 0.6, wrap);

    // Thin at the fringe, opaque in the core: a cumulus a few hundred metres
    // deep hides the sea under it; only its last wisps let it through.
    gl_FragColor = vec4(colour, body * mix(${DECK_FRINGE.toFixed(2)}, 1.0, depth) * uDeckAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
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
 * one field in three places. The raw field under the cut is the height of a
 * top, and its slope — two more reads a step apart — is a facet the sun lights
 * round a wrapped curve, so a cumulus has a bright flank and a grey lee in the
 * relief of its own cells. A core is dense (`DECK_ALPHA`), only the fringe is
 * thin, and the sky between clouds is clear.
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
      const alpha  = deckAlpha(1, cover, reveal)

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
// it, reading the shadow's own map and uniforms (three raw field reads a
// fragment — here and a step east and north — each the shadow's untiled
// lookup and the bank, the first with the shadow's two billow fetches), and
// three more heaped reads marched toward the sun (cloud-volume.ts): in the
// wide frame, where the deck covers most, each is two billow fetches and the
// analytic bank.
// No bake, no texture of its own; per frame two colours, a direction and an alpha.
