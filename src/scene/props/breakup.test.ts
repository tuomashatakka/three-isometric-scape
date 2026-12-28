import { describe, expect, test } from 'bun:test'
import { BREAKUP_CELLS, BREAKUP_FRAGMENT, BREAKUP_SPAN, RILL_WIDTH, breakupWindow } from './breakup.ts'


describe('breakup', () => {
  const frames = Array.from({ length: 200 }, (_, k) => 8 * 1.03 ** k)

  test('a frame draws the finest octave it resolves, within the ground\'s own span', () => {
    for (const frame of frames) {
      const { cell } = breakupWindow(frame)

      expect(cell).toBeLessThanOrEqual(Math.max(BREAKUP_SPAN[0], frame / BREAKUP_CELLS))
      expect(cell * 4).toBeLessThanOrEqual(BREAKUP_SPAN[1])
    }
  })

  test('no octave arrives or leaves at a step: the weight at each cell size is continuous in the zoom', () => {
    const weightAt = (frame: number, cell: number): number => {
      const drawn = breakupWindow(frame)
      return drawn.weights[Math.round(Math.log2(cell / drawn.cell))] ?? 0
    }

    for (const cell of [ 0.25, 0.5, 1, 2, 4, 8, 16 ])
      for (const frame of frames)
        expect(Math.abs(weightAt(frame * 1.002, cell) - weightAt(frame, cell))).toBeLessThan(0.01)
  })

  test('the contrast is the same at every zoom', () => {
    for (const frame of frames)
      expect(breakupWindow(frame).weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(2, 10)
  })

  test('a rill is thinner than the frame\'s finest octave, and still wider than a pixel', () => {
    // The finest octave is never under half of `frame / BREAKUP_CELLS`, on a phone frame 800 pixels across.
    expect(RILL_WIDTH).toBeLessThan(1)
    expect(800 / BREAKUP_CELLS / 2 * RILL_WIDTH).toBeGreaterThan(1)
  })

  test('only the terrain takes it, and it reads no texture', () => {
    expect(BREAKUP_FRAGMENT).toContain('#ifdef USE_COLOR_ALPHA')
    expect(BREAKUP_FRAGMENT).not.toContain('texture2D')
  })
})
