/**
 * The massif: the land's relief and cover at the scale its mesh cannot draw.
 *
 * The far coast is the largest surface in every wide frame — a third of
 * `default`, more of `far` — and its vertices stand 14 m apart along the shore
 * and 35–60 m apart inland. Everything finer than that was flat: from the air
 * a mountainside read as felt, one olive-grey sheet with the cloud shadows on
 * it, because a surface with no slopes finer than a vertex has nothing to
 * catch a low sun on. A real coast seen from a kilometre up is *lit relief*
 * first — every spur bright on its sunward side and every gully dark — and
 * then a cover: forest in the hollows and on the low slopes, a crown texture
 * that makes it read as trees, bare rock on the crests, and the small dark
 * tarns that fill the hollows of every glaciated upland.
 *
 * So this term draws the relief the mesh does not have, in the fragment:
 *
 * - **an eroded height field** ({@link massifField}): value noise at four
 *   octaves, 96 m down to 8 m, each octave damped where the ones above it are
 *   already steep — the cheap erosion trick that keeps the fine knolls off the
 *   faces and on the benches, the knob-and-lochan ground of every glaciated
 *   upland. (A ridged fold was tried first: the iso-lines of value noise are
 *   closed loops, and its sharp crests drew a field of crater rims.) Its
 *   analytic gradient bends the shading normal, so the key light
 *   draws the gullies. Each octave lets go by the pixel's footprint (`fwidth`
 *   of the world position) before it can alias, so the close frames get the
 *   fine octaves and the archipelago frame the broad ones.
 * - **a cover keyed on the field**: hollows darker and damper, crests paler and
 *   rockier, tarns where a hollow lies level. The tarns are water — a dark body
 *   and a glossy face — so the sky light's mirror (`SKY_MIRROR`) puts the dome
 *   in them for free.
 * - **a canopy** where the vertex says forest: crowns a few metres across with
 *   their own normals and dark gaps, faded to their mean when they fall under
 *   a few pixels.
 *
 * It reaches all the open ground, at two weights. The far coast marks itself
 * in its vertex alpha (`MASSIF_MARK` plus its forest share, see
 * {@link massifAlpha}) and takes the whole field. The island terrain's alpha
 * is its rough-ground share, 0..1, and takes only the octaves its own height
 * field does not draw ({@link ISLAND_SHARE}): the islands' noise is mounds of
 * 18 m and broader, sampled by a mesh with a vertex every 0.7–3.3 m, so their
 * banks shaded as one smooth facet between the hummocks and the hill. The two
 * fine octaves put the knolls, benches and wet hollows of glaciated ground on
 * every island bank — no tarns and no canopy (those are the far coast's
 * cover), only the slope and the damp of the hollow. No texture, no uniform,
 * no draw, no program: both ride the terrain's `USE_COLOR_ALPHA` variant of
 * the shared ground program.
 */

/** A number, as glsl reads it: always with a point. */
const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/** The vertex alpha a far-coast vertex carries before its forest share is added. */
export const MASSIF_MARK = 2

/** The octaves of the relief, metres a tile, broadest first. */
export const MASSIF_SCALES = [ 96, 41, 18, 8 ] as const

/** Each octave's height, metres. Slopes of about a quarter per octave, so the summed face leans like a fell's. */
export const MASSIF_HEIGHTS = [ 26, 10, 4, 1.6 ] as const

/**
 * How much of each octave the islands take. The broad octave is the
 * islands' own height field's business (it draws 18 m mounds and up in the
 * mesh) — a 26 m relief bent into a shading normal would light hills the
 * silhouette does not have — so it is dropped, the 41 m kept as a faint swell,
 * and the fine two carry it: banks leaning a tenth to a fifth, knolls a metre
 * high, not crags.
 */
export const ISLAND_SHARE = [ 0, 0.2, 0.6, 1 ] as const

/** How far the islands' cover follows the field: their hollows damper, their knolls drier, at this share of the far coast's. */
export const ISLAND_COVER = 0.8

/** How much an octave is damped by the slope already built above it: the erosion. */
export const MASSIF_EROSION = 1.4

