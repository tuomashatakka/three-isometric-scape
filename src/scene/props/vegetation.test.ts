import { describe, expect, test } from 'bun:test'
import { Box3 } from 'three'
import { createSeededRng } from 'threejs-scene'
import { resolvePalette } from './palette.ts'
import { buildMarram } from './vegetation.ts'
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

  test('two seeds give two different canopies, not one noise pattern reused', () => {
    const a = buildSpruce(createSeededRng(1), palette)
    const b = buildSpruce(createSeededRng(2), palette)

    expect(Array.from(a.getAttribute('position').array))
      .not.toEqual(Array.from(b.getAttribute('position').array))

    a.dispose()
    b.dispose()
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

  test('a marram tussock stands taller than it spreads, with its foot at the ground', () => {
    const bounds = boundsOf(buildMarram(createSeededRng(4_242), palette))
    const size   = bounds.getSize(bounds.max.clone())

    expect(bounds.min.y).toBeGreaterThan(-0.1)
    expect(size.y).toBeGreaterThan(Math.max(size.x, size.z))
  })
})
