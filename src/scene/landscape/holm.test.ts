import { describe, expect, test } from 'bun:test'
import { SCAPE_CONFIG } from '../config.ts'
import type { ScapeConfig } from '../config.ts'
import type { HolmSpec } from '../config-holms.ts'
import { surveyArchipelago } from './archipelago.ts'
import { assertHolmsClear, createHolm, createHolms } from './holm.ts'


const { waterLevel, seabedDrop } = SCAPE_CONFIG.terrain
const holms                      = createHolms(SCAPE_CONFIG)
const survey                     = surveyArchipelago(SCAPE_CONFIG)

const withHolms = (list: readonly HolmSpec[]): ScapeConfig =>
  ({ ...SCAPE_CONFIG, archipelago: { ...SCAPE_CONFIG.archipelago, holms: list }})

/** Metres from the middle to the shore along a bearing: the last dry step going out. */
function shoreAt (index: number, bearing: number): number {
  const { x, z, reach, heightAt } = holms.list[index]
  let shore = 0

  for (let out = 0; out < reach; out += 0.5)
    if (heightAt(x + Math.cos(bearing) * out, z + Math.sin(bearing) * out) > waterLevel)
      shore = out
  return shore
}

describe('the wild islands', () => {
  test('stand out of the water, and the world\'s one field has every one of them', () => {
    for (const { x, z } of holms.list)
      expect(survey.field.heightAt(x, z)).toBeGreaterThan(waterLevel + 1)
  })

  test('are dry at heart: a cove cuts the shore and never the middle, and no hollow dips back under the sea', () => {
    for (const [ index, { x, z, heightAt }] of holms.list.entries())
      for (let step = 0; step < 24; step += 1) {
        const bearing = step / 24 * Math.PI * 2
        const heart   = SCAPE_CONFIG.archipelago.holms[index].radius * 0.4

        for (let out = 0; out < heart; out += 0.5)
          expect(heightAt(x + Math.cos(bearing) * out, z + Math.sin(bearing) * out)).toBeGreaterThan(waterLevel)
      }
  })

  test('have a coast and not a rim: the shore stands nearer on some bearings than its axis asks', () => {
    for (const [ index ] of holms.list.entries()) {
      const shores = Array.from({ length: 48 }, (_, step) => shoreAt(index, step / 48 * Math.PI * 2))
      const turns  = shores.filter((shore, at) =>
        (shore - shores.at(at - 1)!) * (shores[(at + 1) % 48] - shore) < 0).length

      // An ellipse turns four times on the way round.
      expect(turns).toBeGreaterThan(4)
    }
  })

  test('are back on the sea bed at the end of their reach', () => {
    for (const { x, z, reach, heightAt } of holms.list)
      for (let step = 0; step < 24; step += 1) {
        const bearing = step / 24 * Math.PI * 2

        expect(heightAt(x + Math.cos(bearing) * reach * 0.999, z + Math.sin(bearing) * reach * 0.999))
          .toBeCloseTo(waterLevel - seabedDrop, 6)
      }
  })

  test('the sound and the fell are two islands: open water lies between them', () => {
    for (let z = -560; z <= -330; z += 5) {
      const highest = Math.max(...Array.from({ length: 41 }, (_, step) => survey.field.heightAt(-20 + step, z)))

      expect(highest).toBeLessThan(waterLevel - 2)
    }
  })

  test('one that runs into an island or off the world is refused, not drawn', () => {
    const at     = (x: number, z: number): HolmSpec => ({ x, z, radius: 20, height: 4 })
    const island = [{ id: 'home', x: 0, z: 0, clear: 98 }]

    expect(() => assertHolmsClear(SCAPE_CONFIG, createHolms(withHolms([ at(110, 0) ])), island)).toThrow(/home/u)
    expect(() => assertHolmsClear(SCAPE_CONFIG, createHolms(withHolms([ at(750, 0) ])), island)).toThrow(/plane/u)
    expect(() => assertHolmsClear(SCAPE_CONFIG, createHolms(withHolms([ at(300, 0) ])), island)).not.toThrow()
  })

  test('an empty list is open water, and one seed is one coast', () => {
    expect(createHolms(withHolms([])).heightAt(430, -88)).toBe(waterLevel - seabedDrop)

    const spec = SCAPE_CONFIG.archipelago.holms[0]
    const a    = createHolm(SCAPE_CONFIG, spec, 5)
    const b    = createHolm(SCAPE_CONFIG, spec, 5)
    const c    = createHolm(SCAPE_CONFIG, spec, 6)
    const read = (holm: typeof a): number[] => Array.from({ length: 20 }, (_, i) => holm.heightAt(spec.x + i * 2, spec.z))

    expect(read(a)).toEqual(read(b))
    expect(read(a)).not.toEqual(read(c))
  })
})
