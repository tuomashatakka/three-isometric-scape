import { describe, expect, test } from 'bun:test'
import { MeshStandardMaterial, Vector3 } from 'three'
import { SCAPE_CONFIG } from '../config.ts'
import type { ScapeConfig } from '../config.ts'
import { SHORE_STEPS, patchReach, surveyFarShore } from './farshore.ts'
import { SKYLINE_RINGS, SPLASH_ZONE, createFarShore, inletAt, littoral, plateauAt, sectionAt, skylineSubdivision } from './skyline.ts'


const material = new MeshStandardMaterial()
const shore    = surveyFarShore(SCAPE_CONFIG)
const mesh     = createFarShore(SCAPE_CONFIG, shore, material)!
const position = mesh.geometry.getAttribute('position')
const normal   = mesh.geometry.getAttribute('normal')
const indices  = mesh.geometry.getIndex()!

const { farShore, terrain } = SCAPE_CONFIG
const seabed                = terrain.waterLevel - terrain.seabedDrop
const RINGS                 = SKYLINE_RINGS

/** Every vertex, with the bearing and radius it was swept at. */
function* swept (): Generator<{ at: number, ring: number, radius: number, y: number, bearing: number }> {
  for (let at = 0; at < position.count; at += 1) {
    const x = position.getX(at)
    const z = position.getZ(at)

    yield {
      at,
      ring:    at % RINGS,
      radius:  Math.hypot(x, z),
      y:       position.getY(at),
      bearing: Math.atan2(z, x),
    }
  }
}

