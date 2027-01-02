import { BufferAttribute, Color, Mesh, PlaneGeometry } from 'three'
import type { BufferGeometry, Material } from 'three'
import { hash2, smoothstep } from 'threejs-scene'
import { mergeGeometryList } from 'threejs-scene/modules/assets'
import type { ScapeConfig } from '../config.ts'
import type { ArchipelagoSurvey } from './archipelago.ts'
import { dampBand, faceAmount, shadeDirection } from './aspect.ts'
import { cartRutGeometry, trafficAt } from './cart-ruts.ts'
import { cragFoot } from './crag.ts'
import { cropShare, crownShare, grassShare, swardShare } from './cropping.ts'
import type { Course } from './cropping.ts'
import { guanoClaim, isBirdCliff } from './ledges.ts'
import type { Crag } from './crag.ts'
import { duneClaim } from './dunes.ts'
import type { DuneBelt } from './dunes.ts'
import { saltingsFace, saltingsTurf } from './saltings.ts'
import type { Saltings } from './saltings.ts'
import { latticeField } from './lattice.ts'
import { surfaceQueries } from './height.ts'
import type { GroundNormal, HeightField } from './height.ts'
import type { Holm } from './holm.ts'
import { crevasseAt, iceCapOf, iceClaim } from './icecap.ts'
import { distanceToTrack, pastureInfluence, plotInfluence } from './layout.ts'
import type { ScapeLayout } from './layout.ts'
import type { PeatBank } from './peat.ts'
import { courseRigs, rigGeometry } from './rigs.ts'
import { heathAlpha } from '../props/heath.ts'
import { hypot } from '../hypot.ts'
import { gradientNoise } from '../noise.ts'


/**
 * Terrain colour.
 *
 * The scaffold lerped two colours by height, which reads as a gradient rather
 * than as ground. Real Nordic terrain is banded *and* slope-driven: granite
 * shows wherever the face is too steep to hold soil, whatever the altitude.
 * The slope override is what stops the bands looking like contour lines.
 */
export interface TerrainPainter {
  paint(height: number, slope: number, x: number, z: number, target: Color): Color

  /** How much of the ground last painted is heath, 0..1: what the mantle laid there, less all that was laid over it. */
  readonly heath: number
}

/** Where the yard's home turf and its trodden middle fade out, in yard radii. */
const YARD_GREEN = [ 0.8, 1.5 ] as const
const YARD_BARE  = [ 0.12, 0.62 ] as const

/** Metres over the sea where the beach ends and a soil begins. */
const SOIL_FOOT = 0.45

/** Metres over the sea the bare rock reaches on a level shore, what the lie of the land adds or takes, and what a slope of one adds. */
const ROCK_REACH = 1.7
const ROCK_SWING = 2.6
const ROCK_STEEP = 4

/** Metres across a cove or a headland, and the noise under which a shore keeps its sand. */
const COVE_SPAN = 38
const COVE_SAND = [ -0.3, -0.08 ] as const

/**
 * How much of the shore at a point is bare granite, 0..1.
 *
 * The open shores are rock from under the sea to a line that wanders with the
 * ground, higher where the bank is steep and nothing can lie on it. A cove is
 * where the sand that leaves them ends up.
 */
export function bedrockShare (relative: number, slope: number, x: number, z: number, seed: number): number {
  const open  = smoothstep(COVE_SAND[0], COVE_SAND[1], gradientNoise(x / COVE_SPAN, z / COVE_SPAN, seed ^ 0x5c3))
  const reach = ROCK_REACH + ROCK_SWING * gradientNoise(x / 13, z / 13, seed ^ 0x3d9) + ROCK_STEEP * Math.min(1, slope)

  return open * smoothstep(-2.4, -1.4, relative) * (1 - smoothstep(reach - 0.6, reach + 0.6, relative))
}

/** Metres over the sea where the spray lets a shrub stand, and where the heath has closed. */
const MANTLE_FOOT = [ 1, 2 ] as const

/** The slope where soil begins to fail under the heath, and where none is left. */
const MANTLE_HOLD = [ 0.9, 1.3 ] as const

/** The patch noise under which a knoll is a window of bare rock. */
const MANTLE_WINDOW = [ -0.42, -0.28 ] as const

/**
 * How much of the ground at a point is heath, 0..1, before anyone farmed it.
 *
 * Shrubs close over everything with soil on it: from the spray's reach to the
 * summit, sand that has stopped moving included, up to the slope the soil
 * slides off. What is left open is rock, in windows.
 */
export function mantleShare (relative: number, slope: number, x: number, z: number, seed: number): number {
  const foot  = gradientNoise(x / 9, z / 9, seed ^ 0x1b7) * 0.9
  const patch = gradientNoise(x / 15, z / 15, seed ^ 0x66d) + gradientNoise(x / 5, z / 5, seed ^ 0x3a1) * 0.3

  return smoothstep(MANTLE_FOOT[0], MANTLE_FOOT[1], relative + foot) *
    (1 - smoothstep(MANTLE_HOLD[0], MANTLE_HOLD[1], slope)) *
    smoothstep(MANTLE_WINDOW[0], MANTLE_WINDOW[1], patch)
}

