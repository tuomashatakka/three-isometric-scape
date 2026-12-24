import { describe, expect, it } from 'bun:test'
import { contactGlsl } from './caster-light.ts'
import { MARGIN_FRAGMENT, MARGIN_GRASS, MARGIN_RAG, MARGIN_WIDTH, marginWeight } from './margin.ts'
import { LEAF_KEY } from './sward.ts'
import { bareness } from './tread.ts'


describe('margin', () => {
  it('is full at a footprint and gone past its width and ragged edge', () => {
    expect(marginWeight(0, 0)).toBe(1)
    expect(marginWeight(MARGIN_WIDTH + MARGIN_RAG, 1)).toBe(0)
    expect(marginWeight(MARGIN_WIDTH * 0.5, 0)).toBeCloseTo(0.5, 5)
  })

  it('narrows monotonically away from what stands', () => {
    let last = Infinity

    for (let d = 0; d <= MARGIN_WIDTH + 0.1; d += 0.05) {
      const w = marginWeight(d, 0)
      expect(w).toBeLessThanOrEqual(last)
      last = w
    }
  })

  it('lays a green the sward combs and the gravel leaves alone', () => {
    // A soil at a farmyard's lightness, tinted the way the fragment tints it.
    for (const lum of [ 0.04, 0.1, 0.2 ]) {
      const [ r, g, b ] = MARGIN_GRASS.map(k => k * lum)
      expect((g * 2 - r - b) / (g + 0.05)).toBeGreaterThan(LEAF_KEY[1])
      expect(bareness(r, g, b)).toBeLessThan(0.06)
    }
  })

  it('reads the contact slots every scape program already declares', () => {
    expect(MARGIN_FRAGMENT).toContain('scapeNearest(')
    expect(contactGlsl(false)).toContain('float scapeNearest (vec2 xz)')
    expect(MARGIN_FRAGMENT).not.toContain('texture2D')
  })
})