/** How far the gradient bends the shading normal: 1 is the field's own slope. */
export const MASSIF_GAIN = 1.5

/**
 * Pixels an octave's tile must span for its slope to be drawn, and where it is
 * fully kept. Only the slope lets go: the cover reads the whole field at every
 * zoom, so a tarn is the same tarn from the yard and from the archipelago.
 */
export const MASSIF_PIXELS = [ 4, 9 ] as const

/** The canopy's crown cell, metres, and how dark a gap between crowns is. */
export const CROWN_CELL = 5.5
export const CROWN_GAP  = 0.38

/** The canopy's mean darkening once its crowns fall under a pixel: E[gap term]. */
export const CROWN_MEAN = 0.8

/** Where a hollow, normalised 0..1 over the field, holds a tarn and where it is full. */
export const TARN_LEVEL = [ 0.31, 0.27 ] as const

/** A tarn's body, linear: peat-stained water seen from above. */
export const TARN_BODY = [ 0.02, 0.03, 0.036 ] as const

/** How far above the water the pale strand of sedge and washed stone reaches, in level, and how much it lifts the albedo. */
export const TARN_RIM  = 0.035
export const RIM_PALE  = 0.5

/** How far a crest pales and a hollow darkens the albedo, at the field's extremes. */
export const CREST_PALE   = 0.42
export const HOLLOW_DARK  = 0.3

/** The far coast's vertex alpha: the mark, plus how much of the ground there is forest. */
export function massifAlpha (stand: number): number {
  return MASSIF_MARK + Math.min(1, Math.max(0, stand))
}

/** How much of a vertex alpha is the far coast's mark (0 on the islands), and its forest share. */
type MassifShareReturnType = { coarse: number, stand: number }

export function massifShare (alpha: number): MassifShareReturnType {
  return {
    coarse: Math.min(1, Math.max(0, alpha - 1)),
    stand:  Math.min(1, Math.max(0, alpha - MASSIF_MARK)),
  }
}

/** Hash of a lattice point, 0..1. The same hash as the mottle's, for one noise family. */
function hash (x: number, y: number): number {
  const fr = (v: number): number => v - Math.floor(v)
  let a = fr(x * 0.1031)
  let b = fr(y * 0.1031)
  let c = fr(x * 0.1031)
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33)
  a += d
  b += d
  c += d
  return fr((a + b) * c)
}

/** Value noise in -1..1 with its gradient: [value, d/dx, d/dy]. The cpu twin of `scapeNoised`. */
export function noised (x: number, y: number): [number, number, number] {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const tx = x - ix
  const ty = y - iy
  const ux = tx * tx * (3 - 2 * tx)
  const uy = ty * ty * (3 - 2 * ty)
  const dx = 6 * tx * (1 - tx)
  const dy = 6 * ty * (1 - ty)
  const a  = hash(ix, iy)
  const k1 = hash(ix + 1, iy) - a
  const k2 = hash(ix, iy + 1) - a
  const k3 = a - hash(ix + 1, iy) - hash(ix, iy + 1) + hash(ix + 1, iy + 1)

  return [
    (a + k1 * ux + k2 * uy + k3 * ux * uy) * 2 - 1,
    2 * dx * (k1 + k3 * uy),
    2 * dy * (k2 + k3 * ux),
  ]
}

/** One point of the field: height in metres over its floor, the gradient, and the height as a share of the field's range. */
export interface MassifSample {
  height: number
  gx:     number
  gz:     number
  level:  number
}

const RANGE        = MASSIF_HEIGHTS.reduce((sum, h) => sum + h, 0)
const ISLAND_RANGE = MASSIF_HEIGHTS.reduce((sum, h, i) => sum + h * ISLAND_SHARE[i], 0)

/** Every octave whole: the far coast's share. */
export const COAST_SHARE: readonly number[] = MASSIF_SCALES.map(() => 1)

/**
 * The eroded field at a world point: `keep` is the share of each octave's
 * slope the pixel resolves (the fragment passes its own; the cpu passes
 * ones). `share` is how much of each octave the ground takes — the far
 * coast all of it, an island {@link ISLAND_SHARE}. Each octave is damped by
 * the slope above it. `level` is 0..1 about a half: a hollow low, a knoll high.
 */
