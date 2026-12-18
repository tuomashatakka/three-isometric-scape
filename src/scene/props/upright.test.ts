import { describe, expect, test } from 'bun:test'
import { FACE_PLANE_GLSL, faceRun, planeWeights, uprightFragment } from './upright.ts'
import { weatheringFragment } from './weathering.ts'


describe('upright', () => {
  test('no heading smears: the run coordinate moves along every face', () => {
    // The old read was x + z, constant along a face turned to (1, 1) — the face the 45° camera sees square.
    for (let deg = 0; deg < 360; deg += 7.5) {
      const a            = deg * Math.PI / 180
      const nx           = Math.cos(a)
      const nz           = Math.sin(a)
      const [ wzy, wxy ] = planeWeights(nx, nz)
      // A metre along the face's run (perpendicular to the normal in the ground plane).
      const tx    = -nz
      const tz    = nx
      const moved = wzy * Math.abs(tz) + wxy * Math.abs(tx)

      expect(moved).toBeGreaterThan(0.7)
      expect(Math.abs(faceRun(tx, tz, nx, nz) - faceRun(0, 0, nx, nz))).toBeGreaterThan(0.7)
    }
  })

  test('the plane weights are a partition, and a face square to an axis reads one plane', () => {
    expect(planeWeights(1, 0)).toEqual([ 1, 0 ])
    expect(planeWeights(0, -1)).toEqual([ 0, 1 ])
    expect(planeWeights(0, 0)).toEqual([ 0.5, 0.5 ])

    const [ a, b ] = planeWeights(0.6, 0.8)

    expect(a + b).toBeCloseTo(1, 12)
    expect(b).toBeGreaterThan(0.75)
  })

  test('the glsl reads both planes and no diagonal', () => {
    for (const relief of [ false, true ]) {
      const glsl = uprightFragment(relief)

      expect(glsl).not.toContain('vScapeGround.x + vScapeGround.y')
      expect(glsl).toContain('vec2(vScapeGround.y, scapeUpright)')
      expect(glsl).toContain('vec2(vScapeGround.x, scapeUpright)')
      expect(glsl).not.toMatch(/uniform|varying/)
    }

    expect(uprightFragment(false)).not.toContain('uGroundNormalMap')
    expect(weatheringFragment('uDetailMap')).toContain(FACE_PLANE_GLSL)
  })
})
