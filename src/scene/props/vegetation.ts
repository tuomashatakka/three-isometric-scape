import type { BufferGeometry } from 'three'
import type { SeededRng } from 'threejs-scene'
import { ball, cyl, deg, mergeParts, part } from 'threejs-scene/modules/assets'
import type { NordicPalette } from './palette.ts'
import { tussock } from './tussock.ts'


const TAU = Math.PI * 2


/**
 * Vegetation — the grasses, flowers and dead wood of the scattered roster. What
 * has a leafy crown is in `woodland.ts`.
 *
 * Every builder here is deliberately kept under ten parts: these geometries are
 * stamped hundreds of times through `scatterInstances`, so a part is paid for
 * once in memory but drawn on every instance. The hero props in `buildings.ts`
 * can afford forty; a grass tuft cannot afford five.
 */

/** A dead spruce — bare, grey, and the cheapest silhouette in the scape. */
export function buildDeadSpruce (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  const parts: BufferGeometry[] = []
  const height                  = 3.6

  parts.push(part(cyl(0.05, 0.16, height, 5), {
    at:     [ 0, height / 2, 0 ],
    rotate: [ deg(rng.range(-5, 5)), 0, deg(rng.range(-5, 5)) ],
    color:  palette.deadWood,
    jitter: 0.16,
    rng,
  }))

  for (const [ index, y ] of [ 0.4, 0.55, 0.7, 0.82 ].entries())
    parts.push(part(cyl(0.03, 0.05, 0.85 - index * 0.14, 4), {
      at:     [ 0, height * y, 0 ],
      rotate: [ 0, deg(index * 84), deg(62 - index * 6) ],
      color:  palette.deadWood,
      jitter: 0.18,
      rng,
    }))

  return mergeParts(parts, { grime: 1.4, grimeFloor: 0.5 })
}

/** A cut stump with a mossy top. */
export function buildStump (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  const parts: BufferGeometry[] = []

  parts.push(part(cyl(0.3, 0.38, 0.5, 7), {
    at: [ 0, 0.25, 0 ], color: palette.barkDark, jitter: 0.16, rng,
  }))
  parts.push(part(cyl(0.29, 0.29, 0.07, 7), {
    at: [ 0, 0.52, 0 ], color: palette.woodLight, jitter: 0.12, rng,
  }))
  parts.push(part(ball(0.22, 5), {
    at:     [ 0.1, 0.55, -0.06 ],
    scale:  [ 1, 0.4, 1 ],
    color:  palette.moss,
    jitter: 0.2,
    rng,
  }))

  return mergeParts(parts, { grime: 0.6, grimeFloor: 0.5 })
}

/**
 * A tuft of grass — the densest thing in the scene, and the one that decides
 * whether the ground reads as a lawn or as a field.
 *
 * Five blades (`tussock.ts`), each tapered to a point and carried over: straight
 * spikes read as a hedgehog no matter how many you scatter, because real grass
 * leans and catches light along a curve rather than on one facet.
 */
export function buildGrassTuft (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return tussock(rng, {
    stalks: 5,
    height: [ 0.28, 0.64 ],
    radius: 0.02,
    lean:   [ 0.25, 0.75 ],
    root:   [ 0.09, 0.09 ],
    colors: [ palette.grass, palette.grassDry ],
    mix:    0.42,
    jitter: 0.18,
    grime:  [ 0.6, 0.34 ],
  })
}

/**
 * A tussock of marram — the one plant that holds a dune together.
 *
 * The grass tuft's opposite number, and built as one deliberately: same
 * stalks, every parameter pushed the other way. Marram
 * grows *tall* out of loose sand because it has to keep its head above the sand
 * that keeps burying it, and it grows in tight tussocks rather than in a sward
 * because it spreads by rhizome and not by seed. So the blades are twice the
 * height, half the spread, and much straighter — a dune tussock stands up into
 * the wind that made the dune, where meadow grass lies over in it.
 */
export function buildMarram (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return tussock(rng, {
    stalks: 8,
    height: [ 0.62, 0.98 ],
    radius: 0.016,
    lean:   [ 0.08, 0.32 ],
    root:   [ 0.06, 0.06 ],
    colors: [ palette.marramDry, palette.marram ],
    mix:    0.45,
    jitter: 0.16,

    // Barely grimed, where the grass is grimed hard. A tussock standing in bare
    // sand has nothing to be dirtied by and everything to be lit by — the ground
    // it grows out of is the brightest surface on the island.
    grime: [ 0.3, 0.62 ],
  })
}

