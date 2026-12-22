import { describe, expect, test } from 'bun:test'
import { CARD_GREY } from './exposure.ts'
import { INTERREFLECTION_FRAGMENT, LEVEL_LIT, cavity, neighbour, oppositeLit } from './interreflection.ts'


/** The mean sun on the upright faces opposite, by quadrature: headings weighed by how squarely this face sees them. */
function opposite (away: number): number {
  const steps = 4096
  let lit  = 0
  let seen = 0

  for (let step = 0; step < steps; step += 1) {
    const heading = (step + 0.5) / steps * Math.PI * 2
    const weight  = Math.max(0, Math.cos(heading))

    lit  += weight * Math.max(0, Math.cos(heading - away))
    seen += weight
  }

  return lit / seen
}

describe('light between surfaces', () => {
  test('the open sky and black walls leave plain occlusion', () => {
    for (const seen of [ 0, 0.3, 0.7, 1 ])
      expect(cavity(seen, 0)).toBe(seen)
    for (const albedo of [ 0, 0.2, 0.9 ])
      expect(cavity(1, albedo)).toBe(1)
  })

  test('the closed form is the sum of the bounces', () => {
    for (const seen of [ 0.2, 0.5, 0.8 ])
      for (const albedo of [ 0.08, 0.18, 0.8 ]) {
        let sum = 0

        for (let bounce = 0; bounce < 200; bounce += 1)
          sum += seen * (albedo * (1 - seen)) ** bounce

        expect(cavity(seen, albedo)).toBeCloseTo(sum, 9)
      }
  })

  test('a hollow never outshines the open, and a white one keeps more than a dark one', () => {
    for (let seen = 0; seen <= 1; seen += 0.05) {
      expect(cavity(seen, neighbour(1))).toBeLessThanOrEqual(1 + 1e-9)
      expect(cavity(seen, neighbour(0.8))).toBeGreaterThanOrEqual(cavity(seen, neighbour(0.05)))
    }
  })

  test('the sun off the faces opposite is its integral over their headings', () => {
    for (let away = 0; away <= Math.PI; away += 0.1)
      expect(Math.abs(oppositeLit(Math.cos(away)) - opposite(away))).toBeLessThan(0.006)
    expect(oppositeLit(1)).toBeCloseTo(Math.PI / 4, 9)
    expect(oppositeLit(-1)).toBeCloseTo(0, 9)
  })

  test('a level point sees a lit half circle of walls at its mean cosine', () => {
    let sum = 0

    for (let step = 0; step < 1000; step += 1)
      sum += Math.cos(((step + 0.5) / 1000 - 0.5) * Math.PI) / 1000

    expect(LEVEL_LIT).toBeCloseTo(sum, 5)
  })

  test('a neighbour is half the card, half this surface\'s own kind', () => {
    expect(neighbour(CARD_GREY)).toBeCloseTo(CARD_GREY, 9)
    expect(neighbour(0)).toBeCloseTo(CARD_GREY / 2, 9)
  })

  test('the bake, the casters and the seat are one question: their deepest answer, never their product', () => {
    expect(INTERREFLECTION_FRAGMENT).not.toMatch(/scapeSkySeen\s*\*=/)
    expect(INTERREFLECTION_FRAGMENT).toContain('min(scapeSkySeen, scapeTouch.x)')
  })
})