export function massifField (
  x: number,
  z: number,
  keep: readonly number[] = COAST_SHARE,
  share: readonly number[] = COAST_SHARE,
): MassifSample {
  let height = 0
  let gx     = 0
  let gz     = 0
  let ex     = 0
  let ez     = 0

  MASSIF_SCALES.forEach((scale, octave) => {
    const [ n, nx, ny ] = noised(x / scale + octave * 17.3, z / scale - octave * 9.1)
    const damp          = 1 / (1 + MASSIF_EROSION * (ex * ex + ez * ez))
    const weight        = MASSIF_HEIGHTS[octave] * (share[octave] ?? 1) * damp
    const slope         = weight * (keep[octave] ?? 1) / scale

    height += weight * n
    ex     += weight * nx / scale
    ez     += weight * ny / scale
    gx     += slope * nx
    gz     += slope * ny
  })

  const range = MASSIF_HEIGHTS.reduce((sum, h, i) => sum + h * (share[i] ?? 1), 0)

  return { height, gx, gz, level: 0.5 + 0.5 * height / Math.max(range, 1e-6) }
}

/** The crown pattern at a world point, 0 in a gap and 1 on a crown top. */
export function crownField (x: number, z: number): number {
  const [ a ] = noised(x / CROWN_CELL + 3.3, z / CROWN_CELL - 7.7)
  const [ b ] = noised(x / (CROWN_CELL * 0.47) - 5.1, z / (CROWN_CELL * 0.47) + 2.9)
  const v     = 0.5 + 0.5 * (0.7 * a + 0.3 * b)

  return Math.min(1, Math.max(0, (v - 0.3) / 0.4))
}

const vec3 = (v: readonly number[]): string => `vec3(${v.map(f).join(', ')})`

/** Declared once per ground program, beside the mottle's hash. */
export const MASSIF_PARS_FRAGMENT = /* glsl */`
  vec3 scapeNoised (vec2 p) {
    vec2 i  = floor(p);
    vec2 t  = p - i;
    vec2 u  = t * t * (3.0 - 2.0 * t);
    vec2 du = 6.0 * t * (1.0 - t);
    float a  = scapeMottleHash(i);
    float b  = scapeMottleHash(i + vec2(1.0, 0.0));
    float c  = scapeMottleHash(i + vec2(0.0, 1.0));
    float d  = scapeMottleHash(i + vec2(1.0, 1.0));
    float k1 = b - a;
    float k2 = c - a;
    float k3 = a - b - c + d;
    return vec3((a + k1 * u.x + k2 * u.y + k3 * u.x * u.y) * 2.0 - 1.0, 2.0 * du * vec2(k1 + k3 * u.y, k2 + k3 * u.x));
  }
`

function octave (index: number): string {
  const scale = MASSIF_SCALES[index]
  const share = ISLAND_SHARE[index]

  // An octave the islands do not take is skipped on them outright — the
  // branch is coherent, the far coast and the islands are separate meshes.
  return /* glsl */`
    ${share === 0 ? 'if (coarse > 0.0)' : ''} {
      vec3 n      = scapeNoised(vScapeGround * ${f(1 / scale)} + vec2(${f(index * 17.3)}, ${f(-index * 9.1)}));
      float keep  = smoothstep(${f(MASSIF_PIXELS[0])}, ${f(MASSIF_PIXELS[1])}, ${f(scale)} / mpp);
      float w     = ${f(MASSIF_HEIGHTS[index])} * mix(${f(share)}, 1.0, coarse) / (1.0 + ${f(MASSIF_EROSION)} * dot(erode, erode));
      height     += w * n.x;
      erode      += w * ${f(1 / scale)} * n.yz;
      grad       += w * keep * ${f(1 / scale)} * n.yz;
    }`
}

/**
 * The fragment. Runs after the soil's normal and before the wet, the year and
 * the mottle, so the snow lies on the relief this draws and the rock the
 * mottle cuts through it is the crest's.
 */
