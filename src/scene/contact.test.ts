import { describe, expect, test } from 'bun:test'
import { BoxGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { CONTACT_RADIUS, binOccluders, contactWindow, gatherOccluders, sweepOf } from './contact.ts'
import type { Sweep } from './contact.ts'
import {
  CONTACT_CELLS, CONTACT_SLOTS, blockShade, blockSun, capsuleShade, capsuleSun, contactGlsl, crownShade, crownSun, footprintDistance,
} from './props/caster-light.ts'
import { CASTER_STRIDE, caster, crownCaster, isBlock, isCrown, moveCaster, propCaster } from './props/casters.ts'
import { resolvePalette } from './props/palette.ts'
import { buildFarProp, buildProp } from './props/index.ts'
import { createSeededRng } from 'threejs-scene'
import { SEAT_HEIGHT, seatShade } from './sky-occlusion.ts'


const UP          = [ 0, 1, 0 ]
const DARK: Sweep = [ 0, 0 ]
const bins        = (): Float32Array => new Float32Array(CONTACT_CELLS * CONTACT_CELLS * CONTACT_SLOTS * CASTER_STRIDE)
const ball        = (x: number, y: number, z: number, r: number): number[] => caster([ x, y, z ], [ x, y, z ], r)

describe('contact shade', () => {
  test('the ground at a stone\'s foot loses sky, and a stride off it keeps nearly all', () => {
    const stone = ball(0, 0.5, 0, 0.5)
    const foot  = capsuleShade([ 0.6, 0, 0 ], UP, stone)
    const away  = capsuleShade([ 3, 0, 0 ], UP, stone)

    expect(foot).toBeLessThan(0.82)
    expect(away).toBeGreaterThan(0.97)
    expect(foot).toBeLessThan(away)
  })

  test('a stone does not shade itself: its own surface and anything turned away keep the sky', () => {
    const stone = ball(0, 0.5, 0, 0.5)

    expect(capsuleShade([ 0.5, 0.5, 0 ], [ 1, 0, 0 ], stone)).toBe(1)
    expect(capsuleShade([ 1.2, 0.5, 0 ], [ 1, 0, 0 ], stone)).toBe(1)
  })

  test('a stone casts a shadow on the ground away from the sun, crisp at its foot and none behind the light', () => {
    const stone = ball(0, 0.5, 0, 0.5)
    const sun   = [ Math.SQRT1_2, Math.SQRT1_2, 0 ]

    expect(capsuleSun([ -0.5, 0, 0 ], sun, stone)).toBeLessThan(0.1)
    expect(capsuleSun([ 1.5, 0, 0 ], sun, stone)).toBe(1)
    expect(capsuleSun([ -0.5, 0, 3 ], sun, stone)).toBe(1)
  })

  test('a fence span shades and shadows its whole length, and its rails let the rest through', () => {
    const span  = caster([ -1.5, 0.6, 0 ], [ 1.5, 0.6, 0 ], 0.6, 0.32)
    const dyke  = caster([ -1.5, 0.6, 0 ], [ 1.5, 0.6, 0 ], 0.6, 1)
    const sun   = [ 0, Math.SQRT1_2, -Math.SQRT1_2 ]
    const under = [ 1.2, 0, 0.8 ]

    expect(capsuleShade([ 1.2, 0, 0.7 ], UP, span)).toBeLessThan(1)
    expect(capsuleSun(under, sun, dyke)).toBeLessThan(0.1)
    expect(capsuleSun(under, sun, span)).toBeCloseTo(1 - 0.32 * (1 - capsuleSun(under, sun, dyke)), 6)
    expect(capsuleSun([ 4, 0, 0.8 ], sun, dyke)).toBe(1)
  })

  test('a capsule of no length is the ball it always was', () => {
    const sun = [ Math.SQRT1_2, Math.SQRT1_2, 0 ]
    const p   = [ -0.7, 0, 0.3 ]

    expect(capsuleSun(p, sun, ball(0, 0.5, 0, 0.5))).toBeCloseTo(capsuleSun(p, sun, caster([ 0, 0.5, 0 ], [ 0, 0.5, 0 ], 0.5)), 9)
    expect(capsuleShade([ 0.8, 0, 0 ], UP, ball(0, 0.5, 0, 0.5))).toBeLessThan(0.9)
  })

  test('the seat darkens the foot of a wall and nothing that faces the sky or stands clear', () => {
    expect(seatShade(0, 0)).toBeLessThan(0.5)
    expect(seatShade(0, 1)).toBe(1)
    expect(seatShade(SEAT_HEIGHT, 0)).toBe(1)
  })
})

describe('the bins', () => {
  test('the window is snapped to whole cells and covers a frame several view heights deep', () => {
    const a = contactWindow(3.1, -2.2, 10)
    const b = contactWindow(3.1 + a.cell * 0.2, -2.2, 10)

    expect(a).toEqual(b)
    expect(a.cell * CONTACT_CELLS).toBeGreaterThan(30)
  })

  test('a cell holds at most its slots, largest first, and a sphere outside the window is never binned', () => {
    const window = contactWindow(0, 0, 10)
    const near   = [ 0.3, 0.6, 0.4, 0.31, 0.32, 0.33, 0.34 ].flatMap(r => ball(0.1, r, 0.1, r))
    const far    = ball(400, 0.5, 400, 0.5)
    const all    = new Float32Array([ ...near, ...far ])
    const into   = bins()
    const binned = binOccluders(all, window, DARK, into)
    const column = Math.floor((0.1 - window.x) / window.cell)
    const row    = Math.floor((0.1 - window.z) / window.cell)
    const at     = (row * CONTACT_CELLS + column) * CONTACT_SLOTS * 8

    expect(binned).toBe(7)
    expect(into[at + 3]).toBeCloseTo(0.6, 6)
    expect(into[at + 11]).toBeCloseTo(0.4, 6)
    expect([ 0, 1, 2, 3, 4, 5 ].map(k => into[at + k * 8 + 3]).every(r => r > 0.305)).toBe(true)
    expect(into.some((value, index) => index % 8 === 0 && value === 400)).toBe(false)
  })

  test('binning is a pure function of the spheres and the window', () => {
    const all    = new Float32Array(Array.from({ length: 400 }, (_, i) => ball(i * 37 % 23 - 11, 0.4, i * 53 % 19 - 9, 0.2 + i % 7 * 0.1)).flat())
    const window = contactWindow(0, 0, 12)
    const a      = bins()
    const b      = new Float32Array(a.length)

    binOccluders(all, window, DARK, a)
    binOccluders(all, window, DARK, b)

    expect(a).toEqual(b)
  })
})

describe('the candidates', () => {
  test('every placed instance is a sphere, a moving flock and a tuft are not', () => {
    const material = new MeshBasicMaterial()
    const stones   = new InstancedMesh(new BoxGeometry(1, 0.8, 1), material, 2)
    const flock    = new InstancedMesh(new BoxGeometry(1, 1, 1), material, 2)
    const tuft     = new Mesh(new BoxGeometry(0.05, 0.1, 0.05), material)

    stones.setMatrixAt(0, new Matrix4().makeTranslation(2, 0.4, 0))
    stones.setMatrixAt(1, new Matrix4().makeTranslation(-2, 0.4, 0))
    flock.instanceMatrix.setUsage(DynamicDrawUsage)

    const spheres = gatherOccluders([ stones, flock, tuft ])

    expect(spheres.length).toBe(16)
    expect(spheres[0]).toBeCloseTo(2, 6)
    expect(spheres[3]).toBeGreaterThanOrEqual(CONTACT_RADIUS[0])
    expect(spheres[3]).toBeLessThanOrEqual(CONTACT_RADIUS[1])
  })

  test('a mesh that carries its own casters gives those, moved with it, and not its box', () => {
    const steading = new Mesh(new BoxGeometry(40, 2, 40), new MeshBasicMaterial())

    steading.userData.casters = caster([ 0, 0.5, 0 ], [ 3, 0.5, 0 ], 0.5, 0.3)
    steading.position.set(10, 0, 0)
    steading.updateMatrixWorld()

    const casters = gatherOccluders([ steading ])

    expect(casters.length).toBe(8)
    expect(casters[0]).toBeCloseTo(10, 6)
    expect(casters[4]).toBeCloseTo(13, 6)
    expect(casters[7]).toBeCloseTo(0.3, 6)
  })

  test('the sun\'s half compiles only where there is no shadow map', () => {
    expect(contactGlsl(true)).toContain('toSun')
    expect(contactGlsl(false)).not.toContain('along')
  })
})

describe('blocks', () => {
  // A house 8 m by 6 m, 5 m tall, standing on the origin, turned 0.6 rad by its placing matrix.
  const turn  = new Matrix4().makeRotationY(0.6)
    .setPosition(10, 0, -4)
  const house = propCaster(new BoxGeometry(8, 5, 6).translate(0, 2.5, 0), turn)
  const world = (x: number, y: number, z: number): number[] => new Vector3(x, y, z).applyMatrix4(turn)
    .toArray()
  const up    = [ 0, 1, 0 ]

  test('a building-sized prop is a block, and a fence post is not', () => {
    expect(isBlock(house)).toBe(true)
    expect(isBlock(propCaster(new BoxGeometry(0.2, 1.2, 0.2), new Matrix4()))).toBe(false)
  })

  test('the ground at a wall\'s foot gives up about half its sky, and it comes back with distance', () => {
    const foot = blockShade(world(4.05, 0, 0), up, house)
    const near = blockShade(world(6, 0, 0), up, house)
    const far  = blockShade(world(30, 0, 0), up, house)

    expect(foot).toBeLessThan(0.62)
    expect(foot).toBeGreaterThan(0.45)
    expect(near).toBeGreaterThan(foot)
    expect(far).toBeGreaterThan(0.98)
  })

  test('the block\'s own walls, eaves and roof take nothing from it', () => {
    expect(blockShade(world(4, 1, 0), [ Math.cos(0.6), 0, -Math.sin(0.6) ], house)).toBe(1)
    expect(blockShade(world(1, 6, 0), up, house)).toBe(1)
    expect(blockSun(world(4, 1, 0), [ 0.6, 0.6, 0.52 ], house)).toBe(1)
  })

  test('the sun throws the block on the ground behind it, softly at its edge, and lights the ground in front', () => {
    const toSun  = new Vector3(1, 1, 0).normalize()
      .applyMatrix4(new Matrix4().makeRotationY(0.6))
      .toArray()
    const behind = blockSun(world(-6, 0, 0), toSun, house)
    const front  = blockSun(world(6, 0, 0), toSun, house)
    const edge   = blockSun(world(-6, 0, 3), toSun, house)

    expect(behind).toBeLessThan(0.05)
    expect(front).toBe(1)
    expect(edge).toBeGreaterThan(behind)
    expect(edge).toBeLessThan(1)
  })

  test('a block moved by a mesh keeps its turn', () => {
    const local = propCaster(new BoxGeometry(8, 5, 6).translate(0, 2.5, 0), new Matrix4())
    const moved = moveCaster(local, 0, turn)

    for (let k = 0; k < CASTER_STRIDE; k += 1)
      expect(moved[k]).toBeCloseTo(house[k], 6)
  })
})

describe('crowns', () => {
  const spruce = crownCaster({ foot: 0.35, top: 4.8, radius: 1.15, leaf: 0.95 })
  const sun    = [ Math.SQRT1_2, Math.SQRT1_2, 0 ]

  test('a tree throws its height on the ground away from the sun, deep in the middle and thin at the rim', () => {
    const middle = crownSun([ -2, 0, 0 ], sun, spruce)
    const rim    = crownSun([ -2, 0, 0.55 ], sun, spruce)

    expect(middle).toBeLessThan(0.25)
    expect(rim).toBeGreaterThan(middle)
    expect(crownSun([ -2, 0, 1.4 ], sun, spruce)).toBe(1)
    expect(crownSun([ 2, 0, 0 ], sun, spruce)).toBe(1)
    expect(crownSun([ -6, 0, 0 ], sun, spruce)).toBe(1)
  })

  test('a spray on the lit side of its own tree keeps the sun, one on the far side gives it up but is never black', () => {
    const lit  = crownSun([ 0.8, 1.6, 0 ], sun, spruce)
    const back = crownSun([ -0.8, 1.6, 0 ], sun, spruce)

    expect(lit).toBeGreaterThan(0.85)
    expect(back).toBeLessThan(lit)
    expect(back).toBeGreaterThan(0.3)
  })

  test('a spire\'s shadow narrows to its tip and a round head\'s does not start at its foot', () => {
    const round = crownCaster({ foot: 1, top: 4, radius: 1.1, round: true, leaf: 0.95 })

    expect(crownSun([ -0.9, 0, 0.6 ], sun, spruce)).toBeLessThan(1)
    expect(crownSun([ -4, 0, 0.6 ], sun, spruce)).toBe(1)
    expect(crownSun([ -2.5, 0, 0.6 ], sun, round)).toBeLessThan(0.6)
    expect(crownSun([ -0.5, 0, 0 ], sun, round)).toBeGreaterThan(crownSun([ -2.5, 0, 0 ], sun, round))
  })

  test('it shades the sky over the ground at its foot, and its footprint is its trunk', () => {
    expect(crownShade([ 1.3, 0, 0 ], UP, spruce)).toBeLessThan(0.9)
    expect(crownShade([ 12, 0, 0 ], UP, spruce)).toBeGreaterThan(0.98)
    expect(footprintDistance(1, 0, spruce)).toBeCloseTo(1, 6)
  })

  test('every growing tree carries a crown near its own size in both forms, and an instance scales it', () => {
    const palette = resolvePalette()

    for (const name of [ 'spruce', 'pine', 'birch', 'sapling' ] as const) {
      const near = buildProp(name, createSeededRng(3), palette)
      const far  = buildFarProp(name, createSeededRng(3), palette)
      const own  = near.userData.casters as number[]

      near.computeBoundingBox()

      const { min, max } = near.boundingBox!
      const wide         = Math.max(max.x - min.x, max.z - min.z) / 2

      expect(isCrown(own)).toBe(true)
      expect(far?.userData.casters).toEqual(own)
      expect(Math.abs(own[5] - max.y)).toBeLessThan(0.6)
      expect(own[3] / wide).toBeGreaterThan(0.6)
      expect(own[3] / wide).toBeLessThan(1.3)
      expect(moveCaster(own, 0, new Matrix4().makeScale(2, 2, 2))[3]).toBeCloseTo(own[3] * 2, 6)
    }
  })

  test('a crown is binned down its shadow and not up-sun of it, and the sweep ends with the light', () => {
    const window = contactWindow(0, 0, 10)
    const into   = bins()
    const held   = (x: number, z: number): number =>
      into[(Math.floor((z - window.z) / window.cell) * CONTACT_CELLS + Math.floor((x - window.x) / window.cell)) * CONTACT_SLOTS * CASTER_STRIDE + 3]

    binOccluders(new Float32Array(spruce), window, sweepOf(sun), into)

    expect(held(-4, 0)).toBeGreaterThan(1)
    expect(held(4, 0)).toBe(0)
    expect(held(-4, 4)).toBe(0)
    expect(sweepOf([ 0.9, -0.1, 0 ])).toEqual([ 0, 0 ])
    expect(Math.abs(sweepOf([ 1, 0.01, 0 ])[0])).toBe(4)
  })
})