interface Band {
  offset: number
  color:  Color
}

/**
 * The altitude band a height falls in, blended with its neighbour.
 *
 * Clamps rather than extrapolates at both ends: below the first band and above
 * the last there is nothing to lerp toward, and lerping toward the band itself
 * is the only answer that does not invent a colour the palette never authored.
 */
function bandAt (bands: readonly Band[], relative: number, target: Color): Color {
  let lower = bands[0]
  let upper = bands[bands.length - 1]

  for (let index = 0; index < bands.length - 1; index += 1)
    if (relative >= bands[index].offset && relative <= bands[index + 1].offset) {
      lower = bands[index]
      upper = bands[index + 1]
      break
    }

  if (relative < bands[0].offset)
    upper = lower
  else if (relative > bands[bands.length - 1].offset)
    lower = upper

  const span = upper.offset - lower.offset
  const mix  = span === 0 ? 0 : smoothstep(lower.offset, upper.offset, relative)

  return target.copy(lower.color).lerp(upper.color, mix)
}

/**
 * The ground a field in one course shows between its rigs.
 *
 * Three courses, three soils, and that is the whole of the rotation at the far
 * zoom — where the corduroy is sub-pixel and the only thing left to tell two
 * fields apart is what colour they are. The fallow is the reference: this
 * year's bare tilth, the colour every plot used to be. The corn leans the way
 * its own crowns lean, less far, because a crop is thicker on the ridge than
 * in the furrow and the ground between the drills still shows. The ley has had
 * the grass take the tilth back, and that one is barely soil at all.
 */
function courseSoil (course: Course, config: ScapeConfig): Color {
  const soil = new Color(config.palette.tilled)

  if (course === 'ley')
    return soil.lerp(new Color(config.palette.pasture), grassShare(config.cropping))

  if (course === 'corn')
    return soil.lerp(new Color(config.palette.crop), swardShare(config.cropping))

  return soil
}

