import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping } from 'three'
import type { Texture } from 'three'
import { createNoiseTexture, createSeamlessNoiseTexture } from 'threejs-scene/modules/assets'
import { HEADS_SIZE, bakeCloudHeads } from './cloud-heads.ts'
import { normalFromHeight, slopeFromHeight } from './normals.ts'


/**
 * Every texture in the scape, in one list.
 *
 * The problem this solves is finding them. Procedural maps were being built
 * where they happened to be needed — a seamless noise in `material.ts`, two more
 * in `water.ts`, a baked field in each of `clouds`, `aurora` — with the
 * size, frequency and wrap mode written out again each time and no way to answer
 * "what does this scape sample, and how much of it is there" short of grepping
 * for `Texture`. Two of them were the same noise at two sizes and neither knew
 * about the other.
 *
 * So: one catalogue. Every *tiling* map is built here and shared, so a second
 * consumer costs a lookup rather than another upload. Every map that is **baked
 * from the survey** stays where its data comes from — a bathymetry mask belongs
 * next to the height field it samples — but it is still registered here, with
 * the module that owns it, so this list is the whole answer either way.
 *
 * Adding a texture anywhere in `src/scene` means adding an entry here. The
 * `catalogue.test.ts` roster test is what makes that a rule rather than a wish:
 * it walks the scene source for texture constructors and fails on one this file
 * has never heard of.
 */
export type TextureId =
  'ground.grain' | 'ground.normal' | 'ground.wear' | 'prop.bark' | 'sky.cloudShadow' | 'sky.heads' |
  'water.ripple' | 'water.wave' | 'water.shoreMask' | 'water.shelterMask' | 'water.coastline' |
  'weather.squall' | 'sky.aurora' | 'sky.gradient' |
  'ground.sky' | 'ground.place' | 'ground.trail' | 'ground.contact'

/**
 * Where a texture's pixels come from.
 *
 * `catalogue` is built here, on demand, and shared by every consumer that asks
 * for it. `baked` is derived from the survey by the module named in `module`,
 * and is only ever useful there — so it stays next to the data it is made of and
 * is registered here rather than moved.
 */
export type TextureOrigin = 'catalogue' | 'baked'

export interface TextureEntry {
  id:     TextureId
  origin: TextureOrigin

  /** What it is, in a line. */
  purpose: string

  /** Texels per side. */
  size: number

  /** The module that builds it, relative to `src/scene`. */
  module: string

  /** The uniforms or material slots it reaches the gpu through. */
  consumers: readonly string[]
}

/**
 * The roster.
 *
 * Ordered by where it lands in the frame — ground first, then water, then the
 * things in the air, then the grade the whole picture goes through.
 */
