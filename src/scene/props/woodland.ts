import { OctahedronGeometry, Vector3 } from 'three'
import type { BufferGeometry, ColorRepresentation } from 'three'
import type { SeededRng } from 'threejs-scene'
import { ball, box, cone, cyl, deg, hedron, mergeParts, part } from 'threejs-scene/modules/assets'
import { caster, crownCaster, withCasters } from './casters.ts'
import type { NordicPalette } from './palette.ts'
import { sprays } from './spray.ts'
import type { Spray, SprayKind } from './spray.ts'
import { trunk } from './trunk.ts'


/**
 * The woody half of what grows: conifers, birch, juniper and heather.
 *
 * Two crowns cover all of them. A **whorled** crown is an axis with tiers of
 * boughs round it (spruce, sapling); a **massed** one is a few rounded masses
 * shingled with sprays (pine, birch, juniper, heather). Each stands over a dark
 * solid core, which is the shade between its sprays.
 *
 * Every builder takes a {@link Form}. `far` is the same plant in a quarter of
 * the sprays, each wider, for the frames where a tree is a few pixels tall; the
 * scatter swaps one for the other by size on screen (`scatter-lod.ts`).
 */

const TAU = Math.PI * 2
const UP  = new Vector3(0, 1, 0)

export type Form = 'near' | 'far'

/** The share of a mass's sprays the far form keeps, and how much wider each is to cover the same ground. */
const FAR_SHARE = 0.18
const FAR_WIDEN = 2

type Colors = readonly [inner: ColorRepresentation, outer: ColorRepresentation]

interface Whorled {
  height: number

  /** Height of the lowest boughs, metres. */
  foot: number

  /** Reach of the lowest boughs, metres. */
  reach:  number
  whorls: number
  boughs: number
  colors: Colors
  core:   ColorRepresentation
}

/** Boughs in whorls up an axis, long and hanging at the foot, short and lifted at the top. */
function whorled (rng: SeededRng, spec: Whorled, form: Form): BufferGeometry[] {
  const far           = form === 'far'
  const whorls        = far ? Math.ceil(spec.whorls * 0.33) : spec.whorls
  const boughs        = far ? Math.ceil(spec.boughs / 2) : spec.boughs
  const span          = spec.height - spec.foot
  const list: Spray[] = []

  for (let whorl = 0; whorl < whorls; whorl += 1) {
    const rise   = whorl / whorls
    const length = spec.reach * (1 - rise) ** 0.8 + 0.12
    const count  = Math.max(3, Math.round(boughs * (1 - rise * 0.5)))
    const turn   = rng.range(0, TAU)

    for (let bough = 0; bough < count; bough += 1) {
      const angle = turn + (bough + rng.range(-0.28, 0.28)) / count * TAU
      const run   = length * rng.range(0.62, 1.2)
      const lift  = -0.42 + rise * 0.42 + rng.range(-0.08, 0.08)

      list.push({
        root:   new Vector3(0, spec.foot + span * (rise + rng.range(-0.38, 0.38) / whorls) * 0.95 + 0.12, 0),
        grow:   new Vector3(Math.cos(angle), lift, Math.sin(angle)),
        face:   UP,
        length: run,
        width:  Math.min(run * 0.66, TAU * run / count * 0.85) * (far ? 1.6 : 1),
        droop:  rng.range(0.1, 0.34) * (1 - rise),
        color:  spec.colors[rng.next() < 0.4 ? 0 : 1],
        depth:  0.3,
      })
    }
  }

  // The leader: three narrow sprays stood up round the tip.
  for (let index = 0; index < 3; index += 1) {
    const angle = index / 3 * TAU

    list.push({
      root:   new Vector3(0, spec.height - 0.34, 0),
      grow:   new Vector3(Math.cos(angle) * 0.2, 1, Math.sin(angle) * 0.2),
      face:   new Vector3(Math.cos(angle), 0.2, Math.sin(angle)),
      length: 0.42,
      width:  0.2,
      droop:  0,
      color:  spec.colors[1],
      depth:  0.7,
    })
  }

  return [
    part(cone(spec.reach * (far ? 0.26 : 0.11), span * 0.94, far ? 5 : 7), {
      at: [ 0, spec.foot + span * 0.47, 0 ], color: spec.core, jitter: 0.1, rng,
    }),
    sprays(rng, 'needle', list, at => new Vector3(at.x, spec.reach * 0.45, at.z)),
  ]
}

