import { BufferAttribute, BufferGeometry } from 'three'
import type { SeededRng } from 'threejs-scene'


/**
 * One tuft of turf, the shape the standing grass (`landscape/turf.ts`) stamps.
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

/** A tuft of {@link TUFT_BLADES} blades, one to a sector so none is a clump on one side. Deterministic in `rng`. */
export function bladeTuft (rng: SeededRng): BufferGeometry {
  const position: number[] = []
  const normal: number[]   = []
  const color: number[]    = []
  const uv: number[]       = []
  const index: number[]    = []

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

    position.push(cx * root - sx, 0, cz * root - sz, cx * root + sx, 0, cz * root + sz, cx * tip, tall, cz * tip)

    for (const light of [ BLADE_LIGHT.root, BLADE_LIGHT.root, BLADE_LIGHT.tip ]) {
      normal.push(cx * ROUND, 1, cz * ROUND)
      color.push(light * tone, light * tone, light * tone)
      uv.push(0, BLADE_MARK)
    }

    const first = blade * 3

    index.push(first, first + 1, first + 2, first + 2, first + 1, first)
  }

  const attribute = (values: number[], size: number): BufferAttribute => new BufferAttribute(new Float32Array(values), size)
  const geometry  = new BufferGeometry()
    .setAttribute('position', attribute(position, 3))
    .setAttribute('normal', attribute(normal, 3))
    .setAttribute('uv', attribute(uv, 2))
    .setAttribute('color', attribute(color, 3))

  geometry.setIndex(index)
  geometry.normalizeNormals()

  return geometry
}
