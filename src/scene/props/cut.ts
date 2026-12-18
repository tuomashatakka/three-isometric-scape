/**
 * Nothing green stands past the cut: a terrain face steeper than turf can hold
 * is bare rock.
 *
 * The terrain's colour is a vertex field painted by what the ground *is* —
 * meadow, heath, scree — and the painter knows a cell's height, not its
 * slope at the metre. So every bank, crag foot and stack face past 70° wore
 * the turf of the level ground above it, smeared down the face: a green
 * curtain no sod could cling to, and the reason a cliff read as a modelled
 * mound. Root mats hold to about 60–70°; past that a face sheds its soil and
 * the bedrock shows.
 *
 * So, in the terrain's own program variant (`USE_COLOR_ALPHA`, the island
 * terrain and the far coast), the albedo leans to a weathered gneiss grey as
 * the face passes {@link CUT_GATE}, keeping a share of the ground's own
 * lightness so a dark peat bank stays a dark face. It lands *before* the
 * weathering block, so the stone key (`weatheringFragment`) takes the face as
 * stone outright: the strata, the joints, the lichen rosettes and the moss in
 * the lee all reach every cut face with no new term — read on the face's own
 * planes ({@link FACE_PLANE_GLSL} in `upright.ts`), never smeared.
 *
 * No texture, no uniform, no varying, no program: a mix on a colour the
 * fragment holds, keyed on `vScapeFace.x`, the world normal's height.
 */

/** The world normal's height over which a face goes from turf to bare rock: 78° to 66°. */
export const CUT_GATE = [ 0.2, 0.4 ] as const

/** The bare face's albedo, linear: a lichen-free weathered gneiss, a shade under `scree`. */
export const CUT_ROCK = [ 0.15, 0.145, 0.13 ] as const

/** How much of the ground's own lightness a face keeps over the rock's. */
export const CUT_KEEP = 0.45

const ROCK_LUMA = 0.2126 * CUT_ROCK[0] + 0.7152 * CUT_ROCK[1] + 0.0722 * CUT_ROCK[2]

/** The share of a face that is bare rock, for the world normal's height `ny`. */
export function cutShare (ny: number): number {
  const t = Math.min(1, Math.max(0, (ny - CUT_GATE[0]) / (CUT_GATE[1] - CUT_GATE[0])))

  return 1 - t * t * (3 - 2 * t)
}

/** The bare albedo a face of linear albedo `c` takes, fully cut. */
export function cutAlbedo (c: readonly [ number, number, number ]): [ number, number, number ] {
  const luma  = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const scale = Math.min(1.4, Math.max(0.5, 1 + CUT_KEEP * (luma / ROCK_LUMA - 1)))

  return [ CUT_ROCK[0] * scale, CUT_ROCK[1] * scale, CUT_ROCK[2] * scale ]
}

const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/** Before the weathering block, terrain only: writes `diffuseColor`. */
export const CUT_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  {
    float cut = 1.0 - smoothstep(${f(CUT_GATE[0])}, ${f(CUT_GATE[1])}, vScapeFace.x);
    if (cut > 0.001) {
      float luma  = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float scale = clamp(1.0 + ${f(CUT_KEEP)} * (luma / ${f(Number(ROCK_LUMA.toFixed(5)))} - 1.0), 0.5, 1.4);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${CUT_ROCK.map(f).join(', ')}) * scale, cut);
    }
  }
#endif
`
