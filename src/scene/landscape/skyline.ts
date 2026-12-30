import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three'
import { smoothstep } from 'threejs-scene'
import type { Material } from 'three'
import type { ScapeConfig } from '../config.ts'
import { valueNoise } from '../noise.ts'
import { massifAlpha } from '../props/massif.ts'
import { SHORE_STEPS, ringNoise } from './farshore.ts'
import type { FarShore, ShoreSample } from './farshore.ts'


/**
 * The far coast, as one static mesh — a mountain range, not a band.
 *
 * ## a coast, not a reef
 *
 * The cross-section runs from a toe under the water, up the seaward face to the
 * coastal ridge, down into a vale and back up to an outer rim past the corner
 * of the widest frame the camera has. A cross-section that came back down into
 * the water behind the ridge would be an island: what makes a far shore a far
 * shore is that *the sea ends*. `farShore.hinterland` is how far out the rim is.
 *
 * ## a range, not a cutout
 *
 * The first coast was four rings a bearing — toe, ridge, vale, rim — and from
 * the archipelago frame that is a smooth cardboard collar with a clean outline
 * at the water: no spur, no gully, no summit, and a coastline drawn with a
 * compass. Two things make a range read as one from a kilometre off, and this
 * sweep now has both:
 *
 * - **relief that runs down the slopes.** {@link reliefAt} is ridged value
 *   noise in *world* space, so it has no seam at due east and no spokes along
 *   the bearings, and it only ever *carves*: spurs stand at the surveyed
 *   height and the gullies between them are cut down from it. The summit is
 *   therefore never higher than the survey says, and a shore light placed on
 *   the face can never be inside a hill that was not there when it was placed.
 * - **a waterline that wanders.** {@link bayAt} drops the foot of the face
 *   under the sea in patches, so the coastline is where the ground happens to
 *   cross the water rather than a ring a fixed share of the way up. The rings
 *   are packed toward the toe ({@link FACE}) because that is where the
 *   coastline is decided.
 *
 * ## the sounds cost a few triangles rather than a branch
 *
 * Where the sea runs out the survey's `land` falls to zero, and every radial
 * offset and every height is scaled by it toward the seabed, so an open bearing
 * collapses to a single point on the bottom. The strip stays one unbroken ring
 * and the index buffer a loop with no special case.
 *
 * ## what it is made of
 *
 * The shared `ground` material: no program, uniform or texture of its own. It
 * picks up the fog, the snow line, the wet pass and the cloud shadow for
 * nothing. It casts no shadow and receives none — a kilometre-wide ring in the
 * caster list would spend the islands' shadow resolution on a thing the air has
 * half dissolved.
 */

/**
 * Where each ring stands, as a multiple of the half-width between the toe and
 * the ridge (`-1` is the toe, `0` the ridge, {@link VALE} the vale floor), and
 * then {@link INLAND} more spread out to the rim, which `farShore.hinterland`
 * places per bearing.
 *
 * Packed toward the toe: the coastline is decided in the first fifth of the
 * face, and a face drawn in four even steps has one chord where the coast is.
 *
 * Twenty-seven rings, not fifteen. With four rings inland each one was 150 m
 * from the next, and every colour and normal on the hinterland was stretched
 * along the bearing between them: from the archipelago frame the whole coast
 * read as radial brush strokes. Ten inland rings put them ~60 m apart, under
 * the massif's finest octave, and the face rings ~19 m apart, under a stratum.
 */
const VALE   = 1.6
const FACE   = [ -1, -0.92, -0.84, -0.75, -0.66, -0.56, -0.46, -0.35, -0.24, -0.12, 0, 0.18, 0.4, 0.66, 0.95, 1.26, VALE ]
const INLAND = 10
const RINGS  = FACE.length + INLAND

/** The section parameter of one ring, given where this bearing's rim is. */
function ringAt (ring: number, rimU: number): number {
  return ring < FACE.length
    ? FACE[ring]
    : VALE + (rimU - VALE) * (ring - FACE.length + 1) / INLAND
}

/** The vale keeps half the ridge, the rim comes back up to most of it. */
const VALE_HIGH = 0.5
const RIM_HIGH  = 0.86

/** The seaward face is concave — steep under the crest, gentle at the foot. */
const FACE_CURVE = 1.4

/**
 * How deep a gully is cut, as a share of the ground standing above the water
 * there. The ridged noise is ~1 on a spur and falls to 0 in a gully floor.
 */
const GULLY = 0.55

