import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import type { ColorRepresentation } from 'three'
import type { SeededRng } from 'threejs-scene'


/**
 * One bole, foot to tip: every trunk a crown stands on.
 *
 * Trunks were one or two straight cylinders, so a pine was a brown pipe with an
 * orange pipe on it and a ruled line where they met. A bole here is rings up a
 * bent axis, flared at the root, its colour running from the foot's bark to the
 * tip's over a stretch and patched on the way, because plates shed unevenly.
 */
export interface Trunk {
  height: number

  /** Radius at the foot, over the flare, and at the tip, metres. */
  foot: number
  tip:  number

  /** Metres the axis leaves the plumb line by, at most. */
  bend: number

  sides: number
  rings: number

  /** The bark at the foot, and what it has turned to at the tip. */
  colors: readonly [foot: ColorRepresentation, tip: ColorRepresentation]

  /** Shares of the height the bark turns over. */
  turn: readonly [from: number, to: number]
}

const TAU = Math.PI * 2

/** How much wider than its foot a bole is where it meets the ground, and the share of its height that takes to go. */
const FLARE      = 0.55
const FLARE_RISE = 0.07

/**
 * `uv.y` a bole starts at, falling a unit a metre up it. Under a solid part's
 * 0..1, so the foliage program knows bark from leaf (`spray.ts`) and draws its
 * plates in metres.
 */
export const BARK_BASE = -1

/** How far a patch of bark strays from the ring's own colour, and either side of one brightness. */
const PATCH  = 0.5
const JITTER = 0.16

const ease = (t: number): number => {
  const held = Math.min(1, Math.max(0, t))

  return held * held * (3 - 2 * held)
}

/** A triangle soup with position, normal, uv and colour, what `part()` makes, so it merges with the crown. */
export function trunk (rng: SeededRng, spec: Trunk): BufferGeometry {
  const { height, foot, tip, bend, sides, rings, colors, turn } = spec
  const heading                                                 = rng.range(0, TAU)
  const [ bark, bare ]                                          = colors.map(color => new Color(color))
  const at: Vector3[][]                                         = []
  const out: Vector3[][]                                        = []
  const tone: Color[][]                                         = []

  for (let ring = 0; ring <= rings; ring += 1) {
    const rise   = (ring / rings) ** 1.25
    const lean   = Math.sin(rise * Math.PI * 1.3) * bend
    const radius = foot + (tip - foot) * rise + foot * FLARE * Math.max(0, 1 - rise / FLARE_RISE) ** 2

    at.push([])
    out.push([])
    tone.push([])
    for (let side = 0; side < sides; side += 1) {
      const angle  = (side + ring * 0.5) / sides * TAU
      const normal = new Vector3(Math.cos(angle), 0, Math.sin(angle))
      const turned = ease((rise - turn[0]) / Math.max(1e-3, turn[1] - turn[0]) + rng.range(-PATCH, PATCH))

      out[ring].push(normal)
      at[ring].push(new Vector3(Math.cos(heading) * lean, rise * height, Math.sin(heading) * lean)
        .addScaledVector(normal, radius * rng.range(0.93, 1.07)))
      tone[ring].push(bark.clone().lerp(bare, turned)
        .multiplyScalar(1 + rng.range(-JITTER, JITTER)))
    }
  }

  const count    = sides * rings * 6
  const position = new Float32Array(count * 3)
  const normal   = new Float32Array(count * 3)
  const uv       = new Float32Array(count * 2)
  const color    = new Float32Array(count * 3)
  let slot       = 0

  for (let ring = 0; ring < rings; ring += 1)
    for (let side = 0; side < sides; side += 1)
      for (const [ up, over ] of [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 0, 1 ], [ 1, 0 ], [ 1, 1 ]] as const) {
        const around = (side + over) % sides

        at[ring + up][around].toArray(position, slot * 3)
        out[ring + up][around].toArray(normal, slot * 3)
        tone[ring + up][around].toArray(color, slot * 3)
        uv.set([ (side + over) / sides, BARK_BASE - at[ring + up][around].y ], slot * 2)
        slot += 1
      }

  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2))
    .setAttribute('color', new BufferAttribute(color, 3))
}
