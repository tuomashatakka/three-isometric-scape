import { describe, expect, test } from 'bun:test'
import { OneFactor, Vector3, ZeroFactor } from 'three'
import type { BufferGeometry } from 'three'
import { createSeededRng } from 'threejs-scene'
import { NOTHING_SKIPPED } from '../audit.ts'
import { SCAPE_CONFIG } from '../config.ts'
import { PROPS, buildFarProp, buildProp, resolvePalette } from './index.ts'
import type { PropName } from './index.ts'
import { createScapeMaterials } from './material.ts'
import { PACK_COVER } from './snowpack.ts'
import { SEED_STEP, SHED, SPRAY_BASE, SPRAY_TRIANGLES, sprays } from './spray.ts'
import { buildBirch } from './woodland.ts'


const palette = resolvePalette()
const CROWNED = [ 'spruce', 'pine', 'birch', 'sapling', 'juniper', 'heather' ] as const

const triangles = (geometry: BufferGeometry): number => geometry.getAttribute('position').count / 3

/** The share of a geometry's triangles that are spray. */
function leafy (geometry: BufferGeometry): number {
  const uv    = geometry.getAttribute('uv')
  let count = 0

  for (let index = 0; index < uv.count; index += 1)
    count += uv.getY(index) > 1.5 ? 1 : 0

  return count / uv.count
}

describe('the spray', () => {
  test('faces the way it is told, and carries its place and kind in uv', () => {
    const geometry = sprays(createSeededRng(3), 'tuft', [{
      root:   new Vector3(),
      grow:   new Vector3(1, 0, 0),
      face:   new Vector3(0, 1, 0),
      length: 1,
      width:  0.6,
      droop:  0,
      color:  '#ffffff',
      depth:  0.4,
    }], () => new Vector3(0, 1, 0))
    const at = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')

    expect(triangles(geometry)).toBe(SPRAY_TRIANGLES)
    for (let first = 0; first < at.count; first += 3) {
      const [ a, b, c ] = [ 0, 1, 2 ].map(step => new Vector3().fromBufferAttribute(at, first + step))

      // Front face up: the foliage material draws one side.
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0)
    }
    for (let index = 0; index < uv.count; index += 1) {
      const side = uv.getX(index) - Math.round(uv.getX(index) / SEED_STEP) * SEED_STEP

      expect(Math.abs(side)).toBeLessThanOrEqual(1)
      expect(uv.getY(index) - SPRAY_BASE.tuft).toBeCloseTo(at.getX(index), 5)
    }
    geometry.dispose()
  })

  test('no solid prop is taken for one: only a crown has uv past the threshold', () => {
    for (const name of Object.keys(PROPS) as PropName[]) {
      const geometry = buildProp(name, createSeededRng(11), palette)

      if (!(CROWNED as readonly string[]).includes(name))
        expect(leafy(geometry)).toBe(0)
      geometry.dispose()
    }
  })
})

describe('the cut', () => {
  test.each([[ 0, false ], [ 4, true ]] as const)('with %d samples a pixel, coverage is %p, and the canvas keeps its alpha', (samples, covered) => {
    const materials = createScapeMaterials(() => SCAPE_CONFIG, NOTHING_SKIPPED, 1, undefined, 0, undefined, undefined, samples)

    expect(materials.foliage.alphaToCoverage).toBe(covered)
    expect(materials.foliage.transparent).toBe(false)
    if (covered)
      expect([ materials.foliage.blendSrcAlpha, materials.foliage.blendDstAlpha ]).toEqual([ ZeroFactor, OneFactor ])
    expect(materials.ground.alphaToCoverage).toBe(false)
    materials.dispose()
  })
})

describe('a crown', () => {
  test.each([ ...CROWNED ])('%s is mostly spray, and its far form is the same plant for less', name => {
    const near = buildProp(name, createSeededRng(11), palette)
    const far  = buildFarProp(name, createSeededRng(11), palette)

    expect(leafy(near)).toBeGreaterThan(0.6)
    expect(far).not.toBeNull()
    expect(triangles(far!)).toBeLessThan(triangles(near) * 0.6)

    near.computeBoundingSphere()
    far!.computeBoundingSphere()
    expect(far!.boundingSphere!.radius / near.boundingSphere!.radius).toBeWithin(0.8, 1.25)
    near.dispose()
    far!.dispose()
  })

  // Leaf is shed and bark is not (`SPRAY_FRAGMENT`); a solid heart would stand there green in the snow.
  test.each([ 'near', 'far' ] as const)('a birch in its %s form is leaf and wood, and nothing that cannot shed', form => {
    const birch = buildBirch(createSeededRng(11), palette, form)
    const at    = birch.getAttribute('position')
    const uv    = birch.getAttribute('uv')

    for (let index = 0; index < uv.count; index += 1)
      if (uv.getY(index) >= 0 && uv.getY(index) <= 1.5)
        expect(Math.hypot(at.getX(index), at.getZ(index))).toBeLessThan(0.9)
    expect(SHED[1]).toBeLessThan(PACK_COVER[1])
    birch.dispose()
  })

  test('a family with one form has no far one', () => {
    expect(buildFarProp('cobble', createSeededRng(11), palette)).toBeNull()
  })
})
