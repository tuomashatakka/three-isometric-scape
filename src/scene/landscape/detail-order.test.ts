import { describe, expect, test } from 'bun:test'
import { BoxGeometry } from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometryList } from 'threejs-scene/modules/assets'
import { resolvedCount, sortByPart } from './detail-order.ts'


/** A box of `size` metres, `x` along, whose u coordinate is its size so a triangle can be told apart. */
function block (size: number, x: number): BufferGeometry {
  const geometry = new BoxGeometry(size, size, size).toNonIndexed()
    .translate(x, 0, 0)
  const uv = geometry.getAttribute('uv')

  for (let index = 0; index < uv.count; index += 1)
    uv.setX(index, size)

  return geometry
}

const SIDE = 36
const make = (): BufferGeometry => mergeGeometryList([ block(0.1, 0), block(4, 10), block(1, 20), block(0.1, 30) ], false)

describe('a merged building in the order of its parts', () => {
  test('is the same triangles, largest part first, every attribute moved together', () => {
    const geometry = make()
    const uv       = geometry.getAttribute('uv')
    const at       = geometry.getAttribute('position')
    const { ends } = sortByPart(geometry)

    expect([ ...ends ]).toEqual([ SIDE, SIDE * 2, SIDE * 3, SIDE * 4 ])
    expect([ 0, 1, 2, 3 ].map(part => uv.getX(part * SIDE))).toEqual([ 4, 1, 0.1, 0.1 ].map(Math.fround))
    for (let index = 0; index < SIDE; index += 1)
      expect(Math.abs(at.getX(index) - 10)).toBeCloseTo(2, 5)
  })

  test('a frame draws the parts it resolves and no others', () => {
    const order = sortByPart(make())

    expect(resolvedCount(order, 0)).toBe(SIDE * 4)
    expect(resolvedCount(order, 0.5)).toBe(SIDE * 2)
    expect(resolvedCount(order, 3)).toBe(SIDE)
    expect(resolvedCount(order, 100)).toBe(0)
  })

  test('is deterministic', () => {
    const [ first, second ] = [ make(), make() ]

    sortByPart(first)
    sortByPart(second)
    expect(first.getAttribute('position').array).toEqual(second.getAttribute('position').array)
  })
})