/**
 * The massif's octaves, in metres. Only broad ones: the sweep is a degree a
 * bearing on mobile — 14 m at the crest — and rings ~19 m apart on the face, and
 * a world-space octave finer than about twice that aliases into streaks; 38 m is
 * the finest that holds, and it carries a sixth of the relief.
 */
const MASSIF_SCALES = [ 170, 75, 38 ]
const MASSIF_WEIGHT = [ 0.55, 0.3, 0.15 ]

/**
 * The drainage: gullies down the face, as ridged noise *along the bearing* —
 * periodic by construction, so the ring closes — and wandered sideways by a
 * world-space warp so no gully runs straight. A gully runs downslope, so a
 * pattern that is fine across the face and long down it is the right shape,
 * and it needs fine bearings rather than fine rings. {@link GULLIES} round the
 * whole horizon is about 50 m apart at the crest line: three bearings a gully
 * on the coarsest tier.
 */
const GULLIES = 110
const MEANDER = 1.6

/** The size of a catchment that carries gullies, in metres. */
const GATHER_SCALE = 150

/**
 * How far a bay drops the foot of the face, as a share of the crest, and the
 * feature size of the bays in metres. Sized so the deepest bay reaches about a
 * third of the way up the face before the ground wins.
 */
const BAY       = 0.26
const BAY_SCALE = 46

/** The toe stands this far under the bottom of a spring tide. */
const TOE_MARGIN = 1

/**
 * Bearings per survey sample, from the tier's terrain density. The survey is
 * one degree a step; at the crest line that is 14 m, coarser than the gullies,
 * so the tiers that draw fine terrain draw this finely too. One number for
 * both, for the reason `terrainSegments` and the scatter share one: the far
 * coast is terrain.
 */
export function skylineSubdivision (terrainSegments: number): number {
  return Math.min(4, Math.max(1, Math.round(terrainSegments / 72)))
}

/** The mean of {@link ridged} over a uniform input: ∫(1 − |2v − 1|)² dv. */
const RIDGED_MEAN = 1 / 3

/**
 * The hinterland's own height field, in metres of feature size.
 *
 * Past the ridge the ground used to be the bearing's crest times a share, so
 * every summit and col of the skyline was extruded a kilometre inland as a
 * radial ridge or trough — and from the archipelago frame the whole far coast
 * read as brush strokes along the bearings, whatever the ring count. Inland the
 * ground now forgets its bearing: the crest hands over to a plateau read from
 * world-space noise (the fells behind the coast), which has no spokes because it
 * does not know what a bearing is.
 */
const PLATEAU_SCALE = 460
const PLATEAU_LOW   = 0.42
const PLATEAU_HIGH  = 0.74

/** The fell height behind the coast at one point, as a share of `farShore.rise`. */
export function plateauAt (x: number, z: number, seed: number): number {
  const broad = valueNoise(x / PLATEAU_SCALE, z / PLATEAU_SCALE, seed + 57.3) * 0.7 +
    valueNoise(x / (PLATEAU_SCALE * 0.43), z / (PLATEAU_SCALE * 0.43), seed - 12.9) * 0.3

  return PLATEAU_LOW + (PLATEAU_HIGH - PLATEAU_LOW) * smoothstep(0.2, 0.8, broad)
}

/** Ridged, 0 in a valley floor and 1 on a crest. */
function ridged (value: number): number {
  const fold = 1 - Math.abs(value * 2 - 1)

  return fold * fold
}

/**
 * The relief at one point of the coast, 0 in a gully floor and 1 on a spur.
 * Deterministic, and only ever used to *carve*. `drain` is how much of it is
 * the drainage: all of it on the seaward face, none of it far inland, where a
 * gully kept straight for a kilometre would be a spoke.
 */
export function reliefAt (x: number, z: number, bearing: number, seed: number, drain: number): number {
  // The finest octave holds only where the rings are close (the face): inland
  // they are ~60 m apart, and a 38 m octave sampled there aliases into strokes
  // stretched along the bearing. It fades to its own mean, so nothing rises.
  const massif = MASSIF_SCALES.reduce((sum, scale, octave) => {
    const fine = octave === MASSIF_SCALES.length - 1 ? drain : 1
    const lift = ridged(valueNoise(x / scale, z / scale, seed + octave * 7.13))

    return sum + (lift * fine + RIDGED_MEAN * (1 - fine)) * MASSIF_WEIGHT[octave]
  }, 0)
  const wander = (valueNoise(x / 130, z / 130, seed - 4.4) - 0.5) * MEANDER * Math.PI * 2 / GULLIES
  // A gully is cut where water gathers, not down every bearing: patches of the
  // face carry drainage and the rest is massif, so no stroke runs unbroken
  // from the strand to the vale.
  const gathers = smoothstep(0.35, 0.7, valueNoise(x / GATHER_SCALE, z / GATHER_SCALE, seed + 5.9)) * drain
  const gully   = ridged(ringNoise(bearing + wander, GULLIES, 41.9 + seed * 0.013))

  return massif * (1 - 0.45 * gathers) + gully * 0.45 * gathers
}