/**
 * A tussock of cordgrass — the one plant that holds a saltmarsh together.
 *
 * The third of the three tufts, and built from the same parameters as the
 * other two so that the family reads as a family: the meadow grass lies over,
 * the marram stands up, and this one *spreads*. Cordgrass grows in salt mud by
 * creeping — a rhizome running sideways through ground that is under water
 * several times a month, throwing up short stiff blades as it goes — so the
 * clump is low, wide and dense where the marram is tall, tight and open.
 *
 * Eleven blades rather than the marram's eight, and each of them barely half the
 * height. That is not a detail: a saltmarsh reads as a *surface* rather than as
 * a field of tussocks, and the way to draw a surface out of instanced clumps is
 * to make each clump short and wide enough to close with its neighbours.
 */
export function buildCordgrass (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return tussock(rng, {
    stalks: 11,
    height: [ 0.26, 0.44 ],
    radius: 0.018,
    lean:   [ 0.15, 0.45 ],
    root:   [ 0.18, 0.18 ],
    colors: [ palette.cordgrass, palette.cordgrassDry ],
    mix:    0.3,
    jitter: 0.14,

    // Grimed hardest of the three, and the ground it stands in is why: a tussock
    // on a dune has bare sand under it and a tussock on the saltings has tidal mud
    // under it, which is the darkest ground in the archipelago.
    grime: [ 0.7, 0.3 ],
  })
}

/** A wildflower — a stem and a bright head, read only as a colour speck. */
export function buildWildflower (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  const parts: BufferGeometry[] = []

  parts.push(part(cyl(0.015, 0.02, 0.4, 4), {
    at: [ 0, 0.2, 0 ], color: palette.grass, jitter: 0.16, rng,
  }))
  parts.push(part(ball(0.07, 5), {
    at:     [ 0, 0.4, 0 ],
    scale:  [ 1, 0.6, 1 ],
    color:  rng.pick([ palette.hay, palette.rye, palette.heather ]),
    jitter: 0.16,
    rng,
  }))

  return mergeParts(parts, { grime: 0.3, grimeFloor: 0.55 })
}

/** Lakeside reeds — tall stems, each under its plume. */
export function buildReeds (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return tussock(rng, {
    stalks: 6,
    height: [ 0.9, 1.4 ],
    radius: 0.016,
    lean:   [ 0.04, 0.2 ],
    root:   [ 0.18, 0.18 ],
    colors: [ palette.grassDry, palette.grass ],
    mix:    0.2,
    jitter: 0.18,
    ear:    { length: 0.24, radius: 0.034, color: palette.hayDark },
    grime:  [ 0.5, 0.55 ],
  })
}

/**
 * A lily pad cluster — flat discs that sit on the waterline.
 *
 * Laid out on a ring rather than jittered inside a box. Random offsets in a
 * square let two discs land on top of each other, and coplanar discs at the
 * same height z-fight into a flickering mess; a ring whose chord exceeds the
 * widest pad pair cannot overlap at all, and a few millimetres of stagger
 * settles the depth order for good.
 */
export function buildLilyPads (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  const parts: BufferGeometry[] = []
  const pads                    = 3
  const ring                    = 0.46
  const start                   = rng.range(0, TAU)

  for (let pad = 0; pad < pads; pad += 1) {
    const radius = 0.3 + rng.range(0, 0.055)
    const angle  = start + pad / pads * TAU + rng.range(-0.09, 0.09)

    parts.push(part(cyl(radius, radius * 0.94, 0.03, 9), {
      at:     [ Math.cos(angle) * ring, 0.018 + pad * 0.009, Math.sin(angle) * ring ],
      rotate: [ 0, rng.range(0, TAU), 0 ],
      color:  pad % 2 === 0 ? palette.moss : palette.grass,
      jitter: 0.12,
      rng,
    }))
  }

  return mergeParts(parts)
}

/** A short run of standing corn — a drill of stalks under nodding ears, stamped along the plough rows. */
export function buildCropRow (rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return tussock(rng, {
    stalks:  8,
    height:  [ 0.62, 0.84 ],
    radius:  0.018,
    lean:    [ 0.1, 0.38 ],
    root:    [ 0.7, 0.09 ],
    drilled: true,
    colors:  [ palette.hay, palette.grassDry ],
    mix:     0.35,
    jitter:  0.16,
    ear:     { length: 0.18, radius: 0.036, color: palette.rye },
    grime:   [ 0.6, 0.42 ],
  })
}
