import { describe, expect, test } from 'bun:test'
import { hypot } from './hypot.ts'
import type { Vec2 } from './landscape/path.ts'
import { TRAIL_CELL, TRAIL_FRAGMENT, TRAIL_PARS_FRAGMENT, TRAIL_REACH, bakeTrail, createTrail, trailDistance } from './trail.ts'


const SPAN = 120

type PathReturnType = { points: Vec2[], to: Vec2 }

const path = (...points: [number, number][]): PathReturnType => {
  const line = points.map(([ x, z ]) => ({ x, z }))

  return { points: line, to: line[line.length - 1] }
}

describe('the trail map', () => {
  test('a texel wider than the tread still draws its edge to the decimetre', () => {
    const slope = 0.37
    const bake  = bakeTrail([ path([ -40, -40 * slope ], [ 40, 40 * slope ]) ], SPAN)
    let worst   = 0

    expect(TRAIL_CELL).toBeGreaterThan(1.5)
    for (let x = -20; x < 20; x += 0.31)
      for (let z = -20; z < 20; z += 0.37) {
        const truth = Math.abs(z - slope * x) / hypot(1, slope)

        if (truth < 2)
          worst = Math.max(worst, Math.abs(trailDistance(bake, SPAN, x, z) - truth))
      }

    expect(worst).toBeLessThan(0.1)
  })

  test('no path is drawn half way between two', () => {
    const bake = bakeTrail([ path([ -40, -3 ], [ 40, -3 ]), path([ -40, 3 ], [ 40, 3 ]) ], SPAN)

    for (let x = -20; x < 20; x += 0.5)
      expect(trailDistance(bake, SPAN, x, 0)).toBeGreaterThan(1.5)
  })

  test('nothing is trodden out of reach of a path, or where there is none', () => {
    const bake = bakeTrail([ path([ -40, 0 ], [ 40, 0 ]) ], SPAN)

    expect(trailDistance(bake, SPAN, 0, 20)).toBeGreaterThan(TRAIL_REACH * 0.75)
    expect(trailDistance(bakeTrail([], SPAN), SPAN, 0, 0)).toBeGreaterThan(TRAIL_REACH * 0.75)
  })

  test('the apron is at the ends of a route and not along it', () => {
    const { data, size } = bakeTrail([ path([ -40, 0 ], [ 40, 0 ]) ], SPAN)
    const apron          = (x: number): number =>
      data[(Math.floor(size / 2) * size + Math.floor((x / SPAN + 0.5) * size)) * 4 + 3]

    expect(apron(-39.5)).toBeGreaterThan(180)
    expect(apron(39.5)).toBeGreaterThan(180)
    expect(apron(0)).toBe(0)
  })

  test('the same paths bake the same map', () => {
    const paths = [ path([ -10, 4 ], [ 3, 9 ], [ 20, -14 ]) ]

    expect(bakeTrail(paths, SPAN).data).toEqual(bakeTrail(paths, SPAN).data)
  })

  test('only the terrain declares it, and the tread follows the config', () => {
    const trail = createTrail()

    trail.update({ width: 1.5, wear: 0.5 }, 0xffffff)
    expect(trail.uniforms.uTrailTread.value.toArray()).toEqual([ 0.75, 0.5, 0, 0 ])
    for (const chunk of [ TRAIL_PARS_FRAGMENT, TRAIL_FRAGMENT ])
      expect(chunk.trim()).toStartWith('#ifdef USE_COLOR_ALPHA')
    trail.dispose()
  })
})