export function createTerrainPainter (
  config: ScapeConfig,
  layout: ScapeLayout,
  field:  HeightField,
  peat:   PeatBank | null = null,
  dunes:  DuneBelt | null = null,
  crag:   Crag | null = null,
  marsh:  Saltings | null = null,
): TerrainPainter {
  const { palette }    = config
  const { waterLevel } = config.terrain

  const bands: Band[] = [
    { offset: -2.4, color: new Color(palette.silt) },
    { offset: -0.25, color: new Color(palette.shore) },
    { offset: 0.3, color: new Color(palette.shore) },
    { offset: 0.95, color: new Color(palette.meadow) },
    { offset: 6, color: new Color(palette.meadow) },
    { offset: 12, color: new Color(palette.heath) },
    { offset: 19, color: new Color(palette.scree) },
  ]

  const scree     = new Color(palette.scree)
  const bedrock   = new Color(palette.bedrock)
  const track     = new Color(palette.track)
  const yard      = new Color(palette.yard)
  const pasture   = new Color(palette.pasture)
  const streambed = new Color(palette.streambed)
  const moss      = new Color(palette.moss)
  const sunned    = new Color(palette.dryGrass)
  const heath     = new Color(palette.heath)
  const cutPeat   = new Color(palette.peat)
  const blownSand = new Color(palette.dune)
  const tidalMud  = new Color(palette.slob)
  const marshTurf = new Color(palette.saltings)
  const wetRock   = new Color(palette.seaRock)
  const whitewash = new Color(palette.guano)

  /**
   * Every field with the soil its course leaves on it, resolved once.
   *
   * Paired up here rather than decided in `paint` for the reason `stainAt` is
   * a closure: the course a field is in is settled at build, and the ground
   * rule below sits exactly on the complexity ceiling the lint config sets.
   */
  const fields = layout.plots.map(plot => ({ plot, soil: courseSoil(plot.course, config) }))

  /**
   * The birds' mark on the rock, resolved to a function once.
   *
   * For the reason `cutAt` is: whether this island has a headland birds would
   * take is settled at build, and `paint` is the whole ground-colour rule
   * sitting at the complexity ceiling the lint config sets. On the five islands
   * that have one this is two trigonometric calls a vertex; on the sixth it is
   * a return.
   */
  const stainAt = isBirdCliff(crag, config)
    ? (x: number, z: number, height: number): number => guanoClaim(crag, config, x, z, height)
    : (): number => 0

  // Resolved to a function once rather than asked per vertex whether there is a
  // cutting at all. Two of the painter's branches for a question whose answer is
  // fixed at build is what took `paint` past the complexity ceiling — which the
  // lint config is right about: that method is the whole ground-colour rule and
  // every conditional inlined into it makes the rest harder to read past.
  const cutAt = peat
    ? (x: number, z: number): number => peat.claimAt(x, z)
    : (): number => 0

  const glacier  = new Color(palette.glacier)
  const crevasse = new Color(palette.crevasse)

  /**
   * The ice, over everything the island did to itself.
   *
   * Resolved to a function once for the reason `cutAt` is: whether this island
   * carries a cap at all is settled at build, and `paint` is the whole
   * ground-colour rule sitting at the complexity ceiling the lint config sets.
   *
   * The fractures are gated on the *drawn* fall rather than on the rock's, and
   * that is the whole reason the ice goes through the height field: by the time
   * the painter runs, `slope` is the fall of the ice surface, so the crevasse
   * fields land on the flanks of the dome rather than on the mountain inside it.
   */
  const iced = iceCapOf(config)
    ? (target: Color, height: number, slope: number, x: number, z: number): void => {
      const cover = iceClaim(config, x, z, height)

      if (cover <= 0)
        return

      lay(target, glacier, cover)
      target.lerp(crevasse, crevasseAt(config, x, z, slope) * config.terrain.icecap.crevasse * cover)
    }
    : (): void => {}

  // The compass, resolved once. Which way is shaded is the bearing the sun
  // transits on, and a build reads it the same way every other build-time knob
  // is read — from the config it was handed.
  const shade                = shadeDirection(config.daylight.azimuth)
  const facing: GroundNormal = { x: 0, y: 1, z: 0 }
  const aspect               = {
    moss:   config.terrain.aspectMoss,
    bleach: config.terrain.aspectBleach,
    line:   config.terrain.aspectLine,
  }

  // The same colour the ribbon darkens toward, and it has to be: the two lerp
  // at the same target from either side of the seam, so the corridor's soiling
  // and the rut cores are one gradient rather than two tones meeting.
  const rutSoil   = new Color(palette.track).multiplyScalar(0.4)

  const corridor = layout.track.width * 1.5

  /** Share of the rut wear the broad soiling carries. The lines keep the rest. */
  const soil = config.cartRuts.wear * 0.34

  /**
   * The aspect, laid over a colour the bands have already decided.
   *
   * Two lerps rather than one against a signed amount, because the two sides of
   * a hill are not one gradient: the shaded face *gains* moss and the sunward
   * one merely loses its damp, so they lean toward different colours by
   * different amounts and neither is the other's negative.
   */
  function turned (target: Color, relative: number, x: number, z: number): void {
    const lean = faceAmount(field.normalAt(x, z, facing), shade)
    const damp = dampBand(relative, aspect.line)

    if (lean > 0)
      target.lerp(moss, lean * damp * aspect.moss)
    else
      target.lerp(sunned, -lean * damp * aspect.bleach)
  }

  let heathLeft = 0

  /** Cover the ground with one more thing. What lies on the heath hides it. */
  function lay (target: Color, color: Color, amount: number): Color {
    heathLeft *= 1 - amount
    return target.lerp(color, amount)
  }

  return {
    get heath () {
      return heathLeft
    },

    paint (height, slope, x, z, target) {
      const relative = height - waterLevel

      bandAt(bands, relative, target)

      // Stone, wherever the heath below leaves a window: on a knoll the ice
      // scraped, and on a face too steep to hold a soil.
      target.lerp(scree, smoothstep(SOIL_FOOT, SOIL_FOOT + 0.8, relative) * 0.7)

      // Which way the ground is turned, over the bands and under everything
      // people made. A cart road and a tilled plot are ground with the plants
      // taken off it, so neither has an aspect to read — they are painted over this rather than tinted by it.
      turned(target, relative, x, z)

      // Nothing grows on it and nothing was ever laid on it, but what people
      // and the sea put down later — the plots, the road, the dunes — covers it.
      target.lerp(bedrock, bedrockShare(relative, slope, x, z, config.seed))

      // The heath over all of that, rock included: a shrub needs a crack.
      const mantle = mantleShare(relative, slope, x, z, config.seed)

      heathLeft = mantle
      target.lerp(heath, mantle)

      for (const field of fields) {
        const claim = plotInfluence(field.plot, x, z)

        if (claim > 0 && height > waterLevel + 0.4)
          lay(target, field.soil, claim * 0.9)
      }

      // Mown ground, painted over the altitude bands rather than under them.
      // The pasture sits high enough that the bands have already turned it
      // toward heath and scree, and grazed grass is exactly what that is not.
      const grazed = pastureInfluence(layout, x, z)
      if (grazed > 0)
        lay(target, pasture, grazed * 0.8)

      const fromYard = hypot(x - layout.yard.x, z - layout.yard.z)
      // A yard is a green: the home turf runs up to the walls, and only the
      // middle, where every errand crosses, is trodden through to earth.
      const onYard   = 1 - smoothstep(layout.yard.radius * YARD_GREEN[0], layout.yard.radius * YARD_GREEN[1], fromYard)
      const trampled = 1 - smoothstep(layout.yard.radius * YARD_BARE[0], layout.yard.radius * YARD_BARE[1], fromYard)
      if (onYard > 0)
        lay(lay(target, pasture, onYard * 0.95), yard, trampled * 0.65)

      const onTrack = 1 - smoothstep(layout.track.width * 0.42, corridor, distanceToTrack(layout, x, z))
      if (onTrack > 0)
        lay(target, track, onTrack * 0.88)

      // The dirt the ruts run in, as opposed to the ruts themselves.
      //
      // The ribbon carries the two wheel lines because at 0.34 m of width it is
      // the only thing that can — the terrain's vertices sit 0.68 m apart at
      // best and 2.3 m apart on mobile, so a rut painted into this grid is a
      // dotted line or nothing at all. A *corridor* is metres across, though,
      // and that the grid holds comfortably. So the paint takes the half of the
      // wear the ribbon cannot: the broad damp soiling of a road that gets
      // driven on, heaviest at the gate and gone where the traffic is.
      //
      // It runs under the ribbon rather than beside it. The ribbon samples this
      // painter for its own outer edge, so the edge picks the soiling up and
      // the seam stays invisible; and because both lerp toward `rutSoil`, the
      // middle of a rut simply lands nearer that colour instead of overshooting
      // past it.
      // Squared, so the dirt sits on the crown of the road and the verges keep
      // the track's own colour. Flat across the corridor the soiling darkens
      // the edges as hard as the middle, and a road evenly browner edge to edge
      // reads as a narrower road rather than as a worn one — the wear has to
      // fall where the wheels are, which is where the ribbon is too.
      //
      // Unguarded: off the track `onTrack` is zero and past the reach the
      // traffic is, so the lerp is already the no-op the branch would have been.
      const crown = onTrack * onTrack

      lay(target, rutSoil, crown * soil * trafficAt(fromYard, config.cartRuts.reach))

      // The sand, over the ground rules and under everything people made. A
      // belt is a deposit rather than a soil, so nothing the bands, the aspect
      // or the scree did to the rock underneath survives where it lies deep —
      // but the road, the yard and the plots are still laid on top of it, which
      // is the right way round: a track crossing a dune is a track.
      //
      // Curved the way the peat's claim is, and for the same reason: the belt's
      // own profile is what gives the paint an edge the terrain grid can hold,
      // and painting through it at face value spreads a pale wash over the whole
      // landward apron, which reads as a bleached hillside rather than as sand.
      // Full colour along the ridge, and the fade compressed into the last of
      // the thickness. Unguarded — off the belt the claim is zero and the lerp
      // is already the no-op the branch would have been.
      //
      // Under the beck below it, which is the same order the height field lays
      // the two in: the channel cuts through the belt on its way to the sea, so
      // it keeps its own gravel across the sand rather than being paved over
      // with it.
      lay(target, blownSand, Math.min(1, duneClaim(dunes, x, z) * 2.6) * 0.92 * (1 - mantle))

      // The mud, and then the turf on the part of it that dries. Over the sand
      // and under the rock for the same reason the sand is over the bands: a
      // flat is a deposit, and what it lays down is the surface. The two never
      // meet anyway — the marsh is refused the weather shore the belt is on.
      //
      // The share at face value rather than curved the way the sand's is, and
      // that is the difference between the two landforms rather than an
      // oversight: a dune's claim is its own *thickness*, so painting through
      // it spreads a pale wash over the thin landward apron, while a flat's is
      // the share of one level the ground is standing at — flat by
      // construction, with the only edges it has at the seaward fade and at the
      // bank behind.
      //
      // Under the beck for the reason the sand is: the channel cuts through the
      // flat on its way out and keeps its own gravel across it.
      const flat = saltingsFace(config, marsh, x, z, height)

      if (flat > 0) {
        lay(target, tidalMud, flat * 0.94)
        lay(target, marshTurf, saltingsTurf(config, marsh, x, z, height) * 0.9)
      }

      // The rock at the bottom of the crag, over the bands and under the sand
      // for the same reason the sand is under the track: a shore platform is
      // ground rather than a deposit, and nothing is ever laid on one anyway —
      // the belt is refused this coast and no route reaches it.
      //
      // Keyed on the *foot* rather than on the whole headland, and that is the
      // whole rule. The face pays for itself: it is seventy degrees of ground,
      // and the scree lerp above has already taken it to bare rock without
      // being told anything about a crag. What the slope cannot see is the
      // platform, which is flat, low and wet, and which the altitude bands
      // would otherwise paint as the pale shingle beach of a coast that has no
      // beach on it at all.
      lay(target, wetRock, cragFoot(crag, x, z) * 0.86)

      // The whitewash, over the rock and under everything else. Over, because
      // guano lies *on* a cliff rather than being what the cliff is made of —
      // the scree lerp and the platform have already decided what stone this is
      // and this is the layer the birds put on top of it. Under the beck and the
      // cutting below for the same reason they are last: a channel running over
      // a headland is still a channel.
      //
      // Never guarded, the way the platform above it is not: off the colony's
      // arc the claim is zero and the lerp is already the no-op a branch would
      // have been.
      lay(target, whitewash, stainAt(x, z, height) * 0.9)

      // Last, and over the track: the beck cuts *under* the road rather than
      // stopping at it, so the channel keeps its gravel across the crossing and
      // the bridge reads as spanning something. The wash is strongest on the
      // floor and thins onto the banks, which is where the altitude bands are
      // already doing the right thing on their own.
      const wet = layout.creek?.claimAt(x, z) ?? 0
      if (wet > 0)
        lay(target, streambed, Math.min(1, wet * 1.15) * 0.74)

      // The turf cutting, over everything: the floor is ground with the whole
      // plant community taken off it and carted away, so nothing the bands, the
      // aspect or the year did to it survives. Not quite the full lerp, because
      // a rectangle at exactly one colour reads as a hole cut in the terrain
      // rather than as ground — the last tenth is what lets the macro noise
      // below still show through it.
      // Unguarded: off the working the claim is zero and the lerp is already the
      // no-op the branch would have been.
      //
      // Squared off rather than taken straight, and for the reason the cart
      // track's soiling is taken on the crown: the claim's own ramps are what
      // give the carve an edge the terrain grid can hold, and painting through
      // them at face value spreads the colour a metre and a half past the cut in
      // every direction — which reads as a stain on the moor rather than as
      // ground somebody has carried away. Full colour across the floor, and the
      // fade compressed into the last of the ramp.
      lay(target, cutPeat, Math.min(1, cutAt(x, z) * 2.2) * 0.94)

      // The ice last of all, because it is not a colour the ground took — it is
      // a different surface standing on top of it. Nothing underneath survives:
      // there is no aspect on a glacier, no moss, no scree and no cart track.
      iced(target, height, slope, x, z)

      const macro = hash2(x * 0.031, z * 0.031) * 0.14 + hash2(x * 0.19, z * 0.19) * 0.06
      target.multiplyScalar(0.92 + macro)

      return target
    },
  }
}

