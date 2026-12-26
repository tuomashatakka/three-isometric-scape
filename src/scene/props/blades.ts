import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { ColorRepresentation } from 'three'
import type { SeededRng } from 'threejs-scene'


/**
 * What a stand stamps: a tuft of turf (`landscape/turf.ts`), a clump of barley
 * (`landscape/corn.ts`).
 *
 * Unit tall and about unit wide, so an instance's matrix is its size in metres.
 * A blade is one triangle, wound both ways because it is seen from both, and
 * lit as the ground is (its normal is mostly up): a field is seen as one
 * surface, and a blade lit by its own facing sparkles.
 */

/** Blades in a tuft. */
export const TUFT_BLADES = 10

/** The `uv.y` a blade carries: over a solid part's 0..1 and under a spray's 2, so the sway knows it. */
export const BLADE_MARK = 1.25

/** Half width of a blade at the root, in tuft radii. */
const BLADE_HALF = 0.1

/** The light a blade keeps at the root, where its neighbours hide the sky, and at the tip. */
export const BLADE_LIGHT = { root: 0.42, tip: 1.05 } as const

/** How far a blade's normal leans out of the tuft: enough to round it, too little to sparkle. */
const ROUND = 0.3

const TAU = Math.PI * 2

/** Stalks in a clump of corn. */
export const CLUMP_STALKS = 7

/** An ear of barley, as shares of the clump's height: its length, and its half width across a clump's radius. */
const EAR = { long: 0.17, wide: 0.06 } as const

type Point = readonly [number, number, number]

/** Triangles gathered as flat arrays, every one seen from both sides. */
class Leaves {
  private readonly position: number[] = []
  private readonly normal:   number[] = []
  private readonly color:    number[] = []
  private readonly index:    number[] = []

  /** One triangle: its corners, the way it leans out of the clump, and each corner's colour. */
  add (corners: readonly [Point, Point, Point], out: readonly [number, number], colors: readonly [Point, Point, Point]): void {
    const first = this.position.length / 3

    for (const [ at, corner ] of corners.entries()) {
      this.position.push(...corner)
      this.normal.push(out[0] * ROUND, 1, out[1] * ROUND)
      this.color.push(...colors[at])
    }
    this.index.push(first, first + 1, first + 2, first + 2, first + 1, first)
  }

  build (): BufferGeometry {
    const count     = this.position.length / 3
    const attribute = (values: number[], size: number): BufferAttribute => new BufferAttribute(new Float32Array(values), size)
    const geometry  = new BufferGeometry()
      .setAttribute('position', attribute(this.position, 3))
      .setAttribute('normal', attribute(this.normal, 3))
      .setAttribute('uv', attribute(Array.from({ length: count }, () => [ 0, BLADE_MARK ]).flat(), 2))
      .setAttribute('color', attribute(this.color, 3))

    geometry.setIndex(this.index)
    geometry.normalizeNormals()
    return geometry
  }
}

/** A tuft of {@link TUFT_BLADES} blades, one to a sector so none is a clump on one side. Deterministic in `rng`. */
export function bladeTuft (rng: SeededRng): BufferGeometry {
  const leaves = new Leaves()

  for (let blade = 0; blade < TUFT_BLADES; blade += 1) {
    const out  = (blade + rng.range(0.1, 0.9)) / TUFT_BLADES * TAU
    const face = rng.range(0, TAU)
    const root = Math.sqrt(rng.next()) * 0.7
    const tip  = root + rng.range(0.15, 0.6)
    const tall = rng.range(0.55, 1)
    const tone = rng.range(0.84, 1.16)
    const cx   = Math.cos(out)
    const cz   = Math.sin(out)
    const sx   = Math.cos(face) * BLADE_HALF
    const sz   = Math.sin(face) * BLADE_HALF
    const lit  = (light: number): Point => [ light * tone, light * tone, light * tone ]

    leaves.add(
      [[ cx * root - sx, 0, cz * root - sz ], [ cx * root + sx, 0, cz * root + sz ], [ cx * tip, tall, cz * tip ]],
      [ cx, cz ],
      [ lit(BLADE_LIGHT.root), lit(BLADE_LIGHT.root), lit(BLADE_LIGHT.tip) ],
    )
  }

  return leaves.build()
}

/** The colours a clump of corn is made of. */
export interface CornPaint {
  straw: ColorRepresentation
  ear:   ColorRepresentation
}

/**
 * A clump of {@link CLUMP_STALKS} stalks of barley, unit tall and about unit
 * wide: a tapering stalk, a flag leaf fallen away from it, and a nodding ear.
 * Dark at the foot, where the field closes over it. Deterministic in `rng`.
 */
export function cornClump (rng: SeededRng, paint: CornPaint): BufferGeometry {
  const leaves = new Leaves()
  const mix    = (color: Color, light: number): Point => [ color.r * light, color.g * light, color.b * light ]
  const straw  = new Color(paint.straw)
  const ear    = new Color(paint.ear)

  for (let stalk = 0; stalk < CLUMP_STALKS; stalk += 1) {
    const out        = (stalk + rng.range(0.1, 0.9)) / CLUMP_STALKS * TAU
    const face       = rng.range(0, TAU)
    const root       = Math.sqrt(rng.next()) * 0.85
    const tip        = root + rng.range(-0.05, 0.3)
    const tall       = rng.range(0.66, 0.88)
    const tone       = rng.range(0.82, 1.18)
    const nod        = rng.range(0.15, 0.5)
    const [ cx, cz ] = [ Math.cos(out), Math.sin(out) ]
    const [ sx, sz ] = [ Math.cos(face), Math.sin(face) ]
    const foot       = mix(straw, 0.24 * tone)
    const neck       = mix(straw, 0.8 * tone)
    const grain      = mix(ear, 0.85 * tone)
    const awn        = mix(ear, 1.1 * tone)
    const at         = (r: number, y: number, side = 0): Point => [ cx * r + sx * side, y, cz * r + sz * side ]

    leaves.add([ at(root, 0, -0.035), at(root, 0, 0.035), at(tip, tall) ], [ cx, cz ], [ foot, foot, neck ])

    // The flag leaf, off the upper stalk and over.
    const high = tall * rng.range(0.45, 0.7)
    const join = root + (tip - root) * high / tall

    leaves.add([ at(join, high), at(join, high - 0.07), at(join, high + 0.05, rng.range(0.3, 0.55)) ], [ sx, sz ], [ neck, foot, neck ])

    // The ear: a kite on the end of the stalk, going the way the stalk does.
    const end   = at(tip + nod * 0.35, tall + EAR.long * (1 - nod * 0.6))
    const belly = [ -EAR.wide, EAR.wide ].map(side => at(tip + nod * 0.12, tall + EAR.long * 0.4, side))

    leaves.add([ at(tip, tall), belly[0], belly[1] ], [ cx, cz ], [ neck, grain, grain ])
    leaves.add([ belly[1], belly[0], end ], [ cx, cz ], [ grain, grain, awn ])
  }

  return leaves.build()
}