/** 0..1 — how far a bay has eaten into the foot of the face here. */
export function bayAt (x: number, z: number, seed: number): number {
  return smoothstep(0.42, 0.82, valueNoise(x / BAY_SCALE, z / BAY_SCALE, seed - 31.7))
}

/**
 * How far an inlet cuts into the land beside a sound, in degrees of arc, and
 * the feature sizes of the cut in metres.
 *
 * A bearing has one share of land from its toe to its rim, so a sound used to
 * open along a bearing: a kilometre of shore as straight as a ruler on both
 * sides of every way out to sea. The sides of a fjord are arms and headlands,
 * so the land gives way in world space. It only ever carves. Neither size goes
 * under twice the inland ring spacing, for the reason {@link MASSIF_SCALES} does not.
 */
const INLET        = 17
const INLET_SCALES = [ 260, 120 ] as const

/** How much of the land the survey gave a point the inlets have left, 0..1. The seaward foot keeps it all: the sea's strip holds that waterline. */
export function inletAt (x: number, z: number, u: number, gap: number, taper: number, seed: number): number {
  const reach = INLET * smoothstep(-0.5, 0.5, u)

  if (gap >= reach + taper)
    return 1

  const cut = valueNoise(x / INLET_SCALES[0], z / INLET_SCALES[0], seed + 71.3) * 0.65 +
    valueNoise(x / INLET_SCALES[1], z / INLET_SCALES[1], seed + 88.1) * 0.35

  return smoothstep(0, Math.max(1e-3, taper), gap - reach * smoothstep(0.25, 0.75, cut))
}

/** One point of the cross-section, in world space. */
export interface SectionPoint {
  x:      number
  y:      number
  z:      number
  radius: number
}

/** Mean water, the toe, and the seabed the sounds collapse to. */
interface Levels {
  water:  number
  toe:    number
  seabed: number
}

function levelsOf (config: ScapeConfig): Levels {
  const { terrain, tide } = config

  return {
    water:  terrain.waterLevel,
    toe:    terrain.waterLevel - tide.range * 0.5 - TOE_MARGIN,
    seabed: terrain.waterLevel - terrain.seabedDrop,
  }
}

/** How much of the crest a ring past the ridge keeps. */
function inlandHigh (u: number, rimU: number): number {
  if (u <= VALE)
    return 1 - (1 - VALE_HIGH) * smoothstep(0, VALE, u)

  return VALE_HIGH + (RIM_HIGH - VALE_HIGH) * smoothstep(VALE, rimU, u)
}

/**
 * The ground at `u` across one bearing's section — the one definition of the
 * far coast's surface. The sweep draws it and `shore-lights.ts` stands its
 * lamps on it, so the two cannot disagree about where the hillside is.
 */
export function sectionAt (
  config: ScapeConfig,
  sample: ShoreSample,
  u:      number,
  out:    SectionPoint = { x: 0, y: 0, z: 0, radius: 0 },
): SectionPoint {
  const { farShore, seed }                 = config
  const { water, toe, seabed }             = levelsOf(config)
  const { bearing, distance, crest, land } = sample
  const half                               = distance * farShore.width * 0.5
  const rimU                               = distance * farShore.hinterland / Math.max(1e-6, half)
  const radius                             = distance + half * Math.min(u, rimU) * land
  const x                                  = Math.cos(bearing) * radius
  const z                                  = Math.sin(bearing) * radius

  let base  = water
  let share = inlandHigh(u, rimU)
  let dip   = 0

  if (u < 0) {
    const s = u + 1
    base  = toe + (water - toe) * s
    share = Math.pow(s, FACE_CURVE)
    dip   = BAY * crest * bayAt(x, z, seed) * (1 - s) * (1 - s)
  }

  // The gullies bite deeper the higher up the face they are — a foot of
  // shingle is not carved the way a summit is.
  const bite   = GULLY * Math.min(1, 0.3 + (u + 1) * 0.7)
  const inland = smoothstep(0, VALE, u)
  const height = crest + (farShore.rise * plateauAt(x, z, seed) - crest) * inland
  const ground = base + height * share * (1 - bite * (1 - reliefAt(x, z, bearing, seed, 1 - smoothstep(-0.2, 0.6, u)))) - dip

  out.x      = x
  out.z      = z
  out.radius = radius
  out.y      = seabed + (ground - seabed) * Math.min(land, inletAt(x, z, u, sample.gap, farShore.taper, seed))
  return out
}

