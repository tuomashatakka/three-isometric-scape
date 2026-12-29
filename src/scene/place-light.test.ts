import { describe, expect, test } from 'bun:test'
import { BoxGeometry, BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import type { BufferGeometry } from 'three'
import { CARD_GREY } from './exposure.ts'
import { rasterise, skyGrid } from './height-raster.ts'
import { PLACE_AHEAD, bakePlace } from './place-light.ts'
import { bakeSky } from './sky-bake.ts'


const material = new MeshBasicMaterial()
const grid     = skyGrid(96, 32)

type Rgb = readonly [number, number, number]

const RED: Rgb   = [ 0.25, 0.04, 0.02 ]
const GOLD: Rgb  = [ 0.5, 0.36, 0.12 ]
const GREEN: Rgb = [ 0.1, 0.16, 0.05 ]

function painted (geometry: BufferGeometry, colour: (x: number) => Rgb): BufferGeometry {
  const at    = geometry.getAttribute('position')
  const paint = new Float32Array(at.count * 3)

  for (let index = 0; index < at.count; index += 1)
    paint.set(colour(at.getX(index)), index * 3)

  geometry.setAttribute('color', new BufferAttribute(paint, 3))
  return geometry
}

/** A 60 m island, green to the west and corn to the east, in a sea at zero. */
const island = new Mesh(painted(
  new PlaneGeometry(60, 60, 60, 60).rotateX(-Math.PI / 2)
    .translate(0, 1, 0),
  x => x < 0 ? GREEN : GOLD,
), material)
const barn = new Mesh(painted(new BoxGeometry(9, 5, 9, 6, 6, 6).translate(-15, 3.5, 0), () => RED), material)

function read (data: Uint8Array, half: 0 | 1, x: number, z: number): number[] {
  const column = Math.floor((x - grid.minX) / grid.span * grid.size)
  const row    = Math.floor((z - grid.minZ) / grid.span * grid.size) + half * grid.size

  return [ 0, 1, 2 ].map(channel => (data[(row * grid.size + column) * 4 + channel] / 255) ** 2)
}

describe('place light', () => {
  const { data } = bakePlace(grid, [ island ], [ barn ], 0)

  test('the floor is the colour of the ground there, and dark over the sea', () => {
    for (const [ x, colour ] of [[ -15, GREEN ], [ 15, GOLD ]] as const)
      for (const [ channel, value ] of read(data, 0, x, 15).entries())
        expect(value).toBeCloseTo(colour[channel], 1)

    expect(Math.max(...read(data, 0, 42, 42))).toBeLessThan(0.07)
  })

  test('a red barn reddens what stands beside it, and an empty field is the grey card', () => {
    const [ r, g ] = read(data, 1, -15, 6)

    expect(r / g).toBeGreaterThan(2)
    for (const value of read(data, 1, 20, 20))
      expect(value).toBeCloseTo(CARD_GREY, 2)
  })

  test('an instance is dealt out like the mesh it stands for', () => {
    const one = new InstancedMesh(barn.geometry.clone().translate(15, 0, 0), material, 1)

    one.setMatrixAt(0, new Matrix4().makeTranslation(-15, 0, 0))

    // The whole of it lands on the cell its origin is in, so only the hue is held.
    const [ r, g ] = read(bakePlace(grid, [ island ], [ one ], 0).data, 1, -15, 0)

    expect(r / g).toBeGreaterThan(2)
  })

  test('a wall read out in front of itself is not shaded by its own building', () => {
    const fine   = skyGrid(64, 64)
    const ground = new Float32Array(64 * 64)
    const top    = ground.slice()

    rasterise(fine, new BoxGeometry(12, 5, 12).translate(0, 2.5, 0), new Matrix4(), { top })

    const sky  = bakeSky(fine, ground, top).data
    const seen = (x: number): number => sky[(32 * 64 + Math.floor(x + 32)) * 4] / 255

    expect(seen(6.5)).toBeLessThan(0.6)
    expect(seen(6.5 + PLACE_AHEAD)).toBeGreaterThan(0.9)
  })

  test('the bake is a pure function of the meshes', () => {
    expect(bakePlace(grid, [ island ], [ barn ], 0).data).toEqual(data)
  })
})
