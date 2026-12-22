import { CylinderGeometry } from 'three'
import type { BufferGeometry, ColorRepresentation } from 'three'
import type { SeededRng } from 'threejs-scene'
import { deg, mergeParts, part } from 'threejs-scene/modules/assets'


/**
 * Everything that grows as stalks out of one root: the turf's tufts, marram,
 * cordgrass, reeds and the standing corn.
 *
 * They were five copies of one loop, each stalk a closed box folded into a
 * blade (28 triangles, two of its faces never seen) or, for the corn, a
 * four-sided cone 15 cm thick at the foot — a field of orange spikes. A stalk
 * is a three-sided taper that leaves its root upright and lets the wind and its
 * own weight carry the tip over; 15 triangles, so a tuft holds half as many
 * stalks again and still costs less than it did.
 */

type Range = readonly [least: number, most: number]

/** The head a stalk carries: a barley ear, a reed's plume. */
export interface Ear {
  length: number
  radius: number
  color:  ColorRepresentation
}

export interface TussockSpec {
  stalks: number

  /** Metres, root to tip. */
  height: Range

  /** The stalk's radius at the root, metres. It tapers to nothing, or to its ear. */
  radius: number

  /** How far the tip is carried over, as a share of the height. */
  lean: Range

  /** Half extents of the ground the roots stand in, metres: x along a drill, z across it. */
  root: readonly [x: number, z: number]

  /** Roots evenly along x, as a drill sows them, rather than scattered. */
  drilled?: boolean

  /** The first colour, or the second for `mix` of the stalks. */
  colors: readonly [ColorRepresentation, ColorRepresentation]
  mix:    number
  jitter: number
  ear?:   Ear
  grime:  readonly [amount: number, floor: number]
}

/** Lengths a bare blade is bent in. One under an ear takes a length fewer: the ear carries the curve on. */
const STALK_BENDS = 3
const TAU         = Math.PI * 2

/**
 * Carry a stalk's vertices over: the root stays put and upright, and the
 * drift grows with the square of the height, a cantilever under its own load.
 * The tip comes down by what it went out, so a leant stalk keeps its length.
 */
function carry (geometry: BufferGeometry, height: number, lean: number): BufferGeometry {
  const position = geometry.getAttribute('position')

  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index)
    const t = y / height

    position.setX(index, position.getX(index) + lean * height * t * t)
    position.setY(index, y - 0.5 * lean * lean * height * t * t)
  }

  geometry.computeVertexNormals()

  return geometry
}

/** One stalk `height` tall on its root at the origin, its tip carried `lean` of its height along x. */
export function stalk (height: number, radius: number, lean: number, tip = 0): BufferGeometry {
  const bends = tip > 0 ? STALK_BENDS - 1 : STALK_BENDS

  return carry(new CylinderGeometry(tip, radius, height, 3, bends, true).translate(0, height / 2, 0), height, lean)
}

/** The head on that stalk, on the same curve carried past the tip, so it nods the way the stalk leans. */
function earOf (height: number, lean: number, ear: Ear): BufferGeometry {
  const head     = new CylinderGeometry(0, 0, ear.length, 3, 2, true)
  const position = head.getAttribute('position')

  // Two cones foot to foot: the middle ring is the ear's width, its ends points.
  for (let index = 0; index < position.count; index += 1)
    if (Math.abs(position.getY(index)) < ear.length / 4) {
      const angle = index % 4 / 3 * TAU

      position.setX(index, Math.sin(angle) * ear.radius)
      position.setZ(index, Math.cos(angle) * ear.radius)
    }

  return carry(head.translate(0, height + ear.length * 0.4, 0), height, lean)
}

const within = (rng: SeededRng, [ least, most ]: Range): number => rng.range(least, most)

/** A clump of stalks to one spec, merged. Deterministic in `rng`. */
export function tussock (rng: SeededRng, spec: TussockSpec): BufferGeometry {
  const parts: BufferGeometry[] = []
  const [ alongX, acrossZ ]     = spec.root

  for (let index = 0; index < spec.stalks; index += 1) {
    const height = within(rng, spec.height)
    const lean   = within(rng, spec.lean)
    const step   = 2 * alongX / spec.stalks
    const x      = spec.drilled ? -alongX + step * (index + 0.5) + rng.range(-0.3, 0.3) * step : rng.range(-alongX, alongX)
    const place  = {
      at:     [ x, 0, rng.range(-acrossZ, acrossZ) ] as [number, number, number],
      rotate: [ deg(rng.range(-6, 6)), rng.range(0, TAU), deg(rng.range(-6, 6)) ] as [number, number, number],
      jitter: spec.jitter,
      rng,
    }
    const color = rng.next() < spec.mix ? spec.colors[1] : spec.colors[0]

    parts.push(part(stalk(height, spec.radius, lean, spec.ear ? spec.radius * 0.5 : 0), { ...place, color }))
    if (spec.ear)
      parts.push(part(earOf(height, lean, spec.ear), { ...place, color: spec.ear.color }))
  }

  return mergeParts(parts, { grime: spec.grime[0], grimeFloor: spec.grime[1] })
}