export const TEXTURES: readonly TextureEntry[] = [
  {
    id:        'ground.grain',
    origin:    'catalogue',
    purpose:   'the grit field — read wide for the heath quilt, the weathering and the upright grain, and the field `ground.normal` is the gradient of',
    size:      512,
    module:    'textures/catalogue.ts',
    consumers: [ 'uDetailMap' ],
  },
  {
    id:        'ground.normal',
    origin:    'catalogue',
    purpose:   'the soil\u2019s one read on every tier: the grit\u2019s tangent normal in xy and the grain itself in alpha',
    size:      512,
    module:    'textures/catalogue.ts',
    consumers: [ 'uGroundNormalMap' ],
  },
  {
    id:        'ground.wear',
    origin:    'catalogue',
    purpose:   'metre-wide damp and wear patches under the grit, so the fine octave never tiles into a visible weave',
    size:      256,
    module:    'textures/catalogue.ts',
    consumers: [ 'uWearMap' ],
  },
  {
    id:        'prop.bark',
    origin:    'catalogue',
    purpose:   'stretched grain for timber, trunks and planking — read along the surface rather than across it',
    size:      256,
    module:    'textures/catalogue.ts',
    consumers: [ 'uBarkMap' ],
  },
  {
    id:        'sky.cloudShadow',
    origin:    'catalogue',
    purpose:   'the drifting shadow map both scape materials darken by',
    size:      256,
    module:    'textures/catalogue.ts',
    consumers: [ 'uCloudMap' ],
  },
  {
    id:        'sky.heads',
    origin:    'catalogue',
    purpose:   'the round heads a cumulus is heaped of, height in r and slope in gb — the deck, its shadow and its image in the sea',
    size:      HEADS_SIZE,
    module:    'textures/catalogue.ts',
    consumers: [ 'uBillowMap' ],
  },
  {
    id:        'water.ripple',
    origin:    'catalogue',
    purpose:   'speckled tint on the lake surface — mipmapped, because a sharp one aliases into specks the god rays then smear into streaks',
    size:      128,
    module:    'textures/catalogue.ts',
    consumers: [ 'uRippleMap' ],
  },
  {
    id:        'water.wave',
    origin:    'catalogue',
    purpose:   'fractal value noise in r, its own slope in gb — the lake reads the height for its patches and the gradient for its ripple normal',
    size:      256,
    module:    'textures/catalogue.ts',
    consumers: [ 'uWaveMap' ],
  },
  {
    id:        'water.shoreMask',
    origin:    'baked',
    purpose:   'depth in r, the seaward bearing in gb — bathymetry and which way a coast faces',
    size:      512,
    module:    'landscape/shore-mask.ts',
    consumers: [ 'uShoreMap' ],
  },
  {
    id:        'water.coastline',
    origin:    'baked',
    purpose:   'the far coast\u2019s waterline radius in r and its shelf\u2019s width in g, per half-degree bearing — the bed past the mask',
    size:      720,
    module:    'landscape/coastline.ts',
    consumers: [ 'uCoastline' ],
  },
  {
    id:        'water.shelterMask',
    origin:    'baked',
    purpose:   'how much of the weather the land upwind has already taken — the mean lee in r, its first harmonic in gb, the swell\u2019s own lee in a',
    size:      128,
    module:    'landscape/shelter.ts',
    consumers: [ 'uShelterMap' ],
  },
  {
    id:        'weather.squall',
    origin:    'baked',
    purpose:   'the mottling in the shower crossing the open water',
    size:      128,
    module:    'squall.ts',
    consumers: [ 'uField' ],
  },
  {
    id:        'sky.aurora',
    origin:    'baked',
    purpose:   'the auroral veils, one field stacked at several depths',
    size:      256,
    module:    'aurora.ts',
    consumers: [ 'map' ],
  },
  {
    id:        'sky.gradient',
    origin:    'baked',
    purpose:   'the sky ramp, one column resolved per step of the day',
    size:      64,
    module:    'atmosphere.ts',
    consumers: [ 'map' ],
  },
  {
    id:        'ground.sky',
    origin:    'baked',
    purpose:   'how much sky each point sees, and the heights the sun is marched across, baked once the dressing stands',
    size:      2048,
    module:    'sky-occlusion.ts',
    consumers: [ 'uSkyMap' ],
  },
  {
    id:        'ground.place',
    origin:    'baked',
    purpose:   'the colour of the ground from above and of the walls that stand on it, for the light between them, baked with the sky map',
    size:      512,
    module:    'place-light.ts',
    consumers: [ 'uPlaceMap' ],
  },
  {
    id:        'ground.trail',
    origin:    'baked',
    purpose:   'the offset to the nearest footpath, which the ground draws its treads from, baked with the materials',
    size:      760,
    module:    'trail.ts',
    consumers: [ 'uTrailMap' ],
  },
  {
    id:        'ground.contact',
    origin:    'baked',
    purpose:   'the small solids round the frame as spheres, binned into cells, rewritten when the window moves',
    size:      96,
    module:    'contact.ts',
    consumers: [ 'uContactMap' ],
  },
]

export interface TextureCatalogue {

  /** The shared instance, built on first ask. */
  get(id: TextureId): Texture

  /** What has actually been built, for the diagnostics log. */
  describe(): string
  dispose(): void
}

/** Tiling maps repeat; that is the one thing every one of them has in common. */
function tiled (texture: Texture): Texture {
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  return texture
}

/**
 * Mipmapped as well as tiled.
 *
 * For anything sampled at roughly one texel per pixel. Without the chain a noise
 * map at that density aliases into a field of bright specks — and the god-ray
 * pass then smears every speck into a streak along the sun vector, which is
 * where the lake's vertical bright lines came from.
 */
function mipped (texture: Texture): Texture {
  tiled(texture)
  texture.generateMipmaps = true
  texture.minFilter       = LinearMipmapLinearFilter
  texture.magFilter       = LinearFilter
  texture.needsUpdate     = true
  return texture
}

/** Texels per side of the grain field and the normal map baked off it. */
const GRAIN_SIZE = 512

/**
 * The fine grit, as a field.
 *
 * Two consumers now — the albedo mottle samples it directly and the normal map
 * is its gradient — so the parameters are written down once. Two calls with the
 * same seed give byte-identical data, which is what lets the normal builder take
 * its source and throw it away rather than reaching into the catalogue's cache.
 */
function grainField (seed: number): DataTexture {
  return createSeamlessNoiseTexture({
    size:      GRAIN_SIZE,
    seed:      seed ^ 0x77c1,
    frequency: 12,
    octaves:   5,
  })
}

/**
 * The builders, one per catalogue-owned entry.
 *
 * Each takes the scape seed and forks it with its own constant, so the maps stay
 * independent: retuning one does not reshuffle the others, and two of them never
 * accidentally become the same noise.
 */