describe('the far coast, as geometry', () => {
  test('one mesh, a fixed ring count a bearing, and nothing per frame', () => {
    expect(position.count).toBe(SHORE_STEPS * RINGS)
    expect(indices.count / 3).toBe(SHORE_STEPS * (RINGS - 1) * 2)
    expect(mesh.material).toBe(material)
    expect(mesh.matrixAutoUpdate).toBe(false)
  })

  test('it casts no shadow and receives none', () => {
    // The sun's shadow camera is fitted to the ground the view can see. A
    // two-kilometre ring of mountains in the caster list would open that fit
    // up and spend the islands' shadow resolution on a thing the air has half
    // dissolved.
    expect(mesh.castShadow).toBe(false)
    expect(mesh.receiveShadow).toBe(false)
  })

  test('no face is wound to look at the seabed', () => {
    // The claim the winding rule makes, as a fact about the buffer. A face
    // turned over is a face the sun cannot reach, the snow line cannot whiten
    // and the depth test draws from behind — and from this camera it reads as
    // a hole in the land rather than as an error.
    for (let at = 0; at < normal.count; at += 1)
      expect(normal.getY(at)).toBeGreaterThanOrEqual(-1e-6)
  })

  test('every triangle that has any area has it facing up', () => {
    const a    = new Vector3()
    const b    = new Vector3()
    const c    = new Vector3()
    const edge = new Vector3()
    const face = new Vector3()

    for (let tri = 0; tri < indices.count; tri += 3) {
      a.fromBufferAttribute(position, indices.getX(tri))
      b.fromBufferAttribute(position, indices.getX(tri + 1))
      c.fromBufferAttribute(position, indices.getX(tri + 2))
      face.copy(b).sub(a)
        .cross(edge.copy(c).sub(a))

      if (face.length() > 1e-3)
        expect(face.y).toBeGreaterThan(0)
    }
  })

  test('nothing it draws stands over the archipelago', () => {
    // The same claim as the survey's, one level down: the survey can be right
    // about where the coast stands and the sweep can still put a vertex
    // somewhere else. This is the one that would have caught it.
    for (const vertex of swept())
      expect(vertex.radius).toBeGreaterThan(patchReach(SCAPE_CONFIG, vertex.bearing))
  })

  test('the land runs past the corner of the widest frame the camera has', () => {
    // A coast with a visible outside edge is worse than no coast. The rim has
    // to clear the half-diagonal of a frame at `camera.maxViewSize`, on every
    // bearing that carries land.
    const corner = SCAPE_CONFIG.camera.maxViewSize * 0.5 * Math.SQRT2

    for (const vertex of swept())
      if (vertex.ring === RINGS - 1 && shore.samples[Math.floor(vertex.at / RINGS)].land > 0.5)
        expect(vertex.radius).toBeGreaterThan(corner)
  })

  test('a sound is on the seabed, not a bar across the way out', () => {
    // How the first build failed: the collapsed cross-section sat three metres
    // under mean water, which is inside the lake's depth tint, and every sound
    // drew as a pale bank straight across itself.
    for (const vertex of swept()) {
      const sample = shore.samples[Math.floor(vertex.at / RINGS)]

      if (sample.land === 0) {
        expect(vertex.y).toBeCloseTo(seabed, 3)
        expect(vertex.radius).toBeCloseTo(sample.distance, 2)
      }
    }
  })

  test('the relief only carves — nothing stands over the surveyed summit', () => {
    // Spurs stand at the surveyed height and the gullies are cut down from
    // it, so the summit is the survey's and a lamp placed on the face is never
    // inside a hill that grew after it was placed. And it does stand: a carve
    // that took the top off the range would be a range of hills.
    const highest = Math.max(...[ ...swept() ].map(vertex => vertex.y))
    const summit  = terrain.waterLevel + (shore.summit?.crest ?? 0)

    expect(highest).toBeLessThanOrEqual(summit + 1e-3)
    expect(highest).toBeGreaterThan(terrain.waterLevel + (shore.summit?.crest ?? 0) * 0.8)
  })

  test('the coastline wanders rather than following a ring', () => {
    // Where the ground first crosses mean water, as a share of the way up the
    // face, on every bearing that stands. The four-ring sweep put it at one
    // share everywhere — a coast drawn with a compass. Bays push it well up
    // the face in places and leave it at the foot in others.
    const crossings: number[] = []

    for (const sample of shore.samples) {
      if (sample.land < 1)
        continue

      let u = -1

      while (u < 0 && sectionAt(SCAPE_CONFIG, sample, u).y < terrain.waterLevel)
        u += 0.01

      crossings.push(u)
    }

    expect(Math.max(...crossings) - Math.min(...crossings)).toBeGreaterThan(0.2)
  })

  test('the side of a sound is arms and headlands, not a cut along a bearing', () => {
    // Across one sound's land side, the bearing at which the ground leaves the
    // water, ring by ring inland. A ruler has one answer for every ring.
    const spans = shore.headlands.map(run => {
      const first = Math.round(run.from)
      const edges = Array.from({ length: 8 }, (_, step) => {
        const ring = RINGS - 9 + step

        for (let along = 0; along < run.arc; along += 1)
          if (position.getY((first + along) % SHORE_STEPS * RINGS + ring) > terrain.waterLevel)
            return along
        return run.arc
      })

      return Math.max(...edges) - Math.min(...edges)
    })

    expect(Math.max(...spans)).toBeGreaterThan(5)
  })

  test('an inlet only carves, never at the seaward foot, and never far from a sound', () => {
    for (let step = 0; step < 200; step += 1) {
      const x = 700 + step * 9
      const z = step * 13 - 900

      expect(inletAt(x, z, 1, step % 30, farShore.taper, 7)).toBeWithin(0, 1 + 1e-9)
      expect(inletAt(x, z, -1, farShore.taper, farShore.taper, 7)).toBe(1)
      expect(inletAt(x, z, 2, 40, farShore.taper, 7)).toBe(1)
    }
  })

  test('the toe is under water at the bottom of a spring tide', () => {
    // The toe is derived from the tide rather than a knob: half of
    // `tide.range` is as far down as the sea ever goes.
    const spring = terrain.waterLevel - SCAPE_CONFIG.tide.range * 0.5

    for (const vertex of swept())
      if (vertex.ring === 0)
        expect(vertex.y).toBeLessThan(spring)
  })

  test('the same seed gives the same buffer, byte for byte', () => {
    const again = createFarShore(SCAPE_CONFIG, surveyFarShore(SCAPE_CONFIG), material)!

    expect(again.geometry.getAttribute('position').array)
      .toEqual(position.array as Float32Array)
    expect(again.geometry.getAttribute('color').array)
      .toEqual(mesh.geometry.getAttribute('color').array as Float32Array)
  })

  test('the tiers that draw fine terrain draw the coast finely, and mobile as before', () => {
    expect(skylineSubdivision(60)).toBe(1)
    expect(skylineSubdivision(84)).toBe(1)
    expect(skylineSubdivision(208)).toBe(3)
    expect(skylineSubdivision(288)).toBe(4)

    const fine = createFarShore(SCAPE_CONFIG, shore, material, 3)!
    expect(fine.geometry.getAttribute('position').count).toBe(SHORE_STEPS * 3 * RINGS)
  })

  test('the hinterland forgets the skyline — no summit is extruded inland as a spoke', () => {
    // The claim behind the streaks' fix, about the buffer: on bearings with
    // all their land, the height at the rim does not follow the crest. When it
    // was the crest times a share the two correlated at 1.
    const crest: number[] = []
    const rim:   number[] = []

    for (let step = 0; step < SHORE_STEPS; step += 1) {
      const sample = shore.samples[step]

      if (sample.land < 0.999)
        continue

      crest.push(sample.crest)
      rim.push(position.getY(step * RINGS + RINGS - 1))
    }

    const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length
    const mc   = mean(crest)
    const mr   = mean(rim)
    let cov = 0
    let vc  = 0
    let vr  = 0

    crest.forEach((value, at) => {
      cov += (value - mc) * (rim[at] - mr)
      vc  += (value - mc) ** 2
      vr  += (rim[at] - mr) ** 2
    })

    expect(crest.length).toBeGreaterThan(SHORE_STEPS / 4)
    expect(Math.abs(cov / Math.sqrt(vc * vr))).toBeLessThan(0.5)
  })

  test('the plateau behind the coast stays inside its band, and is deterministic', () => {
    for (let at = 0; at < 200; at += 1) {
      const x = Math.cos(at) * (1800 + at * 3)
      const z = Math.sin(at) * (1800 + at * 3)
      const p = plateauAt(x, z, SCAPE_CONFIG.seed)

      expect(p).toBeGreaterThanOrEqual(0.42 - 1e-9)
      expect(p).toBeLessThanOrEqual(0.74 + 1e-9)
      expect(plateauAt(x, z, SCAPE_CONFIG.seed)).toBe(p)
    }
  })

  test('a scape with no far coast draws nothing at all', () => {
    const open: ScapeConfig = { ...SCAPE_CONFIG, farShore: { ...farShore, rise: 0 }}

    expect(createFarShore(open, surveyFarShore(open), material)).toBeNull()
  })
})


