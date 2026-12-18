import { describe, expect, test } from 'bun:test'
import { CUT_FRAGMENT, CUT_GATE, cutAlbedo, cutShare } from './cut.ts'
import { weatherable } from './weathering.ts'


describe('cut', () => {
  test('level ground and a turf bank keep their colour; a face past the gate is bare', () => {
    expect(cutShare(1)).toBe(0)
    expect(cutShare(Math.cos(60 * Math.PI / 180))).toBe(0)
    expect(cutShare(CUT_GATE[0])).toBe(1)
    expect(cutShare(0)).toBe(1)
  })

  test('the bare face is stone to the weathering key, whatever ground it was cut from', () => {
    // meadow, peat and dune, linear
    for (const c of [[ 0.11, 0.15, 0.045 ], [ 0.02, 0.014, 0.008 ], [ 0.69, 0.63, 0.44 ]] as const)
      expect(weatherable(...cutAlbedo(c))).toBeGreaterThan(0.5)
  })

  test('the terrain variant only, before the weathering block, nothing bound', () => {
    expect(CUT_FRAGMENT).toContain('#ifdef USE_COLOR_ALPHA')
    expect(CUT_FRAGMENT).not.toMatch(/uniform|varying|texture2D/)
  })
})
