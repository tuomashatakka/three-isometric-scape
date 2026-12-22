import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import { surveyArchipelago } from './archipelago.ts'
import { TREAD_BANK, cutBenches } from './benches.ts'
import { surfaceQueries } from './height.ts'


const none     = (): number => 0
const heightAt = (x: number): number => x * 0.5 + 20
const hill     = { heightAt, ...surfaceQueries(heightAt) }

/** A path along the contour of a hill that falls one in two. */
const path  = { points: Array.from({ length: 20 }, (_, index) => ({ x: 0, z: index * 2 - 19 })) }
const bench = cutBenches(hill, { paths: [ path ], pads: [], width: 1.5, waterLevel: 0, keptAt: none })

describe('the bench under a footpath', () => {
  test('is level from side to side, where the hill is not', () => {
    expect(bench.heightAt(0.7, 0)).toBeCloseTo(bench.heightAt(-0.7, 0), 6)
    expect(hill.heightAt(0.7) - hill.heightAt(-0.7)).toBeGreaterThan(0.6)
  })

  test('gives the hill back past its bank', () => {
    const past = 0.75 + 0.35 + TREAD_BANK + 0.01

    expect(bench.heightAt(past, 0)).toBe(hill.heightAt(past))
  })

  test('is cut by nobody where the ground is already spoken for', () => {
    const kept = cutBenches(hill, { paths: [ path ], pads: [], width: 1.5, waterLevel: 0, keptAt: () => 1 })

    expect(kept.heightAt(0.7, 0)).toBe(hill.heightAt(0.7))
  })

  test('leaves the shore to the sea', () => {
    const drowned = cutBenches(hill, { paths: [ path ], pads: [], width: 1.5, waterLevel: 30, keptAt: none })

    expect(drowned.heightAt(0.7, 0)).toBe(hill.heightAt(0.7))
  })

  test('a court is one level, over the treads that reach it', () => {
    const court = cutBenches(hill, { paths: [ path ], pads: [{ x: 1, z: 0, radius: 4 }], width: 1.5, waterLevel: 0, keptAt: none })

    for (const [ x, z ] of [[ 1, 0 ], [ -2, 0 ], [ 4, 1 ], [ 0, 3 ]] as const)
      expect(court.heightAt(x, z)).toBeCloseTo(hill.heightAt(1), 6)
  })
})

describe('the ground the archipelago is lived on', () => {
  const { landmasses } = surveyArchipelago(SCAPE_CONFIG)

  test('every farmyard is level: nine tenths of it falls less than one in six', () => {
    for (const { survey } of landmasses) {
      const { yard }         = survey.layout
      const slopes: number[] = []

      for (let reach = 0; reach <= yard.radius; reach += 1)
        for (let turn = 0; turn < 24; turn += 1)
          slopes.push(survey.field.slopeAt(yard.x + Math.cos(turn / 12 * Math.PI) * reach, yard.z + Math.sin(turn / 12 * Math.PI) * reach))

      slopes.sort((a, b) => a - b)
      expect(slopes[Math.floor(slopes.length * 0.9)]).toBeLessThan(1 / 6)
    }
  })

  test('nobody walks on the side of a foot: the middle tread is level across, and nine tenths lean under one in three', () => {
    for (const { survey } of landmasses) {
      const leans: number[] = []

      for (const { points } of survey.paths.paths)
        for (let index = 1; index < points.length; index += 1) {
          const dx   = points[index].x - points[index - 1].x
          const dz   = points[index].z - points[index - 1].z
          const step = Math.hypot(dx, dz)

          if (step < 0.05)
            continue

          const { x, z } = points[index]

          leans.push(Math.abs(survey.field.heightAt(x - dz / step * 0.6, z + dx / step * 0.6) - survey.field.heightAt(x + dz / step * 0.6, z - dx / step * 0.6)) / 1.2)
        }

      leans.sort((a, b) => a - b)
      expect(leans[Math.floor(leans.length / 2)]).toBeLessThan(0.05)
      expect(leans[Math.floor(leans.length * 0.9)]).toBeLessThan(1 / 3)
    }
  })
})