/**
 * The ground *as drawn* — the chord between the terrain's vertices, not the
 * continuous field they were sampled from.
 *
 * The two are not the same surface, and anything laid flat on the terrain has
 * to be laid on this one. The patch is a `PlaneGeometry` of `segments` quads
 * split along the diagonal that runs from a quad's far-near corner to its
 * near-far one, so the height inside a quad is a plane through three of its
 * corners, and it can stand tens of centimetres off `heightAt` where the ground
 * is curved — enough to swallow anything lifted by less than that.
 */
export function drawnSurfaceOf (
  field:    HeightField,
  size:     number,
  segments: number,
): (x: number, z: number) => number {
  const step = size / segments
  const half = size / 2
  const cell = (value: number): number =>
    Math.min(segments - 1, Math.max(0, Math.floor((value + half) / step)))

  // Every placed instance reads three or four lattice corners, and each one is
  // a full survey of the ground — the largest share of a dressing's cost after
  // the darts. Cached per corner, and per *spelling* of the corner: the far and
  // right edges are written `near + step`, which is not always the same double
  // as the next row's `near`, so each of the four is its own lattice and every
  // answer is the one the uncached reader gave.
  const span    = segments + 1
  const corners = [ 0, 1, 2, 3 ].map(() => new Float64Array(span * span).fill(Number.NaN))

  function lattice (spelling: number, column: number, row: number, x: number, z: number): number {
    const slot   = row * span + column
    const cached = corners[spelling][slot]

    if (cached === cached)
      return cached
    return corners[spelling][slot] = field.heightAt(x, z)
  }

  return (x, z) => {
    const column = cell(x)
    const row    = cell(z)
    const left   = -half + column * step
    const near   = -half + row * step
    const across = (x - left) / step
    const along  = (z - near) / step

    const corner = lattice(0, column, row, left, near)
    const far    = lattice(1, column, row, left, near + step)
    const right  = lattice(2, column, row, left + step, near)

    if (across + along <= 1)
      return corner + (right - corner) * across + (far - corner) * along

    const opposite = lattice(3, column, row, left + step, near + step)

    return opposite + (far - opposite) * (1 - across) + (right - opposite) * (1 - along)
  }
}

