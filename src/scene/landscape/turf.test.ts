import { describe, expect, test } from 'bun:test'
import { BufferAttribute, MeshBasicMaterial, OrthographicCamera, PlaneGeometry } from 'three'
import type { BufferGeometry } from 'three'
import { blockCaster, caster } from '../props/casters.ts'
import { CLUMP_STALKS, TUFT_BLADES, bladeTuft, cornClump } from '../props/blades.ts'
import { createSeededRng } from 'threejs-scene'
import { CORN_TALL, STUBBLE, cornSower, cornStature } from './corn.ts'
import { createStand } from './stand.ts'
import type { Sower, Stand } from './stand.ts'
import { RANK_REACH, TURF_BURIED, TURF_FRAME, TURF_SHORE, rankness, turfSower, tuftHeight } from './turf.ts'


const GREEN = [ 0.11, 0.15, 0.045 ] as const
const STONE = [ 0.2, 0.2, 0.2 ] as const
const TUFTS = 4_000

const SUMMER = { phase: 0.5, snow: 0 }

/** A tilted 40 m field: green where x < 0, stone where x > 0, the sea's level at `water`. */
function field (): BufferGeometry {
  const geometry = new PlaneGeometry(40, 40, 40, 40).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  const color    = new Float32Array(position.count * 4)

  for (let index = 0; index < position.count; index += 1) {
    position.setY(index, position.getZ(index) * 0.1)
    color.set([ ...position.getX(index) < 0 ? GREEN : STONE, 1 ], index * 4)
  }

  return geometry.setAttribute('color', new BufferAttribute(color, 4))
}

function look (height: number, x = 0, z = 0): OrthographicCamera {
  const camera = new OrthographicCamera(-height * 0.8, height * 0.8, height / 2, -height / 2, 0.1, 200)

  camera.position.set(x + 40, 40, z + 40)
  camera.lookAt(x, 0, z)
  return camera
}

const HOUSE = blockCaster([ -8, 1, 4 ], [ 2, 2, 3 ], 0.4)
const FENCE = caster([ -14, 1.7, 12 ], [ -4, 1.7, 12 ], 0.5, 0.3)

const CASTERS = new Float32Array([ ...HOUSE, ...FENCE ])
const WIND    = { x: 1, z: 0 }

/** The corn stands on the far half of the field. */
const claim = (_x: number, z: number): number => z < -4 ? 1 : 0

function standOf (sower: Sower, budget = TUFTS): Stand {
  return createStand({ seed: 7, terrain: field(), material: new MeshBasicMaterial(), budget, sower })
}

function sow (claimed = (): number => 0): Stand {
  return standOf(turfSower({
    geometry: bladeTuft(createSeededRng(3)),
    casters:  CASTERS,
    water:    -1,
    claim:    claimed,
    wind:     WIND,
  }))
}

function sowCorn (): Stand {
  return standOf(cornSower({
    geometry: cornClump(createSeededRng(3), { straw: '#c0a060', ear: '#b9a25e' }),
    casters:  CASTERS,
    water:    -10,
    claim,
    wind:     WIND,
  }), TUFTS * 4)
}

/** Every tuft drawn as x, height above sea, z, and its own height. */
function tuftsOf (turf: Stand): number[][] {
  const m = turf.mesh.instanceMatrix.array

  return Array.from({ length: turf.mesh.count }, (_, k) => [ m[k * 16 + 12], m[k * 16 + 13], m[k * 16 + 14], m[k * 16 + 5] ])
}