/** Survey samples are a degree apart; the sweep reads between them. */
export function sampleBetween (shore: FarShore, at: number, out: ShoreSample): ShoreSample {
  const first = Math.floor(at)
  const blend = at - first
  const a     = shore.samples[first % SHORE_STEPS]
  const b     = shore.samples[(first + 1) % SHORE_STEPS]

  out.bearing  = at / SHORE_STEPS * Math.PI * 2
  out.distance = a.distance + (b.distance - a.distance) * blend
  out.crest    = a.crest + (b.crest - a.crest) * blend
  out.land     = a.land + (b.land - a.land) * blend
  out.gap      = a.gap + (b.gap - a.gap) * blend
  return out
}

const tones = {
  rock:   new Color(),
  wet:    new Color(),
  splash: new Color(),
  scree:  new Color(),
  forest: new Color(),
  heath:  new Color(),
}
const blend = new Color()

/**
 * Metres above mean water the waves keep the rock bare: the spring tide's half
 * range plus the run-up of an ordinary exposed sea. A rocky shore seen from a
 * kilometre is a pale rim — salt-scoured, lichen-free stone between the weed
 * and the first turf — not a dark one.
 */
export const SPLASH_ZONE = 4.5

/**
 * The littoral at one height above mean water, as two weights: `wet` — weed
 * and wet rock, from the low-water mark down (seen through the sea) — and
 * `bare`, the splash zone the waves scour pale. The tide line itself, a metre
 * or so of black lichen, is narrower than any ring, so it is not drawn: a
 * colour that narrow smeared over a 19 m face ring was the ink line the far
 * coast used to wear in every wide frame.
 */
export interface Littoral {
  wet:  number
  bare: number
}

export function littoral (height: number, tideHalf: number, out: Littoral = { wet: 0, bare: 0 }): Littoral {
  out.wet  = 1 - smoothstep(-tideHalf - 0.5, 0, height)
  out.bare = smoothstep(-tideHalf - 0.5, 0, height) * (1 - smoothstep(SPLASH_ZONE * 0.6, SPLASH_ZONE * 1.4, height))
  return out
}

const shore: Littoral = { wet: 0, bare: 0 }

/**
 * What the ground is made of at one vertex, after the normals are known.
 *
 * The littoral at the water ({@link littoral}); forest over the gentle low ground, broken into
 * stands and heath clearings by world-space noise (the old bearing-swept
 * stands drew spokes at any fine octave); bare rock wherever the face is too
 * steep to hold soil; scree above a treeline that climbs where the stand is
 * thick. No haze: the air between the eye and the ground is `aerial.ts`'s,
 * and a second veil baked into the colour greyed the whole coast twice. What
 * the vertices are too far apart to carry — the gullies, the crowns, the
 * tarns — the fragment draws (`props/massif.ts`).
 */
function groundTone (
  height: number,
  share:  number,
  steep:  number,
  stand:  number,
  crag:   number,
  tideHalf: number,
  out:    Color,
): Color {
  out.lerpColors(tones.heath, tones.forest, smoothstep(0.3, 0.6, stand))

  const treeline = 0.5 + 0.3 * stand
  out.lerp(tones.scree, smoothstep(treeline - 0.15, treeline + 0.1, share))
  // Bare rock on the spurs of the fells, where the massif stands proud: what
  // reads at a kilometre is the pattern of outcrop against vegetation, and the
  // slope alone puts rock only on the seaward face.
  out.lerp(tones.rock, Math.max(smoothstep(0.3, 0.6, steep), smoothstep(0.55, 0.75, crag) * smoothstep(0.3, 0.55, share)))
  littoral(height, tideHalf, shore)
  return out.lerp(tones.splash, shore.bare).lerp(tones.wet, shore.wet)
}

function setTones (config: ScapeConfig): void {
  const { palette } = config

  tones.rock.set(palette.scree).lerp(blend.set(palette.seaRock), 0.6)
  tones.wet.set(palette.seaRock).multiplyScalar(0.7)
  // Scoured granite and gneiss: the scree's stone with the weather's grime
  // and the lichen washed off it.
  tones.splash.set(palette.scree).lerp(blend.set(0xc9c4b8), 0.45)
  tones.scree.set(palette.scree)
  tones.forest.set(palette.farForest)
  tones.heath.set(palette.heath)
}