function terrainGeometry (
  config:   ScapeConfig,
  layout:   ScapeLayout,
  field:    HeightField,
  segments: number,
  peat:     PeatBank | null,
  dunes:    DuneBelt | null,
  crag:     Crag | null,
  marsh:    Saltings | null,
): BufferGeometry {
  const geometry = new PlaneGeometry(config.terrain.size, config.terrain.size, segments, segments)
  geometry.rotateX(-Math.PI / 2)

  const positions = geometry.getAttribute('position')
  const colors    = new Float32Array(positions.count * 4)
  const painter   = createTerrainPainter(config, layout, field, peat, dunes, crag, marsh)
  const color     = new Color()

  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index)
    const z = positions.getZ(index)
    const y = field.heightAt(x, z)

    positions.setY(index, y)
    painter.paint(y, field.slopeAt(x, z), x, z, color).toArray(colors, index * 4)
    colors[index * 4 + 3] = heathAlpha(painter.heath)
  }

  geometry.setAttribute('color', new BufferAttribute(colors, 4))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * The ribbons laid on one island, in that island's local space.
 *
 * The ruts down the track and the rigs across the fields, and they are built
 * together because they want exactly the same two things: the surface *as
 * drawn*, and the terrain's own painter rather than a second opinion about the
 * ground colour. Sharing the painter is what lets either one's outer edge sit
 * invisibly on the surface it lies on, and building them once is what keeps
 * the island from painting itself twice.
 *
 * Both are here for the same reason, too. They are the two pieces of the
 * island whose detail is finer than the terrain grid — a rut is 0.34 m across
 * and a furrow 2.1 m apart, against vertices that sit 0.68 m apart at best and
 * 2.3 m apart on mobile. Neither survives being painted into that grid, and
 * both merge into the same single draw as geometry.
 */
