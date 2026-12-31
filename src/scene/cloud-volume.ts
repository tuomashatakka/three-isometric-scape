/**
 * A cloud as a body: how tall it stands over its base, what of it an eye's ray
 * and the sun's ray cross, and how much light gets through.
 *
 * The deck was a sheet with a drawing of a cloud on it. Its height was three
 * numbers that never met: 1400 m a unit for the sun's march and the shadow, 160
 * for the facets' slope, and none at all for the eye, which saw every cloud as
 * a flat cut-out lying on the sea. A cumulus is a flat grey base with a white
 * heap on it, and from a slant the heap is what shows: its crown leans up the
 * frame, its near flank falls away in shade to the base, and it hides whatever
 * stands behind it. So there is one height ({@link cloudTall}), and three rays
 * through it: the eye's ({@link eyeHit}), the sun's from where the eye landed
 * ({@link sunwardDepth}), and the vertical column a shadow is.
 *
 * A dense droplet cloud takes the beam out by Beer–Lambert, but it scatters
 * most of it on rather than absorbing it, so the light deep in a shaded flank
 * is the light of several scatterings, not none (Wrenninge's octaves: each
 * order a weaker, softer copy of the first).
 */

/** Metres the tallest crown stands over the base: a cumulus is about half as tall as its cell is wide. */
export const CLOUD_TALL = 150

/** The heap over the cut at which a crown is as tall as it gets. */
export const CROWN_OVER = 0.55

/**
 * How tall the cloud stands over its base, in metres, where its heap is `over`
 * above the cut: a dome, steep at the edge and round on top.
 */
export function cloudTall (over: number): number {
  const x = Math.min(1, Math.max(0, over / CROWN_OVER))

  return CLOUD_TALL * x * (2 - x)
}

/** Slices the eye's ray is asked in, crown to base. */
export const EYE_STEPS = 6

/**
 * Where a ray coming down through the slab first meets the cloud, as metres over
 * the base, and how far under a top it gets. `tallAt(height)` is the cloud's top
 * where the ray is at that height. The crossing is interpolated between the two
 * slices it falls in; a ray that never gets under a top has a `deep` of 0. The
 * glsl's twin.
 */
type EyeHitReturnType = { height: number, deep: number }

export function eyeHit (tallAt: (height: number) => number): EyeHitReturnType {
  let height = 0
  let deep   = 0
  let before = tallAt(CLOUD_TALL) - CLOUD_TALL

  for (let i = 1; i <= EYE_STEPS; i += 1) {
    const at    = CLOUD_TALL * (1 - i / EYE_STEPS)
    const under = tallAt(at) - at

    if (under > 0 && deep <= 0)
      height = at + CLOUD_TALL / EYE_STEPS * under / Math.max(under - before, 1e-3)
    deep   = Math.max(deep, under)
    before = under
  }

  return { height, deep }
}

/** Where the sun's ray is asked, in metres along its bearing: the next turret, and the next heap. */
export const MARCH_STEPS = [ 45, 130 ] as const

/**
 * Extinction in a cumulus, per metre: a visibility of some sixty metres inside
 * one (Koschmieder, 3.9 / 60 m), at the droplet size fair-weather cumulus carry.
 */
export const CLOUD_EXTINCTION = 0.065

/**
 * Metres in from a cloud's edge its droplets take to reach full density: dry
 * air is mixed in at the edge of a cumulus, so its outline is thin.
 */
export const EDGE_DEPTH = 32

/**
 * Metres of full-density cloud a body `deep` metres thick is worth, its outer
 * {@link EDGE_DEPTH} thinning linearly to nothing.
 */
export function bodyDepth (deep: number): number {
  const edge = Math.min(Math.max(0, deep), EDGE_DEPTH)

  return edge * edge / (2 * EDGE_DEPTH) + Math.max(0, deep - EDGE_DEPTH)
}

/** What a body of optical depth `tau` hides of what is behind it, 0..1. Clouds and smoke both. */
export function opticalCover (tau: number): number {
  return 1 - Math.exp(-Math.max(0, tau))
}

/** How much of a cloud the eye cannot see through, 0..1, once its ray is `deep` metres under a top. */
export function cloudOpacity (deep: number): number {
  return opticalCover(CLOUD_EXTINCTION * bodyDepth(deep))
}

/** The flattest the sun's bearing is taken at: a sun on the horizon still marches a finite path. */
const COS_FLOOR = 0.2

/** The scattering octaves: each order keeps half the last's energy and sees half its optical depth. */
const OCTAVES    = [ 1, 0.5, 0.25 ] as const
const OCTAVE_SUM = OCTAVES.reduce((sum, b) => sum + b, 0)

