import { DataTexture, LinearFilter, Matrix4, RGBAFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three'
import type { Camera, IUniform, Mesh, Object3D } from 'three'
import { createContact } from './contact.ts'
import type { Occluders } from './contact.ts'
import { collectSolids, rasteriseAll, settle, standCrowns } from './height-raster.ts'
import type { SkyGrid, SolidTest } from './height-raster.ts'
import { INTERREFLECTION_GLSL } from './interreflection.ts'
import { PLACE_GLSL, createPlaceLight } from './place-light.ts'
import type { FloorState } from './place-light.ts'
import { isCrown } from './props/casters.ts'
import { bakeSky } from './sky-bake.ts'

/**
 * How much of the sky each point of the scape can see, baked once.
 *
 * The ground was lit as though nothing stood on it. A wall, a tree, a boulder or
 * a byre met the soil with no darkening at all, so every prop looked pasted on —
 * and on the two tiers with no shadow map that was all of them, at every hour.
 * Under the overcast this coast mostly has, the shading a photograph shows *is*
 * sky occlusion: the light that cannot reach a point because something nearby
 * stands taller than it.
 *
 * The answer is static, so it is computed once rather than every frame. After
 * the dressing is placed, every solid is rasterised from above into a grid of
 * *top* heights (the highest surface over each texel) beside a grid of *ground*
 * heights (the terrain alone). How much of the sky a point sees is then a
 * question about its neighbourhood: at each of five reaches, how far the
 * average top height round it stands above it. Five box blurs answer that for
 * every texel at once, whatever the reach — no rays, no per-texel loops over
 * neighbours.
 *
 * One RGBA8 texture carries it to every program:
 *
 * - **r** — visibility at ground level, under whatever stands there
 * - **g** — visibility at the top surface (a roof, a crown, bare ground)
 * - **b** — the ground height, `lo..hi`
 * - **a** — the top height, `lo..hi`, with every tree at its crown's full height
 *
 * A fragment knows its own height, so it blends r to g by where it stands
 * between the two: the soil under a spruce is dark, the spruce's lower boughs
 * less so, its tip not at all. Bare ground has r = g, so the 16 cm the height
 * channels quantise to never shows.
 *
 * It replaced the screen-space GTAO pass the ultra tier ran over every frame —
 * that only ever reached one tier in four, cost a full-resolution pass, and
 * forgot every occluder off the edge of the screen.
 */
export interface SkyOcclusion {

  /** The uniforms every program that reads the occlusion declares. */
  uniforms: Record<string, IUniform>

  /** Their declarations and the two reads, for this tier's march. */
  glsl: string

  /** Taps the sun's shadow walks; part of the program's identity. */
  march: number

  /** Take the key light's world position and the ground the rig is lit with from here, every frame (`Atmosphere`). */
  follow(sun: Vector3, floor: FloorState): void

  /** Bake from the terrain and from everything standing on it. Replaces any earlier bake; returns what stands, as casters. */
  bake(ground: readonly Object3D[], standing: readonly Object3D[]): Occluders

  /**
   * The strength, `look.ao`: 0 turns the shade, the contact and the march's
   * shadow off. With a camera, the contact slots follow its focus and frame.
   */
  update(strength: number, camera?: Camera): void
  dispose(): void
}

/**
 * The seat, on the solid's side: a face that is not turned to the sky loses up
 * to {@link SEAT_DEPTH} of it within {@link SEAT_HEIGHT} m of the ground — the
 * crease a stone or a post makes going into the turf, which a 1.5 m texel can
 * never resolve. The terrain's own variant does not take it.
 */
export const SEAT_HEIGHT = 0.45
export const SEAT_DEPTH  = 0.55

/** What the seat leaves of the sky on a face with up component `up`, `rise` metres over the ground. */
export function seatShade (rise: number, up: number): number {
  const t = Math.min(1, Math.max(0, rise / SEAT_HEIGHT))

  return 1 - SEAT_DEPTH * (1 - t * t * (3 - 2 * t)) * (1 - Math.max(0, up))
}

/**
 * The read, for any program that has the world position and normal.
 *
 * `scapeSky` is the visibility, 0..1, already raised to the strength. Linear
 * filtering on all four channels is what makes the shade soft: the occlusion
 * is smooth by construction, and the two heights interpolate to the slope a
 * canopy edge would have anyway.
 *
 * `scapeSunLit` is the same map asked a second question: is anything standing
 * between this point and the sun? It walks the top heights toward the light,
 * `march` taps on spacing that widens with distance, and keeps the lowest
 * clearance as a penumbra that softens with reach — a cast shadow from every
 * wall, stone, crown and hill, moving with the sun, on the two tiers whose
 * devices cannot run a shadow map. Where a shadow map exists `march` is 0 and
 * the walk compiles away. The start is pushed out along the face's own normal
 * by most of a texel, or a sunlit wall would find itself in the next texel's
 * height and shade its own foot.
 */
export function skyOcclusionGlsl (march: number): string {
  return /* glsl */`
  #define SKY_MARCH ${Math.max(0, Math.round(march))}
  uniform sampler2D uSkyMap;
  uniform vec4 uSkyRect;
  uniform vec2 uSkyRange;
  uniform float uSkyStrength;
  uniform float uSkyTexel;
  uniform vec3 uSkySun;

  // One fetch serves the visibility and the seat: both ask the same texel.
  vec4 scapeSkyTexel (vec3 world) {
    return texture2D(uSkyMap, (world.xz - uSkyRect.xy) * uSkyRect.zw);
  }

  float scapeSky (vec3 world, vec4 sky) {
    float ground  = uSkyRange.x + sky.b * uSkyRange.y;
    float rise    = (sky.a - sky.b) * uSkyRange.y;
    float above   = clamp((world.y - ground) / max(rise, 0.6), 0.0, 1.0);

    return pow(max(mix(sky.r, sky.g, above), 0.02), uSkyStrength);
  }

  // The seat: the crease where a stone, a post or a wall goes into the soil.
  // Not on the terrain (its own variant) and not on what faces the sky.
  float scapeSeat (vec3 world, vec3 face, vec4 sky) {
    float ground = uSkyRange.x + sky.b * uSkyRange.y;
    float crease = 1.0 - smoothstep(0.0, ${SEAT_HEIGHT.toFixed(2)}, world.y - ground);
    return 1.0 - ${SEAT_DEPTH.toFixed(2)} * crease * (1.0 - max(face.y, 0.0)) * min(uSkyStrength, 1.0);
  }

  float scapeSunLit (vec3 world, vec3 face) {
    float lit = 1.0;
  #if SKY_MARCH > 0
    vec3 toSun  = normalize(uSkySun - world);
    float level = length(toSun.xz);

    if (toSun.y > 0.0 && level > 1e-3 && uSkyStrength > 0.0) {
      vec2 along  = toSun.xz / level;
      float climb = toSun.y / level;
      vec3 start  = world + vec3(face.x, 0.0, face.z) * uSkyTexel * 0.8 + vec3(0.0, 0.12, 0.0);

      for (int tap = 0; tap < SKY_MARCH; tap++) {
        float reach = uSkyTexel * (0.7 + pow(float(tap), 1.6) * 0.9);
        vec2 at     = start.xz + along * reach;
        float top   = uSkyRange.x + texture2D(uSkyMap, (at - uSkyRect.xy) * uSkyRect.zw).a * uSkyRange.y;
        float clear = start.y + reach * climb - top;
        lit = min(lit, clamp(0.5 + clear / (0.25 + 0.12 * reach), 0.0, 1.0));
      }
    }
  #endif
    return mix(1.0, lit, min(uSkyStrength, 1.0));
  }
`
}

export interface SkyOcclusionOptions {
  grid:  SkyGrid
  solid: SolidTest

  /** Taps the sun's shadow walks (`quality.sunMarch`); 0 on a tier with a shadow map. */
  march: number

  /** The floor the ground grid starts at where no terrain covers it — the sea. */
  floor: number
}

/** Whether a family is trees to the contact shade (`crownCaster`), which shades a close frame's crowns itself. */
function hasCrown (mesh: Mesh): boolean {
  const casters = mesh.geometry.userData.casters as ArrayLike<number> | undefined

  return casters !== undefined && isCrown(casters)
}

function heights (data: Uint8Array, size: number): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)

  texture.magFilter       = LinearFilter
  texture.minFilter       = LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate     = true

  return texture
}