function laidPatches (
  config:   ScapeConfig,
  layout:   ScapeLayout,
  field:    HeightField,
  segments: number,
  rigCuts:  number,
  peat:     PeatBank | null,
  dunes:    DuneBelt | null,
  crag:     Crag | null,
  marsh:    Saltings | null,
): BufferGeometry[] {
  const painter  = createTerrainPainter(config, layout, field, peat, dunes, crag, marsh)
  const surface  = drawnSurfaceOf(field, config.terrain.size, segments)
  const groundAt = (x: number, z: number, target: Color): Color =>
    painter.paint(field.heightAt(x, z), field.slopeAt(x, z), x, z, target)

  const ruts = cartRutGeometry({
    ...config.cartRuts,
    track:     layout.track.points,
    yard:      layout.yard,
    rut:       new Color(config.palette.track).multiplyScalar(0.4),
    surfaceAt: surface,
    groundAt,
  })

  // One call per course the island has a field in, because the crown and the
  // crop are properties of the course rather than of the strip — a ley's rigs
  // have slumped and have grass on them, a fallow's are this year's and have
  // nothing. Three geometries rather than one, merged into the same single
  // draw by the caller, and not one vertex more than the single call made.
  //
  // Spelled out rather than spread, because one name means two things across
  // the seam: `rigs.crop` is the config's *share*, and the builder's `crop` is
  // the colour that share leans toward.
  const crop = new Color(config.palette.crop)
  const rigs = courseRigs(layout.plots, config.rigs).map(group => rigGeometry({
    rigs:       group.rigs,
    spacing:    config.rigs.spacing,
    headland:   config.rigs.headland,
    margin:     config.rigs.margin,
    crown:      config.rigs.crown * crownShare(group.course, config.cropping),
    cropAmount: config.rigs.crop * cropShare(group.course),
    crop,
    cuts:       rigCuts,
    surfaceAt:  surface,
    groundAt,
  }))

  return [ ruts, ...rigs ].filter((piece): piece is BufferGeometry => piece !== null)
}

/**
 * How finely one island's patch is drawn.
 *
 * A *density*, held constant across the archipelago: the segment count follows
 * the patch's own size so a bigger island arrives with the same metres to a
 * quad rather than the same number of them. `detail` is the one island's own
 * answer on top of that — a fell nobody lands on is drawn coarser, which is
 * what makes an island of ten times the area affordable at all.
 *
 * Exported because the terrain is no longer the only reader: the dressing has
 * to sample the ground *as drawn*, and it can only do that if it knows the grid
 * the drawing is on.
 */
export function patchSegments (
  worldSize:    number,
  patchSize:    number,
  baseSegments: number,
  detail = 1,
): number {
  return Math.max(24, Math.round(baseSegments * patchSize / worldSize * detail))
}

/**
 * Give a piece of the terrain's vertex colour its alpha: one, no heath
 * (`props/heath.ts`). An island's own patch already carries the painter's.
 *
 * A four-component colour is a program parameter in three (`USE_COLOR_ALPHA`),
 * so the terrain compiles its own variant of the shared ground program — one
 * program, no draw — and only that variant evaluates the hummocks
 * (`props/hummock.ts`). The props drawn with the same material keep three
 * components and never see them. The material is opaque, so the alpha reaches
 * no blend.
 */
export function markRoughGround (geometry: BufferGeometry): BufferGeometry {
  const rgb = geometry.getAttribute('color')

  if (rgb.itemSize === 4)
    return geometry

  const rgba = new Float32Array(rgb.count * 4)

  for (let index = 0; index < rgb.count; index += 1) {
    rgba[index * 4]     = rgb.getX(index)
    rgba[index * 4 + 1] = rgb.getY(index)
    rgba[index * 4 + 2] = rgb.getZ(index)
    rgba[index * 4 + 3] = 1
  }

  geometry.setAttribute('color', new BufferAttribute(rgba, 4))
  return geometry
}

function terrainMesh (geometry: BufferGeometry, material: Material): Mesh {
  const terrain         = new Mesh(geometry, material)
  terrain.name          = 'terrain'
  terrain.receiveShadow = true
  terrain.castShadow    = true

  // The island never moves. Recomposing its matrix from a position, a rotation
  // and a scale that are the same three values every frame is a small cost, but
  // it is a cost with no possible effect.
  terrain.updateMatrix()
  terrain.matrixAutoUpdate = false
  return terrain
}