const BUILDERS: Record<string, (seed: number, catalogue: TextureCatalogue) => Texture> = {
  'ground.grain': seed => tiled(grainField(seed)),

  // The grain's own gradient, resolved once at build. It carries the height in
  // its alpha as well, because the parallax march needs one and a map that is
  // already bound is a cheaper place to keep it than a second fetch.
  //
  // Mipmapped, unlike the field it comes from. A normal map minified past one
  // texel per pixel is the tinfoil failure the lake's ripple map is commented
  // for — a different random tangent in every pixel, and a specular that fires
  // in a scatter of them.
  'ground.normal': (_seed, catalogue) => {
    // The grain the catalogue already holds, rather than the same five-octave
    // field generated a second time — that was a quarter of a second of the
    // first load, spent on bytes identical to ones already built.
    const source  = catalogue.get('ground.grain')
    const data    = (source.image as { data: Uint8Array }).data
    const texture = new DataTexture(
      normalFromHeight(data, GRAIN_SIZE),
      GRAIN_SIZE,
      GRAIN_SIZE,
      RGBAFormat,
    )

    texture.colorSpace = NoColorSpace
    return mipped(texture)
  },

  // Deliberately its own noise rather than the grain read at a low frequency,
  // which is what it used to be. The same field at two scales is self-similar by
  // construction, so the broad octave landed its patches exactly where the fine
  // one already had its darkest grit and the two reinforced into a lumpy weave
  // instead of reading as separate history. Few octaves, because wear is smooth.
  'ground.wear': seed =>
    tiled(createSeamlessNoiseTexture({ size: 256, seed: seed ^ 0x1d33, frequency: 3, octaves: 3 })),

  // Two octaves, not four. Octaves average toward the mean, and the prop grain
  // has one fetch to work with rather than the ground's six plus a finite
  // difference — so it needs the contrast in the map rather than in the read.
  'prop.bark': seed =>
    tiled(createSeamlessNoiseTexture({ size: 256, seed: seed ^ 0x5ae9, frequency: 14, octaves: 2 })),

  'sky.cloudShadow': seed =>
    tiled(createSeamlessNoiseTexture({ size: 256, seed, frequency: 3, octaves: 4 })),

  'sky.heads': seed => {
    const texture = new DataTexture(bakeCloudHeads(HEADS_SIZE, seed ^ 0x3c6d), HEADS_SIZE, HEADS_SIZE, RGBAFormat)

    texture.colorSpace = NoColorSpace
    return mipped(texture)
  },

  'water.ripple': seed =>
    mipped(createNoiseTexture({ size: 128, seed: seed ^ 0x2f1a, monochrome: true, lift: 0.1 })),

  // The height in red, its own slope in green and blue (`slopeFromHeight`):
  // the ripple tilts by the gradient, never by the value.
  'water.wave': seed => {
    const texture = createSeamlessNoiseTexture({ size: 256, seed: seed ^ 0x51b7, frequency: 5, octaves: 4 })
    const image   = texture.image as { data: Uint8Array }

    image.data = slopeFromHeight(image.data, 256)
    return mipped(texture)
  },
}

/** Every id the catalogue builds itself, in roster order. */
export const CATALOGUE_TEXTURES: readonly TextureId[] = TEXTURES
  .filter(entry => entry.origin === 'catalogue')
  .map(entry => entry.id)

/**
 * One catalogue per scape.
 *
 * Lazy, because a tier that skips the ground grain should not pay to generate
 * it, and disposed as a unit — the scape's textures outlive individual materials
 * but not the scape, so there is exactly one place that frees them.
 */
export function createTextureCatalogue (seed: number): TextureCatalogue {
  const built = new Map<TextureId, Texture>()

  const catalogue: TextureCatalogue = {
    get (id) {
      const cached = built.get(id)

      if (cached)
        return cached

      const build = BUILDERS[id]

      if (!build)
        throw new Error(`texture ${id} is baked by its own module, not built by the catalogue`)

      const texture = build(seed, catalogue)

      texture.name = id
      built.set(id, texture)
      return texture
    },

    describe () {
      const total = [ ...built ].reduce((bytes, [ id, texture ]) => {
        const entry = TEXTURES.find(candidate => candidate.id === id)
        void texture

        // Four bytes a texel, and a third again for the mip chain where there is
        // one. Approximate on purpose: the point is the order of magnitude.
        return bytes + (entry ? entry.size * entry.size * 4 * 1.34 : 0)
      }, 0)

      return `${built.size}/${CATALOGUE_TEXTURES.length} shared textures · ~${Math.round(total / 1024)}kb`
    },

    dispose () {
      for (const texture of built.values())
        texture.dispose()
      built.clear()
    },
  }

  return catalogue
}
