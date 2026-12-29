/**
 * The upright half of the scape: every face past the ground's flat gate — a
 * wall, a gable, a hull, a stone's flank, and every cut bank, crag and stack
 * on the terrain — read on the world's own vertical planes.
 *
 * The ground's detail is projected straight down, so it smears down anything
 * steep; this is the `1 - flat` case. It used to read one diagonal plane,
 * `(x + z, height)`. That plane is constant along any face whose run lies on
 * `x − z` — a face turned to `(1, 1)`, which at the camera's 45° yaw is every
 * face turned *to the eye*. The walls, banks and crag faces the frame shows
 * most were drawn as vertical streaks of one texel column, and the cut faces
 * past 76° read as smeared vertex colour.
 *
 * So it is **biplanar** now: the `zy` plane for a face turned along x, the
 * `xy` plane for one turned along z, weighted by the world normal's horizontal
 * components to the fourth so the blend band is narrow, and the read never
 * smears on any heading. Both scape materials, every tier: the phone pays one
 * more fetch on the upright fragments only (two of the bark, none of the pit);
 * the full path reads the pit on both planes too.
 *
 * {@link FACE_PLANE_GLSL} gives one-read terms (the lichen, the moss) the same
 * planes as a hard choice: the dominant one, so a face never smears and the
 * seam lies where two planes meet at 45°.
 *
 * World height comes from `vViewPosition` the way the snow line's does — the
 * view matrix is rigid, so a point's height is the camera's less that position
 * projected onto the matrix's second column — and the world normal is the view
 * normal right-multiplied by the same rotation. No varying, no uniform.
 */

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
export const PIT_TILE = 0.25

/**
 * The bark's stretch: along the run and up the face, per soil tile. A board's
 * figure runs along it. The map tiled every ten metres by forty-seven once, so
 * its broadest octave lay over a gable as two or three black clouds.
 */
export const BARK_STRETCH = [ 2.6, 0.36 ] as const

/**
 * How far the grain takes an albedo either way at full strength, about a mean
 * of one. It was 1.5 with a one-sided dulling under it: 0.3 to 1.6 times the
 * paint, 2.4 stops, where a weathered board spans well under one. No light on
 * a wall could undo it.
 */
export const BARK_TINT = 0.7

/** The power the plane weights are raised to: the blend band between two planes is narrow, not a cross-fade. */
export const PLANE_SHARPNESS = 4

/**
 * The two plane weights for a world normal: `[zy, xy]`, summing to one. A face
 * turned along x reads the zy plane. Level ground (no horizontal part) splits
 * evenly; it is the ground's own projection's anyway.
 */
export function planeWeights (nx: number, nz: number): [ number, number ] {
  const a = Math.abs(nx) ** PLANE_SHARPNESS
  const b = Math.abs(nz) ** PLANE_SHARPNESS
  const s = a + b

  return s < 1e-8 ? [ 0.5, 0.5 ] : [ a / s, b / s ]
}

/**
 * The run coordinate a one-read term takes on a face: z on a face turned
 * along x, x on one turned along z — whichever plane dominates.
 */
export function faceRun (x: number, z: number, nx: number, nz: number): number {
  return Math.abs(nx) > Math.abs(nz) ? z : x
}

const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/**
 * The world normal and the plane weights, declared once at the top of the
 * upright block: `scapeWorldN`, `scapePlanes` (`x` the zy plane, `y` the xy
 * plane) and `scapeUpright`, the world height.
 */
const PLANES_GLSL = /* glsl */`
    vec3 scapeWorldN   = normal * mat3(viewMatrix);
    vec2 scapePlanes   = pow(abs(scapeWorldN.xz) + 1e-4, vec2(${f(PLANE_SHARPNESS)}));
    scapePlanes       /= scapePlanes.x + scapePlanes.y;
    float scapeUpright = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz);
`

/**
 * The run along a face for a term that reads once — the dominant plane's.
 * Needs `normal`, `vScapeGround` and `viewMatrix`; declares `scapeFaceRun`.
 */
export const FACE_PLANE_GLSL = /* glsl */`
      vec3 scapeRunN     = normal * mat3(viewMatrix);
      float scapeFaceRun = abs(scapeRunN.x) > abs(scapeRunN.z) ? vScapeGround.y : vScapeGround.x;
`

/**
 * The upright grain: the bark's stretched tint (and, on the full path, the
 * pit's relief) on every face past the flat gate. Reads `scapeFlat`,
 * `uPropGrain`, `uBarkMap`, `uGroundNormalMap`, `scapeGrainKeep` and
 * `scapeDetailScale`; writes `diffuseColor`, `roughnessFactor`, `normal`.
 */
export function uprightFragment (relief: boolean): string {
  const fetch = /* glsl */`${PLANES_GLSL}
    vec2 scapeBarkScale = vec2(${f(BARK_STRETCH[0])}, ${f(BARK_STRETCH[1])}) * scapeDetailScale;
    float scapeBarkRaw  = scapePlanes.x * texture2D(uBarkMap, vec2(vScapeGround.y, scapeUpright) * scapeBarkScale).r +
                          scapePlanes.y * texture2D(uBarkMap, vec2(vScapeGround.x, scapeUpright) * scapeBarkScale).r;
    // Stretched hard, and then stretched again. Four octaves of value noise pile
    // up around their own mean, so the raw fetch varies by a few per cent and a
    // wall treated with it is a wall you cannot tell from a flat one — measured,
    // not guessed: the first version of this moved 0.00% of the frame. The map
    // is two octaves for the same reason, and the remap is what turns the rest
    // of the range into boards.
    float scapeBark = clamp((scapeBarkRaw - 0.5) * 2.4 + 0.5, 0.0, 1.0);
  `
  const tint = /* glsl */`
    diffuseColor.rgb *= 1.0 + scapeSteep * (scapeBark - 0.5) * ${f(BARK_TINT)};
    roughnessFactor   = clamp(roughnessFactor + scapeSteep * (0.5 - scapeBark) * 0.4, 0.05, 1.0);
  `

  // The full path also turns the normal: the fine soil map read on both planes
  // at a quarter of its tile, its tangent laid on the face's own run and up.
  // Let go with the soil's grain, on the same uniform branch, so a frame too
  // wide to resolve it neither fetches it nor shimmers with it.
  const turn = /* glsl */`
    if (scapeGrainKeep > 0.0) {
      float scapePitScale = scapeDetailScale * ${f(PIT_TILE)};
      vec2 scapePit = scapePlanes.x * texture2D(uGroundNormalMap, vec2(vScapeGround.y, scapeUpright) * scapePitScale).xy +
                      scapePlanes.y * texture2D(uGroundNormalMap, vec2(vScapeGround.x, scapeUpright) * scapePitScale).xy;
      scapePit = scapePit * 2.0 - 1.0;
      vec3 scapeAlong = cross(viewMatrix[1].xyz, normal);
      scapeAlong     /= max(length(scapeAlong), 1e-4);

      normal = normalize(normal + (scapePit.x * scapeAlong + scapePit.y * cross(normal, scapeAlong)) *
        scapeSteep * scapeGrainKeep * ${f(PROP_RELIEF)});
    }
  `

  return /* glsl */`
  float scapeSteep = (1.0 - scapeFlat) * uPropGrain;

  if (scapeSteep > 0.001) {${fetch}${relief ? turn : ''}${tint}  }
`
}
