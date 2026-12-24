/**
 * A cloud's own shadow: sunlight marched through the deck toward the sun.
 *
 * The deck was a height field lit facet by facet (a wrapped lambert on the
 * top's slope), so every turret caught the sun whatever stood between it and
 * the sun: from the archipelago frame a cumulus field read as cotton decals laid
 * on the sea, each tuft lit alike, and at a low sun no cloud shaded its
 * neighbour. A cumulus is a volume. The light that reaches a top has come
 * through whatever of the field rises above the ray toward the sun, and a dense
 * droplet cloud takes it out by Beer–Lambert — but it scatters most of it on
 * rather than absorbing it, so the light deep in a shaded flank is the light of
 * several scatterings, not none (Wrenninge's octaves: each scattering order
 * a weaker, softer copy of the first).
 *
 * The march is three reads of the heaped field the deck already reads, at
 * growing steps toward the sun's bearing: where the field's top stands above
 * the climbing ray, the ray is in cloud for that stretch. It reads the heap,
 * billows and all, not the raw field: in the wide frame the raw field is the
 * analytic bank alone, kilometres smooth, and a march over it found no
 * neighbour to shade.
 */

/**
 * Metres a whole unit of the heaped field above the cut stands: a cumulus is
 * about as tall as it is wide, and the heap rises a few tenths over the cut
 * across a cell of a few hundred metres. The facet relief the tops are shaded
 * by (`TOP_RELIEF` in clouds.ts) is a slope for the light, not this height.
 */
export const VOLUME_RELIEF = 1400

/** Where the march reads, in metres along the sun's bearing: a turret, a cell, the next cloud. */
export const MARCH_STEPS = [ 50, 140, 300 ] as const

/**
 * Extinction in a cumulus, per metre: a visibility of some sixty metres inside
 * one (Koschmieder, 3.9 / 60 m), at the droplet size fair-weather cumulus carry.
 */
export const CLOUD_EXTINCTION = 0.065

/**
 * Metres in from a cloud's edge its droplets take to reach full density: dry
 * air is mixed in at the edge of a cumulus, so the outer hundred metres or so
 * are thin. It was a 20 m step for the march and a cut alpha for the eye, and
 * both printed as flat grey plates with a hard outline inside the white.
 */
export const EDGE_DEPTH = 170

/**
 * Metres of full-density cloud a column `deep` metres thick is worth, its outer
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

/** How much of a cloud whose heap stands `over` above the cut the eye cannot see through, 0..1. */
export function cloudOpacity (over: number): number {
  return opticalCover(CLOUD_EXTINCTION * bodyDepth(VOLUME_RELIEF * over))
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

/**
 * The optical depth toward the sun from a top `top` metres up, given the tops
 * the march reads (`tops`, metres, one per `MARCH_STEPS`) and the sun's
 * elevation as its sine. The glsl's twin.
 */
export function sunwardDepth (top: number, tops: readonly number[], sunSine: number): number {
  const cos = Math.max(COS_FLOOR, Math.sqrt(Math.max(0, 1 - sunSine * sunSine)))
  const tan = Math.max(0, sunSine) / cos
  let tau    = 0
  let before = 0
  MARCH_STEPS.forEach((d, i) => {
    const ray = top + d * tan
    const occ = Math.min(1, Math.max(0, (tops[i] - ray) / EDGE_DEPTH))
    tau      += occ * (d - before) / cos
    before    = d
  })
  return tau * CLOUD_EXTINCTION
}

const f = (n: number): string => n.toFixed(4)

/**
 * The glsl twin of {@link multiScatter}: `scapeCloudPass(tau)`, the share of
 * the beam a column of optical depth `tau` lets through, scatterings and all.
 * One function for both readers of the column — the top's light toward the sun
 * here, and the shadow the column throws on the ground (`cloud-shadow.ts`).
 */
export const CLOUD_PASS_GLSL = /* glsl */`
  float scapeCloudPass (float tau) {
    return (${OCTAVES.map(b => `${f(b)} * exp(-${f(b)} * tau)`).join(' + ')}) / ${f(OCTAVE_SUM)};
  }
`

/**
 * The optical depth of the vertical column over a point whose heap stands
 * `over` above the cut, per unit of slant (the shadow divides by the sun's sine).
 */
export function columnDepth (over: number): number {
  return CLOUD_EXTINCTION * VOLUME_RELIEF * Math.max(0, over)
}

/**
 * The glsl: `scapeCloudSunward(at, heap, sun)` returns the multiply-scattered
 * share of the key at the top over `at` (heaped field `heap`), `sun` the
 * normalised direction to the key. Needs `CLOUD_SHADOW_GLSL` (which carries `CLOUD_PASS_GLSL`) and `CLOUD_CUT`.
 */
export function cloudVolumeGlsl (cut: number): string {
  const reads = MARCH_STEPS.map((d, i) => /* glsl */`
      {
        float ray = top + ${f(d)} * tanE;
        float tall = ${f(VOLUME_RELIEF)} * max(scapeCloudHeap(at + bearing * ${f(d)}).x - ${f(cut)}, 0.0);
        tau += clamp((tall - ray) / ${f(EDGE_DEPTH)}, 0.0, 1.0) * ${f(d - (i === 0 ? 0 : MARCH_STEPS[i - 1]))};
      }`).join('')

  return /* glsl */`
    float scapeCloudOpacity (float heap) {
      float deep = ${f(VOLUME_RELIEF)} * max(heap - ${f(cut)}, 0.0);
      float edge = min(deep, ${f(EDGE_DEPTH)});
      return 1.0 - exp(-${f(CLOUD_EXTINCTION)} * (edge * edge / ${f(2 * EDGE_DEPTH)} + deep - edge));
    }

    float scapeCloudSunward (vec2 at, float heap, vec3 sun) {
      float cosE   = max(${f(COS_FLOOR)}, length(sun.xz));
      float tanE   = max(sun.y, 0.0) / cosE;
      vec2 bearing = sun.xz / max(length(sun.xz), 1e-4);
      float top    = ${f(VOLUME_RELIEF)} * max(heap - ${f(cut)}, 0.0);
      float tau    = 0.0;
      ${reads}
      return scapeCloudPass(tau * ${f(CLOUD_EXTINCTION)} / cosE);
    }
  `
}