interface Mass {
  at:     readonly [number, number, number]
  radius: number

  /** Height over width. */
  squash: number
}

interface Massed {
  kind:   SprayKind
  masses: readonly Mass[]

  /** Sprays on each square metre of a mass's upper surface. */
  density: number

  /** One spray's length, metres. */
  spray: number

  /** The way sprays run over the surface: 1 up toward the crown, −1 hanging. */
  climb: number

  /** How far they stand off it. */
  flare:  number
  colors: Colors

  /** The shade in its middle. Absent on what sheds. */
  core?: ColorRepresentation
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5))

/** Rounded masses shingled with sprays. The lowest fifth of each is left bare: no camera here sees it. */
function massed (rng: SeededRng, spec: Massed, form: Form): BufferGeometry[] {
  const far                     = form === 'far'
  const widen                   = far ? FAR_WIDEN : 1
  const parts: BufferGeometry[] = []

  for (const mass of spec.masses) {
    const centre        = new Vector3(...mass.at)
    const area          = 2 * TAU * mass.radius ** 2 * 0.8
    const count         = Math.max(4, Math.round(area * spec.density * (far ? FAR_SHARE : 1)))
    const list: Spray[] = []

    for (let index = 0; index < count; index += 1) {
      const y     = 1 - 1.6 * (index + 0.5) / count
      const angle = index * GOLDEN + rng.range(-0.3, 0.3)
      const ring  = Math.sqrt(1 - y * y)
      const out   = new Vector3(ring * Math.cos(angle), y, ring * Math.sin(angle))
      const over  = UP.clone().addScaledVector(out, -y)
        .multiplyScalar(spec.climb)
      const aside = new Vector3(rng.range(-0.5, 0.5), 0, rng.range(-0.5, 0.5))
      const grow  = over.add(aside).addScaledVector(out, spec.flare)
        .normalize()
      const length = spec.spray * widen * rng.range(0.75, 1.25)

      list.push({
        root: centre.clone()
          .add(out.clone().multiply(new Vector3(1, mass.squash, 1))
            .multiplyScalar(mass.radius * rng.range(0.78, 1)))
          .addScaledVector(grow, -length * 0.4),
        grow,
        face:  out,
        length,
        width: length * 0.85,
        droop: spec.climb < 0 ? 0.15 : 0,
        color: spec.colors[rng.next() < 0.45 ? 0 : 1],
        depth: 0.45,
      })
    }

    // A broadleaf crown has no solid heart: it would stand there green all winter.
    if (spec.core)
      parts.push(part(far ? new OctahedronGeometry(mass.radius * 0.68) : hedron(mass.radius * 0.56, 0), {
        at: [ ...mass.at ], scale: [ 1, mass.squash, 1 ], color: spec.core, jitter: 0.1, rng,
      }))
    parts.push(sprays(rng, spec.kind, list, at => at.clone().sub(centre)))
  }

  return parts
}

/** Norway spruce (kuusi) — the tree that makes the ridge line read as Nordic. */
export function buildSpruce (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  return withCasters(mergeParts([
    trunk(rng, {
      height: 2.2,
      foot:   0.15,
      tip:    0.05,
      bend:   0.03,
      sides:  form === 'far' ? 3 : 6,
      rings:  form === 'far' ? 1 : 3,
      colors: [ palette.bark, palette.barkDark ],
      turn:   [ 0.2, 1 ],
    }),
    ...whorled(rng, {
      height: 4.6,
      foot:   0.55,
      reach:  1.02,
      whorls: 15,
      boughs: 9,
      colors: [ palette.spruce, palette.spruceLight ],
      core:   palette.spruceCore,
    }, form),
  ], { grime: 2, grimeFloor: 0.6 }), crownCaster({ foot: 0.35, top: 4.8, radius: 1.15, leaf: 0.95 }))
}