/**
 * The share of the key that reaches a top through the cloud toward the sun,
 * 0..1, for an optical depth `tau`: the octave sum, normalised so a clear path
 * is whole. Never below the third octave's soft tail — a shaded flank is grey.
 */
export function multiScatter (tau: number): number {
  return OCTAVES.reduce((sum, b) => sum + b * Math.exp(-b * tau), 0) / OCTAVE_SUM
}

/** The share of light a droplet sends forward: its asymmetry, for a cumulus in sunlight. */
export const FORWARD = 0.85

/**
 * The share of the sun that comes out underneath a cloud of optical depth
 * `tau`, 0..1: the two-stream answer for a cloud that absorbs nothing. A
 * photon is turned back only after some `1 / (1 - g)` scatterings, so a cloud
 * ten times too thick to see through still lets a third of the day down. It
 * was {@link multiScatter}, which is the light on a shaded *flank*; read as a
 * shadow it put every core at zero.
 */
export function diffusePass (tau: number): number {
  return 1 / (1 + 0.75 * (1 - FORWARD) * Math.max(0, tau))
}

/**
 * The optical depth toward the sun from a point `height` metres over the base,
 * given how tall the cloud is where the march asks (`tops`, metres, one per
 * `MARCH_STEPS`) and the sun's elevation as its sine. The glsl's twin.
 */
export function sunwardDepth (height: number, tops: readonly number[], sunSine: number): number {
  const cos = Math.max(COS_FLOOR, Math.sqrt(Math.max(0, 1 - sunSine * sunSine)))
  const tan = Math.max(0, sunSine) / cos
  let tau    = 0
  let before = 0

  MARCH_STEPS.forEach((d, i) => {
    tau   += Math.min(1, Math.max(0, (tops[i] - height - d * tan) / EDGE_DEPTH)) * (d - before) / cos
    before = d
  })

  return tau * CLOUD_EXTINCTION
}

const f = (n: number): string => n.toFixed(4)

/**
 * What every reader of a cloud's body shares: `scapeCloudTall(over)`, its height
 * over the base, and `scapeCloudPass(tau)`, the share of the beam an optical
 * depth lets through to a flank (the deck's), and `scapeCloudDiffuse(tau)`, the
 * share that comes out under it (the shadow on the ground, `cloud-shadow.ts`).
 */
export const CLOUD_BODY_GLSL = /* glsl */`
  float scapeCloudTall (float over) {
    float x = clamp(over * ${f(1 / CROWN_OVER)}, 0.0, 1.0);
    return ${f(CLOUD_TALL)} * x * (2.0 - x);
  }

  float scapeCloudDiffuse (float tau) {
    return 1.0 / (1.0 + ${f(0.75 * (1 - FORWARD))} * tau);
  }

  float scapeCloudPass (float tau) {
    return (${OCTAVES.map(b => `${f(b)} * exp(-${f(b)} * tau)`).join(' + ')}) / ${f(OCTAVE_SUM)};
  }
`

/** The optical depth of the vertical column over a point whose heap stands `over` above the cut. */
export function columnDepth (over: number): number {
  return CLOUD_EXTINCTION * cloudTall(over)
}

/** The two asks of the sun's ray, unrolled: one heap a step. */
const SUNWARD_READS = MARCH_STEPS.map((d, i) => /* glsl */`
      tall = scapeCloudTall(scapeCloudHeap(at + bearing * ${f(d)}));
      tau += clamp((tall - height - ${f(d)} * tanE) / ${f(EDGE_DEPTH)}, 0.0, 1.0) * ${f(d - (i === 0 ? 0 : MARCH_STEPS[i - 1]))};`).join('')

/**
 * The deck's two rays. `scapeCloudOpacity(deep)` is {@link cloudOpacity};
 * `scapeCloudSunward(at, height, sun, bearing)` the multiply-scattered share of
 * the key that reaches a point `height` metres over the base at `at`, `sun` the
 * normalised direction to it and `bearing` its unit bearing on the level. Needs
 * `CLOUD_SHADOW_GLSL`.
 */
export const CLOUD_VOLUME_GLSL = /* glsl */`
  float scapeCloudOpacity (float deep) {
    float edge = clamp(deep, 0.0, ${f(EDGE_DEPTH)});
    return 1.0 - exp(-${f(CLOUD_EXTINCTION)} * (edge * edge / ${f(2 * EDGE_DEPTH)} + max(deep - ${f(EDGE_DEPTH)}, 0.0)));
  }

  float scapeCloudSunward (vec2 at, float height, vec3 sun, vec2 bearing) {
    float cosE = max(${f(COS_FLOOR)}, length(sun.xz));
    float tanE = max(sun.y, 0.0) / cosE;
    float tau  = 0.0;
    float tall;${SUNWARD_READS}
    return scapeCloudPass(tau * ${f(CLOUD_EXTINCTION)} / cosE);
  }
`