/** How coarsely a holm is drawn, against an island's own density: the outer fells' answer, a little finer. */
const HOLM_DETAIL = 0.6

/**
 * One holm's patch, by the island painter: beach, meadow, heath and scree fall
 * where they do on any island. The painter wants a layout, and nobody has laid
 * anything out here, so its yard and track are off the edge of the world.
 */
function holmGeometry (
  config:       ScapeConfig,
  holm:         Holm,
  field:        HeightField,
  baseSegments: number,
): BufferGeometry {
  const size              = holm.reach * 2
  const away              = config.archipelago.worldSize * 4
  const wild: ScapeLayout = {
    yard:       { x: away, z: away, radius: 1, level: 0 },
    track:      { points: [{ x: away, z: away }, { x: away + 1, z: away }], width: 1 },
    plots:      [],
    ridges:     [],
    pasture:    null,
    mill:       null,
    chapel:     null,
    creek:      null,
    extent:     holm.reach,
    landRadius: holm.radius,
    waterLevel: config.terrain.waterLevel,
    shoreBand:  config.terrain.shoreBand,
  }
  const heightAt = (x: number, z: number): number => field.heightAt(x + holm.x, z + holm.z)
  const segments = patchSegments(config.terrain.size, size, baseSegments, HOLM_DETAIL)
  const geometry = terrainGeometry(
    { ...config, terrain: { ...config.terrain, size }},
    wild,
    latticeField({ heightAt, ...surfaceQueries(heightAt) }, size / segments, -holm.reach, -holm.reach),
    segments,
    null,
    null,
    null,
    null,
  )

  return geometry.translate(holm.x, 0, holm.z)
}

/**
 * How coarsely a rock is drawn, against the density an island is drawn at.
 *
 * The same argument the outer fells' `detail` makes: a skerry is looked at from
 * four hundred metres up with a metre of water breaking over it, and drawn at
 * the island's own two metres to a quad fifty of them would cost more triangles
 * than the home island does.
 *
 * Not the fells' number, though. 0.45 was the first cut and `--poses guard`
 * refused it: it puts a 45 m patch on eight quads a side — five and a half
 * metres to a quad, against the home island's two — and at `reef-near` the
 * crowns are visibly faceted lumps rather than rock. 0.7 is three metres to a
 * quad, which the whole guard pays for in about 22k triangles against the
 * scape's 1.84M. The tier still scales it underneath: `mobile` draws the same
 * rocks at ten quads a side.
 */
const SKERRY_DETAIL = 0.7

/**
 * The floor is eight quads a side, not the twenty-four an island patch keeps.
 *
 * That floor exists to stop a small island collapsing into a pyramid; a rock is
 * a dome forty metres across and eight quads is already finer than the shore
 * mask that shades the water round it.
 */
function skerrySegments (config: ScapeConfig, side: number, baseSegments: number): number {
  return Math.max(8, Math.round(baseSegments * side / config.terrain.size * SKERRY_DETAIL))
}

/**
 * The rocks in the open sea, as geometry.
 *
 * Same standing as a holm: the composite field has them — `surveySkerries` is
 * folded in as a maximum — but nothing *draws* them, because the terrain is one
 * patch per island and between the patches is the seabed quad. So each rock gets
 * a small patch of its own, sampled from the composite field and merged into the
 * same single terrain draw. No draw call, and no material.
 *
 * The patch is squared off round the rock's widest possible reach, so its outer
 * ring is already back on the seabed — which puts the seam under nine metres of
 * water, three tenths of a metre above the seabed quad, rather than along the
 * waterline where it would read as a cut edge.
 *
 * The colour is the one thing a skerry does not inherit. The island painter
 * bands by height above *its* waterline and would put meadow on anything with a
 * metre of freeboard; a rock that the sea washes over has no soil on it at all.
 * So it is bare stone, wet to the tideline and bleached above it, with the same
 * kind of hashed grain the islands carry.
 *
 * All four colours are already in the palette and none of them is new. The
 * tideline is `streambed`, which the beck's channel already uses and which the
 * palette documents as wet gravel above and below the waterline alike — a
 * second name for the same tone is how two rocks in one scape end up different
 * colours.
 */