/** Scots pine (mänty) — bare red trunk, canopy held high and flat. */
export function buildPine (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  const height = 5.2
  const limbs  = [
    { angle: rng.range(0, 1), y: 3.5, reach: 0.72, radius: 0.74 },
    { angle: rng.range(2, 3), y: 3.9, reach: 0.66, radius: 0.8 },
    { angle: rng.range(4, 5), y: 4.25, reach: 0.52, radius: 0.74 },
  ]

  return withCasters(mergeParts([
    // Grey plates on the butt, shed toward the crown to the bare orange.
    trunk(rng, {
      height: height * 0.88,
      foot:   0.17,
      tip:    0.06,
      bend:   0.13,
      sides:  form === 'far' ? 4 : 8,
      rings:  form === 'far' ? 3 : 9,
      colors: [ palette.bark, palette.pineBark ],
      turn:   [ 0.42, 0.95 ],
    }),
    ...form === 'far'
      ? []
      : limbs.map(({ angle, y, reach }) => part(cyl(0.03, 0.05, reach * 1.2, 4), {
        at:     [ Math.cos(angle) * reach / 2, y - 0.24, Math.sin(angle) * reach / 2 ],
        rotate: [ 0, -angle, deg(-62) ],
        color:  palette.barkDark,
        jitter: 0.12,
        rng,
      })),
    ...massed(rng, {
      kind:   'tuft',
      masses: [
        ...limbs.map(({ angle, y, reach, radius }) => ({
          at: [ Math.cos(angle) * reach, y, Math.sin(angle) * reach ] as const, radius, squash: 0.55,
        })),
        { at: [ 0, height * 0.9, 0 ], radius: 0.82, squash: 0.62 },
      ],
      density: 10,
      spray:   0.54,
      climb:   0.7,
      flare:   0.55,
      colors:  [ palette.pine, palette.spruce ],
      core:    palette.leafCore,
    }, form),
  ], { grime: 1.8, grimeFloor: 0.5 }), [
    ...crownCaster({ foot: height * 0.55, top: height * 1.03, radius: 1.3, round: true, leaf: 0.6 }),
    ...caster([ 0, 0.1, 0 ], [ 0, height * 0.8, 0 ], 0.16),
  ])
}

/** Silver birch (koivu) — pale bark, dark scars, loose hanging canopy. */
export function buildBirch (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  const height = 4

  return withCasters(mergeParts([
    // Black and fissured at the foot, white above it.
    trunk(rng, {
      height: height * 0.85,
      foot:   0.115,
      tip:    0.04,
      bend:   0.1,
      sides:  form === 'far' ? 3 : 7,
      rings:  form === 'far' ? 2 : 7,
      colors: [ palette.birchScar, palette.birchBark ],
      turn:   [ -0.08, 0.12 ],
    }),
    ...form === 'far'
      ? []
      : [ 0.4, 2.3, 4.1, 5.4 ].map((angle, index) => part(cyl(0.012, 0.028, 1.1, 3), {
        at:     [ Math.cos(angle) * 0.34, height * (0.56 + index * 0.06), Math.sin(angle) * 0.34 ],
        rotate: [ 0, -angle, deg(-38) ],
        color:  palette.birchScar,
        jitter: 0.1,
        rng,
      })),
    ...form === 'far'
      ? []
      : [ 0.14, 0.26, 0.36, 0.45 ].map(y => part(box(0.17, 0.05, 0.12), {
        at: [ 0, height * y, 0 ], rotate: [ 0, deg(rng.range(0, 180)), 0 ], color: palette.birchScar, jitter: 0.1, rng,
      })),
    ...massed(rng, {
      kind:   'leaf',
      masses: [
        { at: [ 0, height * 0.76, 0 ], radius: 0.9, squash: 1.05 },
        { at: [ 0.42, height * 0.62, 0.2 ], radius: 0.66, squash: 0.9 },
        { at: [ -0.38, height * 0.64, -0.24 ], radius: 0.62, squash: 0.95 },
      ],
      density: 9,
      spray:   0.58,
      climb:   -0.8,
      flare:   0.35,
      colors:  [ palette.birchLeaf, palette.grass ],
    }, form),
  ], { grime: 1.5, grimeFloor: 0.55 }), [
    ...crownCaster({ foot: height * 0.45, top: height * 1.02, radius: 1.1, round: true, leaf: 0.55 }),
    ...caster([ 0, 0.1, 0 ], [ 0, height * 0.6, 0 ], 0.11),
  ])
}