/** One white texel: everything sees the whole sky until the bake lands. */
function blank (): DataTexture {
  const texture = new DataTexture(new Uint8Array([ 255, 255, 0, 0 ]), 1, 1, RGBAFormat, UnsignedByteType)

  texture.needsUpdate = true

  return texture
}

export function createSkyOcclusion (options?: SkyOcclusionOptions): SkyOcclusion {
  let full = blank()
  let bare = full
  const map: IUniform<DataTexture> = { value: full }
  const rect                       = new Vector4(0, 0, 0, 0)
  const uniforms                   = {
    uSkyMap:      map,
    uSkyRect:     { value: rect },
    uSkyRange:    { value: new Vector2(0, 1) },
    uSkyStrength: { value: 1 },
    uSkyTexel:    { value: options ? options.grid.span / options.grid.size : 1 },
    uSkySun:      { value: new Vector3(0, 1e4, 0) },
  }
  const march   = options?.march ?? 0
  const contact = createContact(march > 0)
  const place   = createPlaceLight()

  return {
    uniforms: { ...uniforms, ...contact.uniforms, ...place.uniforms },
    glsl:     skyOcclusionGlsl(march) + contact.glsl + PLACE_GLSL + INTERREFLECTION_GLSL,
    march,

    follow (sun, floor) {
      uniforms.uSkySun.value = sun
      place.follow(floor)
    },

    bake (groundRoots, standing) {
      if (!options)
        return new Float32Array(0)

      const solids = collectSolids(standing, options.solid)

      for (const root of [ ...groundRoots, ...standing ])
        root.updateMatrixWorld(true)

      const casters = contact.gather(solids)

      bakeInto(options, groundRoots, solids, casters)
      return casters
    },

    update (strength, camera) {
      uniforms.uSkyStrength.value = Math.max(0, strength)

      const near = contact.aim(camera, uniforms.uSkySun.value, strength > 0)

      // The casters are in the frame, so the march asks a map without the crowns: a tree is not shaded twice.
      map.value = near ? bare : full
    },

    // Back to the blank texel rather than freed and left: the landscape keeps
    // this across a rebuild, and the next build draws before its bake lands.
    dispose () {
      contact.dispose()
      place.dispose()
      full.dispose()
      bare.dispose()
      full = bare = map.value = blank()
    },
  }

  function bakeInto ({ grid, solid, floor }: SkyOcclusionOptions, groundRoots: readonly Object3D[], solids: readonly Mesh[], casters: Occluders): void {
    const ground = new Float32Array(grid.size * grid.size).fill(-Infinity)
    const matrix = new Matrix4()

    const land   = collectSolids(groundRoots, solid)

    rasteriseAll(grid, land, { top: ground }, matrix)
    place.bake(grid, land, solids, floor)

    for (let cell = 0; cell < ground.length; cell += 1)
      if (ground[cell] === -Infinity)
        ground[cell] = floor

    // The crowns go in last, over a copy: the map is kept with them and without.
    const into = {
      top:   ground.slice(),
      cover: { area: new Float32Array(ground.length), volume: new Float32Array(ground.length) },
    }

    rasteriseAll(grid, solids.filter(mesh => !hasCrown(mesh)), into, matrix)

    const low = into.top.slice()

    settle(ground, { top: low, cover: into.cover })
    rasteriseAll(grid, solids.filter(hasCrown), into, matrix)
    settle(ground, into)

    const tall = into.top.slice()

    standCrowns(grid, casters, tall)

    const { data, lo, hi } = bakeSky(grid, ground, into.top, tall)
    const without          = data.slice()

    for (let cell = 0; cell < low.length; cell += 1)
      without[cell * 4 + 3] = Math.round((low[cell] - lo) / Math.max(1e-3, hi - lo) * 255)

    full.dispose()
    bare.dispose()
    full      = heights(data, grid.size)
    bare      = march > 0 ? heights(without, grid.size) : full
    map.value = full
    rect.set(grid.minX, grid.minZ, 1 / grid.span, 1 / grid.span)
    uniforms.uSkyRange.value.set(lo, hi - lo)
  }
}
