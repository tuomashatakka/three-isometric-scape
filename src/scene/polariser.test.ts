import { describe, expect, test } from 'bun:test'
import { Vector3 } from 'three'
import {
  POLARISER, POLARISER_GLSL, SOLID_INDEX, WATER_INDEX, airPolarised, fresnelPair, planeLevel, polarisedMirror,
} from './polariser.ts'


const degrees = (value: number): number => Math.cos(value * Math.PI / 180)

describe('the filter on the lens', () => {
  test('water reflects one polarisation alone at Brewster’s angle', () => {
    const brewster = Math.atan(WATER_INDEX)

    expect(brewster * 180 / Math.PI).toBeCloseTo(53.3, 1)
    expect(fresnelPair(Math.cos(brewster), WATER_INDEX)[1]).toBeCloseTo(0, 9)
  })

  test('straight down the two polarisations are one, and the filter changes nothing', () => {
    const [ across, along ] = fresnelPair(1, WATER_INDEX)

    expect(across).toBeCloseTo(along, 9)
    expect(across).toBeCloseTo(((WATER_INDEX - 1) / (WATER_INDEX + 1)) ** 2, 9)
    expect(polarisedMirror(1, WATER_INDEX)).toBeCloseTo(1, 9)
  })

  test('it takes its whole reach out of the sea’s sheen at the archipelago’s pitch', () => {
    // 52° up is 38° off the vertical; an island frame looks across at 60° and more.
    expect(polarisedMirror(degrees(53.3), WATER_INDEX)).toBeCloseTo(1 - POLARISER, 2)

    for (const off of [ 38, 45, 53, 60, 66 ])
      expect(polarisedMirror(degrees(off), WATER_INDEX)).toBeLessThan(0.75)
  })

  test('a face turned side-on to the axis keeps its sheen, and no reflection goes negative', () => {
    expect(polarisedMirror(degrees(56), SOLID_INDEX, 0)).toBeGreaterThan(1)

    for (let off = 0; off <= 90; off += 5)
      for (const level of [ 0, 0.5, 1 ]) {
        expect(polarisedMirror(degrees(off), SOLID_INDEX, level)).toBeGreaterThan(0)
        expect(polarisedMirror(degrees(off), SOLID_INDEX, level)).toBeLessThanOrEqual(1 + POLARISER)
      }
  })

  test('it cuts the haze across the sun, passes it side-on, and leaves a grey sky alone', () => {
    expect(airPolarised(0, 1, 1)).toBeLessThan(0.6)
    expect(airPolarised(0, 0, 1)).toBeGreaterThan(1)
    expect(airPolarised(1, 1, 1)).toBe(1)
    expect(airPolarised(0, 1, 0)).toBe(1)
  })

  test('the plane of a sun ahead is upright, and of one square to the side is level', () => {
    const ray = new Vector3(0, 0, -1)
    const up  = new Vector3(0, 1, 0)

    expect(planeLevel(ray, new Vector3(0, 1, -1), up)).toBeCloseTo(1, 9)
    expect(planeLevel(ray, new Vector3(1, 0, 0), up)).toBeCloseTo(0, 9)
    expect(planeLevel(ray, ray, up)).toBe(0.5)
  })

  test('the glsl carries the same reach', () => {
    expect(POLARISER_GLSL).toContain(`kept, ${POLARISER.toFixed(2)} )`)
  })
})