/** A knee-high sapling — fills the ground between the big trees. */
export function buildSapling (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  return withCasters(mergeParts([
    part(cyl(0.02, 0.045, 0.6, 5), { at: [ 0, 0.3, 0 ], color: palette.bark, jitter: 0.14, rng }),
    ...whorled(rng, {
      height: 1.6,
      foot:   0.16,
      reach:  0.42,
      whorls: 6,
      boughs: 6,
      colors: [ palette.spruce, palette.spruceLight ],
      core:   palette.spruceCore,
    }, form),
  ], { grime: 0.7, grimeFloor: 0.6 }), crownCaster({ foot: 0.1, top: 1.7, radius: 0.48, leaf: 0.85 }))
}

/**
 * A juniper bush (kataja) — the low, dark evergreen the open heath grows.
 *
 * Built to read as *not a small spruce*: a spreading mound of upright sprays
 * rather than one axis, broader than it is tall, which its test states as a
 * fact. A few frosted berries ride the crown.
 */
export function buildJuniper (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  return mergeParts([
    ...massed(rng, {
      kind:   'tuft',
      masses: [
        { at: [ 0, 0.34, 0 ], radius: 0.36, squash: 0.8 },
        { at: [ 0.36, 0.22, 0.12 ], radius: 0.28, squash: 0.75 },
        { at: [ -0.32, 0.22, -0.16 ], radius: 0.27, squash: 0.75 },
        { at: [ 0.08, 0.2, -0.32 ], radius: 0.25, squash: 0.75 },
        { at: [ -0.12, 0.2, 0.34 ], radius: 0.25, squash: 0.75 },
      ],
      density: 18,
      spray:   0.36,
      climb:   0.6,
      flare:   0.7,
      colors:  [ palette.spruceDeep, palette.juniper ],
      core:    palette.leafCore,
    }, form),
    part(ball(0.04, 4), {
      at: [ rng.range(-0.12, 0.12), 0.6, rng.range(-0.12, 0.12) ], color: palette.juniperBerry, jitter: 0.2, rng,
    }),
  ], { grime: 0.5, grimeFloor: 0.6 })
}

/** A heather clump — low, purple at the tips, and slightly woody. */
export function buildHeather (rng: SeededRng, palette: NordicPalette, form: Form = 'near'): BufferGeometry {
  const spot = (): number => rng.range(-0.2, 0.2)

  return mergeParts(massed(rng, {
    kind:    'needle',
    masses:  [ 0, 1, 2 ].map(() => ({ at: [ spot(), 0.07, spot() ] as const, radius: rng.range(0.17, 0.24), squash: 0.6 })),
    density: 30,
    spray:   0.2,
    climb:   0.7,
    flare:   0.8,
    colors:  [ palette.moss, palette.heather ],
    core:    palette.leafCore,
  }, form), { grime: 0.25, grimeFloor: 0.6 })
}

// perf: run `bun run assets` for the counts; `far` is about a quarter of `near`. Built
// once a family; the scatter draws `far` under `lod.coarse` pixels.