/** Positions, ring by ring, bearing by bearing. */
function sweepRing (config: ScapeConfig, shore: FarShore, bearings: number): Float32Array {
  const rings    = RINGS
  const position = new Float32Array(bearings * rings * 3)
  const sample   = { bearing: 0, distance: 0, crest: 0, land: 0, gap: 0 }
  const point    = { x: 0, y: 0, z: 0, radius: 0 }

  for (let step = 0; step < bearings; step += 1) {
    sampleBetween(shore, step / bearings * SHORE_STEPS, sample)

    const half = sample.distance * config.farShore.width * 0.5
    const rimU = sample.distance * config.farShore.hinterland / Math.max(1e-6, half)

    for (let ring = 0; ring < rings; ring += 1) {
      sectionAt(config, sample, ringAt(ring, rimU), point)
      position.set([ point.x, point.y, point.z ], (step * rings + ring) * 3)
    }
  }

  return position
}

/**
 * Colours, from the swept positions and the normals they gave, with the
 * massif's mark and the forest share in the alpha (`massifAlpha`) — which
 * also puts the coast in the terrain's variant of the ground program.
 */
function paintRing (
  config:   ScapeConfig,
  shore:    FarShore,
  position: Float32Array,
  normal:   ArrayLike<number>,
): Float32Array {
  const colour = new Float32Array(position.length / 3 * 4)
  const rise   = Math.max(1e-6, shore.summit?.crest ?? config.farShore.rise)
  const water  = config.terrain.waterLevel

  setTones(config)

  for (let at = 0; at < position.length / 3; at += 1) {
    const x = position[at * 3]
    const y = position[at * 3 + 1]
    const z = position[at * 3 + 2]
    // No octave under twice the inland ring spacing (~60 m): a finer one is
    // sampled once a vertex and smeared along the bearing between rings.
    const stand = valueNoise(x / 180, z / 180, config.seed + 3.1) * 0.6 +
      valueNoise(x / 120, z / 120, config.seed + 9.7) * 0.4
    const crag = reliefAt(x, z, 0, config.seed, 0)

    groundTone(y - water, (y - water) / rise, 1 - normal[at * 3 + 1], stand, crag, config.tide.range * 0.5, blend)
      .toArray(colour, at * 4)
    colour[at * 4 + 3] = massifAlpha(smoothstep(0.3, 0.6, stand))
  }

  return colour
}

/**
 * Wind every band of the sweep so its face looks up.
 *
 * For an inner ring `a` and the ring `b` outside it, the triangles
 * `(aᵢ, bⱼ, bᵢ)` and `(aᵢ, aⱼ, bⱼ)` give a normal whose vertical part is the
 * radial step between the two rings — positive whatever the slope does, so a
 * face that climbs from the sea and one that falls back toward it wind the same
 * way. `skyline.test.ts` asserts it against the geometry.
 */
function windRing (bearings: number, rings: number): Uint32Array {
  const bands = rings - 1
  const index = new Uint32Array(bearings * bands * 6)

  for (let step = 0; step < bearings; step += 1) {
    const here = step * rings
    const next = (step + 1) % bearings * rings

    for (let band = 0; band < bands; band += 1)
      index.set([
        here + band, next + band + 1, here + band + 1,
        here + band, next + band, next + band + 1,
      ], (step * bands + band) * 6)
  }

  return index
}

/**
 * Build the far coast, or `null` when the scape has none — `farShore.rise` at
 * zero is open ocean on every bearing, and an empty draw is still a draw.
 */
export function createFarShore (
  config:      ScapeConfig,
  shore:       FarShore,
  material:    Material,
  subdivision: number = 1,
): Mesh | null {
  if (!shore.headlands.length)
    return null

  const bearings = SHORE_STEPS * Math.max(1, Math.round(subdivision))
  const position = sweepRing(config, shore, bearings)
  const geometry = new BufferGeometry()

  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setIndex(new BufferAttribute(windRing(bearings, RINGS), 1))
  geometry.computeVertexNormals()
  geometry.setAttribute('color', new BufferAttribute(
    paintRing(config, shore, position, geometry.getAttribute('normal').array),
    4,
  ))

  const mesh         = new Mesh(geometry, material)
  mesh.name          = 'far-shore'
  mesh.castShadow    = false
  mesh.receiveShadow = false
  mesh.updateMatrix()
  mesh.matrixAutoUpdate = false
  return mesh
}

/** Rings a bearing, for the tests and the census. */
export const SKYLINE_RINGS = RINGS
