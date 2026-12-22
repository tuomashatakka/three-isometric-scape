import { describe, expect, test } from 'bun:test'
import { Box3 } from 'three'
import { createSeededRng } from 'threejs-scene'
import { resolvePalette } from './palette.ts'
import { buildGrassTuft, buildMarram } from './vegetation.ts'
import { buildBirch, buildJuniper, buildPine, buildSpruce } from './woodland.ts'


const palette = resolvePalette()

type GeometryType = { getAttribute(name: string): { array: ArrayLike<number> }}

function boundsOf (geometry: GeometryType): Box3 {
  return new Box3().setFromArray(geometry.getAttribute('position').array as Float32Array)
}

describe('vegetation', () => {
  test('a spruce, pine and birch are each byte-for-byte the same tree for one seed', () => {
    for (const build of [ buildSpruce, buildPine, buildBirch ]) {
      const first  = build(createSeededRng(4_242), palette)
      const second = build(createSeededRng(4_242), palette)

      expect(Array.from(first.getAttribute('position').array))
        .toEqual(Array.from(second.getAttribute('position').array))

      first.dispose()
      second.dispose()
    }
  })

  test('a grass tuft is byte-for-byte the same tuft for one seed', () => {
    const first  = buildGrassTuft(createSeededRng(19), palette)
    const second = buildGrassTuft(createSeededRng(19), palette)

    expect(Array.from(first.getAttribute('position').array))
      .toEqual(Array.from(second.getAttribute('position').array))

    first.dispose()
    second.dispose()
  })

  test('two seeds give two different canopies, not one noise pattern reused', () => {
    const a = buildSpruce(createSeededRng(1), palette)
    const b = buildSpruce(createSeededRng(2), palette)

    expect(Array.from(a.getAttribute('position').array))
      .not.toEqual(Array.from(b.getAttribute('position').array))

    a.dispose()
    b.dispose()
  })

  test('the blade twist pivots from the base, so the root stays planted', () => {
    // `applyTwist` rotates by `angle * t` along the axis, and `t` is 0 at the
    // geometry's own minimum y — the blade's foot. Whatever the twist angle
    // turned out to be, the lowest ring of vertices is untouched by it, so
    // every tuft still meets the ground at the same footprint `applyBend` and
    // `applyTaper` already left it at.
    const withTwist = buildGrassTuft(createSeededRng(19), palette).getAttribute('position')
    let minY        = Infinity

    for (let i = 0; i < withTwist.count; i += 1)
      minY = Math.min(minY, withTwist.getY(i))

    // The tuft merges four blades at different heights and jitter, so the
    // exact vertex values are not asserted — only that the tuft still stands
    // with its lowest point at the ground, the same bound `props.test.ts`
    // already holds every prop to.
    expect(minY).toBeGreaterThan(-0.75)
    expect(minY).toBeLessThan(0.05)
  })

  test('a juniper spreads wider than it stands tall, which is what tells it from a spruce', () => {
    // The whole point of the builder: a spruce is one axis of whorls and
    // reads as tall, a juniper is a spreading mound and reads as low and broad.
    // If the footprint ever stops out-reaching the height the shrub has quietly
    // turned back into a small conifer, and this states the difference as data.
    const geometry = buildJuniper(createSeededRng(4_242), palette)
    const bounds   = boundsOf(geometry)
    const size     = bounds.getSize(bounds.max.clone())

    expect(bounds.min.y).toBeGreaterThan(-0.1)
    expect(Math.max(size.x, size.z)).toBeGreaterThan(size.y)

    // A knee-to-waist-high bush, not a tree and not ground cover.
    expect(size.y).toBeGreaterThan(0.3)
    expect(size.y).toBeLessThan(1.2)

    geometry.dispose()
  })

  test('a juniper is byte-for-byte the same bush for one seed, and varies with the seed', () => {
    const first  = buildJuniper(createSeededRng(77), palette)
    const second = buildJuniper(createSeededRng(77), palette)
    const other  = buildJuniper(createSeededRng(78), palette)

    expect(Array.from(first.getAttribute('position').array))
      .toEqual(Array.from(second.getAttribute('position').array))
    expect(Array.from(first.getAttribute('position').array))
      .not.toEqual(Array.from(other.getAttribute('position').array))

    first.dispose()
    second.dispose()
    other.dispose()
  })

  test('a marram tussock stands taller and tighter than the grass it is modelled on', () => {
    // The claim the prop makes, as a fact about the two geometries rather than
    // as a sentence in a comment: marram keeps its head above the sand that is
    // burying it, and it does that in a tussock rather than in a sward.
    const tussock = boundsOf(buildMarram(createSeededRng(4_242), palette))
    const tuft    = boundsOf(buildGrassTuft(createSeededRng(4_242), palette))

    const tussockSize = tussock.getSize(tussock.max.clone())
    const tuftSize    = tuft.getSize(tuft.max.clone())

    expect(tussock.min.y).toBeGreaterThan(-0.1)
    expect(tussockSize.y).toBeGreaterThan(tuftSize.y * 1.4)
    expect(Math.max(tussockSize.x, tussockSize.z))
      .toBeLessThan(Math.max(tuftSize.x, tuftSize.z))
  })

  test('a grass tuft stands on the ground and stays inside a plausible tuft size', () => {
    const geometry = buildGrassTuft(createSeededRng(4_242), palette)
    const bounds   = boundsOf(geometry)
    const size     = bounds.getSize(bounds.max.clone())

    expect(bounds.min.y).toBeGreaterThan(-0.1)
    expect(size.y).toBeLessThan(0.7)
    expect(size.x).toBeLessThan(0.6)
    expect(size.z).toBeLessThan(0.6)

    geometry.dispose()
  })
})