describe('turf', () => {
  test('grass stands on the ground it was sown from, and only where that is green and dry', () => {
    const turf = sow()

    turf.update(look(24), SUMMER)

    const tufts = tuftsOf(turf)

    expect(tufts.length).toBeGreaterThan(500)
    expect(tufts.length).toBeLessThanOrEqual(TUFTS)
    for (const [ x, y, z ] of tufts) {
      expect(Math.abs(y - z * 0.1)).toBeLessThan(0.03)
      expect(x).toBeLessThan(1)
      expect(y).toBeGreaterThan(-1 + TURF_SHORE - 0.03)
    }
  })

  test('nothing grows through a house, and the foot of a fence is ranker than the open field', () => {
    const turf = sow()

    turf.update(look(24), SUMMER)

    const mean  = (rows: number[][]): number => rows.reduce((sum, row) => sum + row[3], 0) / rows.length
    const tufts = tuftsOf(turf)

    expect(tufts.filter(([ x, , z ]) => Math.hypot(x + 8, z - 4) < 1.9)).toHaveLength(0)

    const beside = tufts.filter(([ x, , z ]) => x > -13 && x < -5 && Math.abs(z - 12) < RANK_REACH / 3)
    const open   = tufts.filter(([ x, , z ]) => x < -1 && Math.abs(z - 12) > 2 && Math.hypot(x + 8, z - 4) > 6)

    expect(beside.length).toBeGreaterThan(5)
    expect(mean(beside)).toBeGreaterThan(mean(open) * 1.2)
  })

  test('the same frame finds the same blades after the camera has been away', () => {
    const turf = sow()

    turf.update(look(20), SUMMER)

    const before = tuftsOf(turf)

    turf.update(look(9, -12, 8), SUMMER)
    turf.update(look(20), SUMMER)
    expect(tuftsOf(turf)).toEqual(before)

    const other = sow()

    other.update(look(20), SUMMER)
    expect(tuftsOf(other)).toEqual(before)
  })

  test('a frame too wide to show a blade draws none', () => {
    const turf = sow()

    turf.update(look(TURF_FRAME[1]), SUMMER)
    expect(turf.mesh.visible).toBe(false)
  })

  test('grass is taller toward a footprint and never negative', () => {
    expect(rankness(0)).toBe(1)
    expect(rankness(RANK_REACH)).toBe(0)
    for (const patch of [ -1, 0, 1 ])
      expect(tuftHeight(1, 1, patch, 0.5)).toBeGreaterThan(tuftHeight(1, 0, patch, 0.5))
    expect(tuftHeight(0, 0, -1, 0)).toBeGreaterThan(0)
  })

  test('a tuft is rooted, unit tall and drawn from both sides', () => {
    const geometry = bladeTuft(createSeededRng(3))
    const position = geometry.getAttribute('position')
    const heights  = Array.from({ length: position.count }, (_, k) => position.getY(k))

    expect(geometry.getIndex()?.count).toBe(TUFT_BLADES * 6)
    expect(Math.min(...heights)).toBe(0)
    expect(Math.max(...heights)).toBeLessThanOrEqual(1)
  })

  test('the corn closes over its field, stays inside it, and lies downwind', () => {
    const corn = sowCorn()

    corn.update(look(8, 0, -10), SUMMER)

    const clumps = tuftsOf(corn)
    const m      = corn.mesh.instanceMatrix.array
    const inner  = clumps.filter(([ x, , z ]) => Math.abs(x) < 2 && Math.abs(z + 10) < 2)

    expect(inner.length / 16).toBeGreaterThan(12)
    for (const [ index, [ , y, z, tall ]] of clumps.entries()) {
      expect(z).toBeLessThan(-4)
      expect(Math.abs(y - z * 0.1)).toBeLessThan(0.03)
      expect(tall).toBeLessThan(CORN_TALL * 1.3)
      expect(m[index * 16 + 4]).toBeGreaterThan(0)
    }

    const again = sowCorn()

    again.update(look(8, 0, -10), SUMMER)
    expect(tuftsOf(again)).toEqual(clumps)
  })

  test('the grass gives way to the corn', () => {
    const count = (stand: Stand): number => {
      stand.update(look(16, -8, -10), SUMMER)
      return tuftsOf(stand).filter(([ , , z ]) => z < -4).length
    }

    expect(count(sow(claim as () => number))).toBeLessThan(count(sow()) * 0.6)
  })

  test('a clump is four triangles a stalk, seen from both sides', () => {
    expect(cornClump(createSeededRng(3), { straw: '#fff', ear: '#fff' }).getIndex()?.count).toBe(CLUMP_STALKS * 4 * 6)
  })

  test('the snow buries the grass where it stands, and the thaw gives back the same blades', () => {
    const turf = sow()

    turf.update(look(24), SUMMER)

    const summer = tuftsOf(turf)

    turf.update(look(24), { phase: 0, snow: 0.85 })

    const winter = tuftsOf(turf)
    const mean   = (rows: number[][]): number => rows.reduce((sum, row) => sum + row[3], 0) / rows.length

    expect(winter.length).toBeLessThan(summer.length)
    expect(mean(winter)).toBeLessThan(mean(summer) * (1 - TURF_BURIED) * 1.2)
    turf.update(look(24), SUMMER)
    expect(tuftsOf(turf)).toEqual(summer)
  })

  test('the corn is cut to stubble in the autumn and is gone under the snow', () => {
    expect(cornStature(0.5)).toBe(1)
    expect(cornStature(0.8)).toBeCloseTo(STUBBLE, 9)
    expect(cornStature(0.999)).toBeCloseTo(cornStature(0), 9)
    expect(cornStature(0.28)).toBeCloseTo(0, 9)

    const corn = sowCorn()

    corn.update(look(8, 0, -10), { phase: 0, snow: 0.85 })
    expect(corn.mesh.visible).toBe(false)
  })
})
