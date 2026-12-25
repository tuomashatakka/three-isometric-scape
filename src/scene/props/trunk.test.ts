import { describe, expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { createSeededRng } from 'threejs-scene'
import { TRANSMIT_FRAGMENT, diffuseLighting } from './diffuse.ts'
import { SPRAY_FRAGMENT, SPRAY_PARS_FRAGMENT } from './spray.ts'
import { BARK_BASE, trunk } from './trunk.ts'


const SPEC = {
  height: 4, foot: 0.2, tip: 0.05, bend: 0.1, sides: 8, rings: 8, colors: [ '#000000', '#ffffff' ], turn: [ 0.3, 0.8 ],
} as const

describe('a trunk', () => {
  const geometry = trunk(createSeededRng(5), SPEC)
  const at       = geometry.getAttribute('position')
  const normal   = geometry.getAttribute('normal')
  const color    = geometry.getAttribute('color')

  test('every face looks out', () => {
    for (let first = 0; first < at.count; first += 3) {
      const [ a, b, c ] = [ 0, 1, 2 ].map(step => new Vector3().fromBufferAttribute(at, first + step))

      expect(b.sub(a).cross(c.sub(a))
        .dot(new Vector3().fromBufferAttribute(normal, first))).toBeGreaterThan(0)
    }
  })

  test('its bark turns over a stretch: one at the foot, the other at the tip, both between', () => {
    const shades = (from: number, to: number): number[] => Array.from({ length: at.count }, (_, index) => index)
      .filter(index => at.getY(index) >= from && at.getY(index) <= to)
      .map(index => color.getX(index))
    const mean = (list: number[]): number => list.reduce((sum, value) => sum + value, 0) / list.length

    expect(mean(shades(0, 0.1))).toBeLessThan(0.05)
    expect(mean(shades(3.9, 4))).toBeGreaterThan(0.8)
    expect(mean(shades(1.8, 2.6))).toBeWithin(0.1, 0.9)
  })

  test('is marked as bark, in metres up the bole, where no leaf or solid part is', () => {
    const uv = geometry.getAttribute('uv')

    for (let index = 0; index < uv.count; index += 1)
      expect(uv.getY(index)).toBeCloseTo(BARK_BASE - at.getY(index), 5)
  })

  test('is lit as wood: no light comes through it, and it is no canopy', () => {
    expect(SPRAY_PARS_FRAGMENT).toContain('float scapeWood = 0.0;')
    expect(SPRAY_FRAGMENT).toContain('scapeWood = 1.0;')
    expect(TRANSMIT_FRAGMENT).toContain('(1.0 - scapeWood)')
    expect(diffuseLighting(true)).toContain('return 1.0 - scapeWood;')
  })

  test('is byte for byte the same for one seed', () => {
    expect(trunk(createSeededRng(5), SPEC).getAttribute('position').array).toEqual(at.array)
  })
})
