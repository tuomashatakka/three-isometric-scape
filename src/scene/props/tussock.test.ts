import { describe, expect, test } from 'bun:test'
import type { BufferGeometry } from 'three'
import { createSeededRng } from 'threejs-scene'
import { resolvePalette } from './palette.ts'
import { stalk } from './tussock.ts'
import { buildCordgrass, buildCropRow, buildGrassTuft, buildMarram, buildReeds } from './vegetation.ts'


const palette   = resolvePalette()
const triangles = (geometry: BufferGeometry): number => (geometry.getIndex()?.count ?? geometry.getAttribute('position').count) / 3

describe('stalks', () => {
  test('the root stands where it was put and the tip goes over without the stalk growing', () => {
    const position = stalk(1, 0.02, 0.5).getAttribute('position')
    let tip        = 0

    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index)
      const y = position.getY(index)

      if (y < 1e-6)
        expect(Math.abs(x)).toBeLessThanOrEqual(0.02 + 1e-6)
      if (y > position.getY(tip))
        tip = index
    }

    expect(position.getX(tip)).toBeCloseTo(0.5, 5)
    expect(Math.hypot(position.getX(tip), position.getY(tip))).toBeLessThanOrEqual(1.02)
  })

  test('a blade is fifteen triangles, where the boxed one was twenty-eight', () => {
    expect(triangles(stalk(1, 0.02, 0.3))).toBe(15)
  })

  test('every tuft costs less than it did as boxes', () => {
    const before = [[ buildGrassTuft, 112 ], [ buildMarram, 140 ], [ buildCordgrass, 196 ], [ buildReeds, 144 ]] as const

    for (const [ build, boxed ] of before)
      expect(triangles(build(createSeededRng(7), palette))).toBeLessThan(boxed)
  })

  test('the corn is one drill for one seed, every vertex finite', () => {
    const first  = buildCropRow(createSeededRng(3), palette).getAttribute('position').array
    const second = buildCropRow(createSeededRng(3), palette).getAttribute('position').array

    expect(Array.from(first)).toEqual(Array.from(second))
    expect(Array.from(first).every(Number.isFinite)).toBe(true)
  })
})