export const MASSIF_FRAGMENT = /* glsl */`
  // What the ground's later terms read of the relief (the mottle's wind
  // scour and the winter canopy): the field's level, the forest's share and
  // its crown pattern. A program with no far-coast mark keeps a level field.
  vec3 scapeRelief = vec3(0.5, 0.0, 1.0);
#ifdef USE_COLOR_ALPHA
  {
    float coarse = clamp(vColor.a - 1.0, 0.0, 1.0);
    float stand  = clamp(vColor.a - ${f(MASSIF_MARK)}, 0.0, 1.0);
    vec2 foot    = fwidth(vScapeGround);
    float mpp    = max(max(foot.x, foot.y), 1e-3);
    float height = 0.0;
    vec2 grad    = vec2(0.0);
    vec2 erode   = vec2(0.0);
${MASSIF_SCALES.map((_, index) => octave(index)).join('\n')}
    float level  = 0.5 + 0.5 * height / mix(${f(ISLAND_RANGE)}, ${f(RANGE)}, coarse);

    // Crowns: their own bump, a dark gap between them, the mean once they are
    // under a few pixels — a forest from the air is texture before it is green.
    float trees  = 0.0;
    float shade  = 1.0;
    vec2 crownG  = vec2(0.0);
    if (stand > 0.0) {
      vec3 crownA = scapeNoised(vScapeGround * ${f(1 / CROWN_CELL)} + vec2(3.3, -7.7));
      vec3 crownB = scapeNoised(vScapeGround * ${f(1 / (CROWN_CELL * 0.47))} + vec2(-5.1, 2.9));
      float crown = clamp((0.5 + 0.5 * (0.7 * crownA.x + 0.3 * crownB.x) - 0.3) / 0.4, 0.0, 1.0);
      float sees  = smoothstep(${f(MASSIF_PIXELS[0] * 0.5)}, ${f(MASSIF_PIXELS[1] * 0.5)}, ${f(CROWN_CELL)} / mpp);
      trees       = stand * smoothstep(0.74, 0.52, level);
      shade       = mix(${f(CROWN_MEAN)}, mix(${f(CROWN_GAP)}, 1.0, crown), sees);
      crownG      = (0.7 * crownA.yz * ${f(1 / CROWN_CELL)} + 0.3 * crownB.yz * ${f(1 / (CROWN_CELL * 0.47))}) * 1.6 * sees;
    }

    vec2 tilt = grad * ${f(MASSIF_GAIN)} + crownG * trees;
    normal    = normalize(normal + mat3(viewMatrix) * vec3(-tilt.x, 0.0, -tilt.y));

    vec3 c   = diffuseColor.rgb;
    float up = (level - 0.55) * 5.0;
    vec3 o   = up > 0.0 ? mix(c, c * ${f(1 + CREST_PALE)} + 0.012, min(1.0, up) * (1.0 - trees)) : c * (1.0 + ${f(HOLLOW_DARK)} * max(up, -1.0));
    o       *= mix(1.0, shade, trees);

    float tarn = smoothstep(${f(TARN_LEVEL[0])}, ${f(TARN_LEVEL[1])}, level) * smoothstep(0.85, 0.97, vScapeFace.x) * (1.0 - 0.7 * trees) * coarse;
    float rim  = smoothstep(${f(TARN_LEVEL[0] + TARN_RIM)}, ${f(TARN_LEVEL[0])}, level) * (1.0 - tarn) * smoothstep(0.85, 0.97, vScapeFace.x) * coarse;
    o *= 1.0 + ${f(RIM_PALE)} * rim;
    o = mix(o, ${vec3(TARN_BODY)}, tarn);

    diffuseColor.rgb = mix(c, o, mix(${f(ISLAND_COVER)}, 1.0, coarse));
    scapeRelief      = vec3(level, trees * (1.0 - tarn), shade);
    roughnessFactor  = mix(clamp(roughnessFactor + trees * 0.08, 0.05, 1.0), 0.06, tarn);
    normal           = normalize(mix(normal, nonPerturbedNormal, tarn));
  }
#endif
`
