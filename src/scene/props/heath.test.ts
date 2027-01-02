import { describe, expect, test } from 'bun:test'
import { mantleShare } from '../landscape/terrain.ts'
import { CUSHION_RADIUS, CUSHION_RAG, CUSHION_RISE, CUSHION_SLANT, CUSHION_STRAY, cushionHit, HEATH_ALPHA, HEATH_FRAGMENT, heathAlpha } from './heath.ts'


const SEED = 7319

/** The share over a coast's worth of ground at one height and slope. */
const mean = (relative: number, slope: number): number => {
  let sum = 0

  for (let index = 0; index < 400; index += 1)
    sum += mantleShare(relative, slope, index * 3.7 - 600, index * 2.3 + 90, SEED)

  return sum / 400
}

describe('where the heath grows', () => {
  test('over nearly all the ground that has a soil, and the steep banks with it', () => {
    expect(mean(5, 0.1)).toBeGreaterThan(0.75)
    expect(mean(5, 0.7)).toBeGreaterThan(0.75)
  })

  test('not in the spray, and not on a cliff', () => {
    expect(mean(-0.5, 0.1)).toBe(0)
    expect(mean(5, 1.4)).toBe(0)
  })

  test('with windows of bare rock in it', () => {
    let bare = 0

    for (let index = 0; index < 400; index += 1)
      bare += Number(mantleShare(5, 0.1, index * 3.7, index * 2.3, SEED) < 0.05)

    expect(bare).toBeGreaterThan(4)
  })

  test('reaches the fragment in the half of the alpha the other terms can spare', () => {
    expect(heathAlpha(0)).toBe(1)
    expect(heathAlpha(1)).toBe(HEATH_ALPHA)
    expect(heathAlpha(7)).toBe(HEATH_ALPHA)
  })
})

describe('a cushion', () => {
  const radius = CUSHION_RADIUS[1]
  const rise   = radius * CUSHION_RISE

  test('is its own height seen from straight above', () => {
    expect(cushionHit(0, 0, 0, 0, radius, rise)).toBeCloseTo(rise, 2)
    expect(cushionHit(radius * 0.5, 0, 0, 0, radius, rise)).toBeCloseTo(rise * 0.75, 2)
    expect(cushionHit(radius * 1.2, 0, 0, 0, radius, rise)).toBeLessThan(0)
  })

  test('hides the ground behind it from a low eye, and the point found lies on it', () => {
    const dx  = -radius * 1.03
    const hit = cushionHit(dx, 0, CUSHION_SLANT, 0, radius, rise)
    const at  = dx + CUSHION_SLANT * hit

    expect(hit).toBeGreaterThan(0)
    expect(hit).toBeCloseTo(rise * (1 - at * at / (radius * radius)), 6)
  })

  test('never reaches past the nine cells that are searched', () => {
    // The search is centred half the longest climb along the ray. From there a
    // cushion can be met a radius and that half run off its middle, and the
    // nearest middle that is not searched is a cell and a half off, less the stray.
    const reach = CUSHION_RADIUS[1] * (1 + CUSHION_RAG)
    const run   = 0.5 * CUSHION_RISE * reach * CUSHION_SLANT

    expect(reach + run).toBeLessThan(1.5 - CUSHION_STRAY)
  })
})

test('the term is compiled for the terrain alone', () => {
  expect(HEATH_FRAGMENT.trim().startsWith('#ifdef USE_COLOR_ALPHA')).toBe(true)
  expect(HEATH_FRAGMENT.trim().endsWith('#endif')).toBe(true)
})
