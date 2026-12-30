import { describe, expect, test } from 'bun:test'
import { HEAD_MEAN, HEAD_SPREAD, bakeCloudHeads } from './cloud-heads.ts'
import { createTextureCatalogue } from './catalogue.ts'


const SIZE  = 256
const heads = bakeCloudHeads(SIZE, 7319)

/** Height at a texel, wrapped, 0..1. */
function at (data: Uint8Array, size: number, x: number, y: number): number {
  return data[((y + size) % size * size + (x + size) % size) * 4] / 255
}

/**
 * How lopsided a field's curvature is: the mean of the squared bowls over the
 * squared domes. A crowd of round heads is gentle on top and sharp where two
 * meet, so its bowls are far stronger than its domes; a value noise has both
 * alike.
 */
function creasing (data: Uint8Array, size: number, stride: number): number {
  let bowls = 0
  let domes = 0

  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const bend = at(data, size, x + stride, y) + at(data, size, x - stride, y) +
        at(data, size, x, y + stride) + at(data, size, x, y - stride) - 4 * at(data, size, x, y)

      if (bend > 0)
        bowls += bend * bend
      else
        domes += bend * bend
    }

  return bowls / domes
}

describe('the heads a cumulus is heaped of', () => {
  test('are round on top and creased where they meet, which the sea\'s waves are not', () => {
    const catalogue = createTextureCatalogue(7319)
    const waves     = (catalogue.get('water.wave').image as { data: Uint8Array }).data

    expect(creasing(heads, SIZE, 2)).toBeGreaterThan(2)
    expect(creasing(waves, 256, 2)).toBeLessThan(1.3)
    catalogue.dispose()
  })

  test('have the mean and the spread the cover\'s cut is tuned on', () => {
    const heights = Array.from({ length: SIZE * SIZE }, (_, index) => heads[index * 4] / 255)
    const mean    = heights.reduce((sum, height) => sum + height, 0) / heights.length
    const spread  = Math.sqrt(heights.reduce((sum, height) => sum + (height - mean) ** 2, 0) / heights.length)

    expect(mean).toBeCloseTo(HEAD_MEAN, 2)
    expect(spread).toBeCloseTo(HEAD_SPREAD, 2)
  })

  test('tile: the step over the edge is no steeper than the steps inside it', () => {
    let inside = 0
    let edge   = 0

    for (let y = 0; y < SIZE; y += 1) {
      edge = Math.max(edge, Math.abs(at(heads, SIZE, SIZE - 1, y) - at(heads, SIZE, 0, y)))
      for (let x = 1; x < SIZE; x += 1)
        inside = Math.max(inside, Math.abs(at(heads, SIZE, x, y) - at(heads, SIZE, x - 1, y)))
    }

    expect(edge).toBeLessThanOrEqual(inside)
  })

  test('are the same for a seed, and others for another', () => {
    expect(bakeCloudHeads(64, 5)).toEqual(bakeCloudHeads(64, 5))
    expect(bakeCloudHeads(64, 5)).not.toEqual(bakeCloudHeads(64, 6))
  })
})