function skerryGeometry (
  config:       ScapeConfig,
  archipelago:  ArchipelagoSurvey,
  baseSegments: number,
): BufferGeometry[] {
  const { waterLevel } = config.terrain
  const wet            = new Color(config.palette.silt)
  const tide           = new Color(config.palette.streambed)
  const dry            = new Color(config.palette.scree)
  const crown          = new Color(config.palette.lichen)
  const weed           = new Color(config.palette.wrack)
  const paint          = new Color()

  const { weedDepth, weedRise, weedShade } = config.littoral

  return archipelago.skerries.skerries.map(skerry => {
    const side     = skerry.radius * 2.5
    const segments = skerrySegments(config, side, baseSegments)
    const geometry = new PlaneGeometry(side, side, segments, segments)

    geometry.rotateX(-Math.PI / 2)
    geometry.translate(skerry.x, 0, skerry.z)

    const positions = geometry.getAttribute('position')
    const colors    = new Float32Array(positions.count * 3)

    for (let index = 0; index < positions.count; index += 1) {
      const x      = positions.getX(index)
      const z      = positions.getZ(index)
      const height = archipelago.field.heightAt(x, z)
      const over   = height - waterLevel

      positions.setY(index, height)

      // Three metres of water is where the depth mask saturates, so the drowned
      // skirt fades into the same silt the seabed is, and the join needs no
      // blend of its own.
      if (over <= 0)
        paint.copy(tide).lerp(wet, smoothstep(0, -3, over))
      else
        paint.copy(tide).lerp(dry, smoothstep(0, 0.7, over))
          .lerp(crown, smoothstep(0.9, 2.2, over) * 0.5)

      // The tidal band, painted rather than modelled. A rock forty metres across
      // seen from two hundred does not show individual weed — it shows a dark
      // ring at the waterline, and the honest way to draw a tint is a tint. The
      // clumps `dressing.ts` stamps into the same band are the close-zoom detail
      // over the top of this, not the thing that makes it read.
      //
      // Both read `littoral`, so the paint and the weed standing on it cannot
      // disagree about where the tide reaches. Zeroing `weedDepth` collapses the
      // band here and empties the scatter there, which is the one switch.
      paint.lerp(weed, weedShade * Math.min(
        smoothstep(-weedDepth, -weedDepth * 0.5, over),
        smoothstep(weedRise, weedRise * 0.4, over),
      ))

      paint.multiplyScalar(0.9 + hash2(x * 0.11, z * 0.11) * 0.17)
      paint.toArray(colors, index * 3)
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    return geometry
  })
}

/**
 * One seabed, every island's patch, the holms and the rocks in the water
 * between them, merged into one draw. Each patch keeps its own
 * metres-per-segment density.
 */
export function createArchipelagoTerrain (
  config:       ScapeConfig,
  archipelago:  ArchipelagoSurvey,
  material:     Material,
  baseSegments: number,
  rigCuts:      number,
): Mesh {
  const pieces: BufferGeometry[] = []
  const seabed                   = new PlaneGeometry(archipelago.size, archipelago.size, 1, 1)
  seabed.rotateX(-Math.PI / 2)

  const seabedPositions = seabed.getAttribute('position')
  const seabedColors    = new Float32Array(seabedPositions.count * 3)
  const seabedColor     = new Color(config.palette.silt)

  for (let index = 0; index < seabedPositions.count; index += 1) {
    seabedPositions.setY(
      index,
      config.terrain.waterLevel - config.terrain.seabedDrop - 0.3,
    )
    seabedColor.toArray(seabedColors, index * 3)
  }

  seabed.setAttribute('color', new BufferAttribute(seabedColors, 3))
  pieces.push(seabed)

  for (const landmass of archipelago.landmasses) {
    const segments = patchSegments(
      config.terrain.size,
      landmass.config.terrain.size,
      baseSegments,
      landmass.detail,
    )

    const exact = landmass.survey.field
    const size  = landmass.config.terrain.size

    // Read through a lattice on the mesh's own vertices: each vertex asks the
    // field once, and the slope and normal the painter wants come off its
    // neighbours instead of four more full reads each.
    const ground = latticeField(exact, size / segments, -size / 2, -size / 2)

    const geometry = terrainGeometry(
      landmass.config,
      landmass.survey.layout,
      ground,
      segments,
      landmass.survey.peat,
      landmass.survey.dunes,
      landmass.survey.crag,
      landmass.survey.saltings,
    )

    geometry.translate(landmass.origin.x, 0, landmass.origin.z)
    pieces.push(geometry)

    // The ruts and the rigs carry their own density rather than the terrain
    // grid's, which is the whole reason they exist as geometry. They still
    // merge into the same draw.
    for (const laid of laidPatches(
      landmass.config,
      landmass.survey.layout,
      latticeField(landmass.survey.field, size / segments, -size / 2, -size / 2),
      segments,
      rigCuts,
      landmass.survey.peat,
      landmass.survey.dunes,
      landmass.survey.crag,
      landmass.survey.saltings,
    )) {
      laid.translate(landmass.origin.x, 0, landmass.origin.z)
      pieces.push(laid)
    }
  }

  pieces.push(...archipelago.holms.list.map(holm => holmGeometry(config, holm, archipelago.field, baseSegments)))
  pieces.push(...skerryGeometry(config, archipelago, baseSegments))

  const merged = mergeGeometryList(pieces.map(markRoughGround), false)
  for (const piece of pieces)
    piece.dispose()

  merged.computeBoundingSphere()
  return terrainMesh(merged, material)
}

// perf: one draw. Colour and height are baked at build time, so the per-frame
// cost is a single vertex-coloured standard material with no texture fetch
// beyond the shared cloud-shadow map.