describe('the littoral', () => {
  const half = SCAPE_CONFIG.tide.range * 0.5

  test('weed and wet rock below the low-water mark, scoured rock above it, turf past the splash zone', () => {
    expect(littoral(-half - 1, half).wet).toBe(1)
    expect(littoral(1, half)).toEqual({ wet: 0, bare: 1 })
    expect(littoral(SPLASH_ZONE * 1.5, half)).toEqual({ wet: 0, bare: 0 })
  })

  test('the far coast is no darker at the waterline than one ring up: no ink line', () => {
    const colour = mesh.geometry.getAttribute('color')
    const water  = SCAPE_CONFIG.terrain.waterLevel
    let shoreLuma  = 0
    let shoreCount = 0
    let landLuma   = 0
    let landCount  = 0

    for (let at = 0; at < position.count; at += 1) {
      const above = position.getY(at) - water
      const luma  = colour.getX(at) * 0.3 + colour.getY(at) * 0.6 + colour.getZ(at) * 0.1

      if (above > 0.5 && above < SPLASH_ZONE) {
        shoreLuma += luma
        shoreCount += 1
      }
      else if (above > SPLASH_ZONE * 2 && above < SPLASH_ZONE * 6) {
        landLuma += luma
        landCount += 1
      }
    }

    expect(shoreCount).toBeGreaterThan(0)
    expect(shoreLuma / shoreCount).toBeGreaterThan(landLuma / Math.max(1, landCount))
  })
})
