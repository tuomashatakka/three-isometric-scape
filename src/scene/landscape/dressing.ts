import { Group, Matrix4, Mesh } from 'three'
import type { BufferGeometry, Camera, InstancedMesh } from 'three'
import { createSeededRng } from 'threejs-scene'

import { createClaimIndex } from './claims.ts'
import { latticeSurvey } from './lattice.ts'
import { createPlacementField, mergeGeometryList, scatterInstances } from 'threejs-scene/modules/assets'
import type { ScapeConfig } from '../config.ts'
import { buildFarProp, buildProp, resolvePalette } from '../props/index.ts'
import type { PropName } from '../props/index.ts'
import type { ScapeMaterials } from '../props/material.ts'
import { Ploppable, baseFootprint } from '../props/ploppable.ts'
import type { Footprint } from '../props/ploppable.ts'
import { BEACON_SINK } from '../props/beacon.ts'
import { castersOf, propCaster, standCasting } from '../props/casters.ts'
import { CROFT_SINK } from '../props/croft.ts'
import { MILL_SINK } from '../props/mill.ts'
import type { AtmosphereQuality } from '../quality.ts'
import { PLOP_SINK } from './fixtures.ts'
import type { TiltWeight } from './align.ts'
import type { ArchipelagoSurvey, LandmassSurvey } from './archipelago.ts'
import { BEACON_FOOTING } from './beacon.ts'
import { CROFT_FOOTING } from './croft.ts'
import { KILN_FOOTING, kilnSill } from './kiln.ts'
import { createGroundContact, isFoliage, isLoose, raiseArch, raiseHillSites, raiseWreck, trackPointNear } from './dressing-helpers.ts'
import { raiseWaterfront } from './dressing-harbour.ts'
import { raiseEnclosures } from './dressing-enclosures.ts'
import type { Walling } from './dressing-enclosures.ts'
import { raiseCrossings } from './dressing-crossing.ts'
import { raiseWatermill } from './dressing-watermill.ts'
import { createDressingSampling } from './dressing-sampling.ts'
import { createScatterRules, createZoneTests } from './dressing-zones.ts'
import { createGrazingTest } from './grazing.ts'
import { yawAlong } from './layout.ts'
import type { Plot, Vec2 } from './layout.ts'
import { createSkerrySampler, createTreadSampler } from './samplers.ts'
import { raiseWashLine } from './wash.ts'
import { createScatterLod } from './scatter-lod.ts'
import { familyChroma, instanceTone } from './instance-tone.ts'
import type { ScatterLodConfig } from './scatter-lod.ts'
import { hypot } from '../hypot.ts'

/** A building's geometry is in its own frame: the mesh's world matrix places its caster. */
const IDENTITY = new Matrix4()


export interface Dressing {
  object: Group

  /** Pick which scatter draws are worth drawing from this camera. See `scatter-lod.ts`. */
  update(camera: Camera, canvasHeight: number, lod: ScatterLodConfig): void
  dispose(): void
}

interface ScatterSampling {
  sample?:     () => Vec2
  quota?:      readonly (() => Vec2)[]
  claimScale?: number

  /**
   * What the ground under a spot does to the size of what stands on it, 0..1.
   *
   * The one thing in here that is about the *prop* rather than about where the
   * darts are thrown, and it earns the seat: the scale range is a pair of
   * constants at the call site, and a tree at the treeline is not a tree rolled
   * small — it is a tree of that size *because of where it is*. Multiplied into
   * the roll rather than replacing it, so the wood keeps its own variety.
   */
  scaleBy?: (x: number, z: number) => number
}

const TAU = Math.PI * 2

/**
 * How much of the ground's lean each family of prop takes.
 *
 * Five answers rather than one, because "does this thing stand plumb" is a
 * question about what the thing *is*. See `align.ts` for the rotation itself.
 */
const TILT = {

  /** Stone. It was left where it rolled and it is lying on the hill entirely. */
  loose: 1,

  /** Timber the sea or the wind put down, which is nearly the same thing. */
  fallen: 0.85,

  /**
   * Set down by somebody, on whatever ground they had.
   *
   * The dead spruce is in here rather than with the growing ones on purpose: a
   * trunk that is still alive corrects toward the light every year, and one that
   * is not has stopped.
   */
  placed: 0.55,

  /** Grows toward the light whatever it is rooted in, and mostly wins. */
  rooted: 0.28,

  /**
   * On four legs — the one thing in the scape that levels itself.
   *
   * Not zero, though. An animal on a hillside stands square to gravity and
   * *reads* as leaning slightly into the slope, because its legs are shorter
   * uphill than down; taking none of the ground's lean at all is what makes a
   * sheep on a bank look like a sheep hovering beside one.
   */
  footed: 0.2,
} as const

/**
 * How much ground a plinth is willing to bridge, in metres.
 *
 * A foundation exists to take up the difference between a level floor and
 * ground that is not; past about a metre it stops reading as a foundation and
 * starts reading as a building on stilts. That is a siting problem, and the
 * honest fix is to move the building rather than to grow more stone under it.
 */
const PLINTH_REACH = 1.1

/**
 * How much wider than its own floor a turf cutting is kept clear, as a factor.
 *
 * Half again, which on the config's working is a ten-metre clearing round a
 * seven-metre floor. Not tidiness: peat forms where the ground has been too wet
 * for trees for five thousand years, so a bank with spruces rooted at the lip of
 * it is a bank cut in ground that has no peat in it — and a canopy is three or
 * four metres wide, so anything less than this puts branches over the floor even
 * when the trunk is outside it.
 */
const CUTTING_CLEARING = 1.5

/**
 * The share of the dune ridge at which the ordinary sward gives up, 0..1.
 *
 * A third of the belt's own crest, which on the authored profile is most of the
 * ridge and none of the landward apron — so the sand thins back into meadow
 * rather than ending at a line. Not tidiness either: turf cannot hold in sand
 * that is moving, and the sand is moving wherever there is enough of it to bury
 * what tries. Under this the grass keeps the ground and shares it with the
 * marram; over it the marram has the belt to itself, which is what makes a dune
 * read as a different surface rather than as a green hill of the usual kind.
 */
const SWARD_SMOTHERED = 0.34

/**
 * The share of the salt-marsh turf at which the ordinary sward drowns, 0..1.
 *
 * The same rule as {@link SWARD_SMOTHERED} written for the other deposit, and
 * held lower than it because the two grounds refuse turf for opposite reasons.
 * Sand refuses it *mechanically* — the grass can live on a dune and cannot hold
 * in sand that is moving — so the line is drawn where the sand starts moving. A
 * saltings refuses it outright: a meadow tuft standing in ground the sea covers
 * on every spring tide is dead by the second month, whatever share of the flat
 * it is on. So a quarter, which on the fade is the mud's own edge, and the
 * cordgrass has everything above it.
 */
const SWARD_DROWNED = 0.25

/** Metres between the points of the ground lattice the scatter rules read. */
const DRESSING_LATTICE = 0.75


type Placed = NonNullable<ReturnType<Parameters<typeof scatterInstances>[0]['place']>>

/** A placement before its colour: `shade` is the instance's grey, about 1. */
type Shaded = Omit<Placed, 'tint' | 'at'> & { at: [number, number, number], shade: number }

/**
 * Everything that stands on the ground.
 *
 * Two placement strategies, chosen by what the prop is for:
 *
 * - **Structural** props (trees, boulders, bales) go through
 *   `createPlacementField`, which enforces mutual spacing. That matters — two
 *   spruces in the same square metre read as a mistake.
 * - **Ground cover** (grass, crops, cobbles) uses a plain jittered scatter with
 *   no mutual test at all. Overlap is invisible at this density and the solver's
 *   spacing check is O(claims) per attempt, so routing nine hundred grass tufts
 *   through it would cost more than the rest of the build put together.
 */
export function createDressing (
  config:       ScapeConfig,
  surveyed:     ArchipelagoSurvey,
  materials:    ScapeMaterials,
  quality:      AtmosphereQuality,
): Dressing {
  // Every rule below reads the ground through a lattice (see `latticeSurvey`);
  // where a prop *stands* is still the drawn surface, so nothing floats for it.
  const archipelago = latticeSurvey(surveyed, DRESSING_LATTICE)
  const root        = Object.assign(new Group(), { name: 'scape-dressing' })

  const rng              = createSeededRng(config.seed).fork('dressing')
  const palette          = resolvePalette()
  const { field, paths } = archipelago
  const extent           = archipelago.size * 0.49
  const water            = config.terrain.waterLevel
  const owned            = {
    geometries: [] as BufferGeometry[],
    instances:  [] as InstancedMesh[],
  }
  const farForms             = new Map<string, BufferGeometry>()
  const plopped: Ploppable[] = []
  const {
    sampleSpot,
    samplePasture,
    sampleYard,
    sampleHarbour,
    sampleGrazing,
    samplePeat,
    pastureQuota,
    yardQuota,
    harbourQuota,
    grazingQuota,
    peatQuota,
    grazings,
    workings,
    areaScale,
  }              = createDressingSampling(config, archipelago, rng)
  // Where anything standing on the ground meets it, and which way that ground
  // faces. All three live next door in `dressing-helpers.ts`, because none of
  // them is about dressing — they are facts about the terrain as drawn.
  const { heightAt, surfaceAt, standing } = createGroundContact(
    config,
    archipelago,
    quality.terrainSegments,
  )

  // `spread` is which world the count is a count *of*. Almost everything is
  // dressing islands, so island area is the default. The guard is not: sixteen
  // chains are thrown whatever the archipelago's area, so a budget aimed at the
  // rocks that took `areaScale` would be multiplied by five islands it has
  // nothing to do with. Naming the scale is cheaper than discovering it as
  // five times the weed nobody asked for.
  const budget   = (count: number, spread = areaScale): number =>
    Math.max(
      archipelago.landmasses.length,
      Math.round(count * quality.scatterScale * spread),
    )

  const { reserve, spacingClear } = createClaimIndex(createPlacementField({
    rng:       rng.fork('solver'),
    extent,
    heightAt,
    minHeight: water + 0.3,
  }))

  // ---- feature tests -------------------------------------------------------

  const zones                                                                                            = createZoneTests(archipelago)
  const { onTrack, onPath, onPlot, onCourse, onPasture, atTarnMargin, onIce, onDune, onSaltings, clear } = zones

  // ---- hero props ----------------------------------------------------------

  const heroes: BufferGeometry[] = []

  /** Where the harbours ended up, so their shallows can be dressed as their own. */
  const harbourAnchors: Vec2[] = []

  /**
   * `variant` is for the props there is more than one of. Every hero is built
   * from a fork named after the prop, which is what keeps one seed giving one
   * farmhouse — and which would otherwise give a churchyard fourteen copies of
   * the same stone, leaning the same way.
   */
  function placeHero (
    name:  PropName,
    x:     number,
    z:     number,
    angle: number,
    sink = 0.12,
    variant = '',
  ): void {
    heroes.push(standCasting(buildProp(name, rng.fork(`hero-${name}${variant}`), palette), x, heightAt(x, z) - sink, z, angle))
  }

  function placeHeroAt (name: PropName, x: number, y: number, z: number, angle: number): void {
    heroes.push(standCasting(buildProp(name, rng.fork(`hero-${name}`), palette), x, y, z, angle))
  }

  /** The drop across a building's footprint, which is the plinth it would need. */
  function plinthFor (footprint: Footprint, x: number, z: number, angle: number): number {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let low  = Infinity
    let high = heightAt(x, z)

    for (let step = 0; step < 16; step += 1) {
      const around = step / 16 * TAU
      const lx     = footprint.x + Math.cos(around) * footprint.halfW
      const lz     = footprint.z + Math.sin(around) * footprint.halfD
      const level  = heightAt(x + lx * cos - lz * sin, z + lx * sin + lz * cos)

      low  = Math.min(low, level)
      high = Math.max(high, level)
    }

    return high - low
  }

  /**
   * Walk a building in from where it was wanted to where it can stand.
   *
   * The upland barn is the case this exists for. `findPasture` measures the
   * roughness of the meadow at 0.55 of its radius, and the barn was then set at
   * 0.68 — out past the ground that was actually tested, with a footprint that
   * reaches past the wall on top of that. On this island that left two thirds of
   * it over the shoulder where the pasture falls away, needing three and a half
   * metres of plinth: a stone tower with a hay barn on it.
   *
   * So the spot is *found* rather than asserted, the way every other placement
   * in this scape is. It gives up the offset before it gives up standing on the
   * ground, and if nothing on the line qualifies it takes the flattest of them
   * rather than refusing to build the barn.
   *
   * **Only for buildings nothing is routed to.** The five steading buildings
   * must not use this: their doorstep paths are traced in `survey.ts` from
   * `steadingPlaces`, before any of this runs, so a building that moved here
   * would leave its path leading to where it used to be. The upland barn is
   * safe because the meadow's path is worn to the *gateway* in the wall, which
   * is a fact about the pasture and not about the barn inside it.
   */
  function standable (footprint: Footprint, x: number, z: number, angle: number, toward: Vec2): Vec2 {
    let best     = { x, z }
    let bestDrop = Infinity

    for (let step = 0; step <= 10; step += 1) {
      const t    = step / 10
      const cx   = x + (toward.x - x) * t
      const cz   = z + (toward.z - z) * t
      const drop = plinthFor(footprint, cx, cz, angle)

      if (drop < bestDrop) {
        bestDrop = drop
        best     = { x: cx, z: cz }
      }

      // Far enough in. Keeping the barn as near the wall as it can honestly
      // stand is the whole point of walking rather than jumping to the middle.
      if (drop <= PLINTH_REACH)
        return { x: cx, z: cz }
    }

    return best
  }

  /**
   * A building, stood on ground-following footings.
   *
   * The five buildings are the only props that leave the merged steading draw,
   * and they earn it: a merged geometry is baked at build time and can only
   * ever sit at one height, while a {@link Ploppable} resolves its own floor
   * from the footprint and grows a foundation down onto whatever is under it.
   * Five extra draws against the same material is not a state change.
   */
  function raiseBuilding (
    name:   PropName,
    x:      number,
    z:      number,
    angle:  number,
    toward: Vec2 | null = null,
  ): void {
    const geometry = buildProp(name, rng.fork(`hero-${name}`), palette)

    // What the building stands on, not what it reaches over. Measured from the
    // geometry at its base rather than from the bounding box, because a roof
    // overhang put the plinth a quarter of a metre outside the aitta's walls
    // and levelled the floor against ground no wall of it touches.
    const footprint = baseFootprint(geometry)
    const site      = toward ? standable(footprint, x, z, angle, toward) : { x, z }

    x = site.x
    z = site.z

    const body         = new Mesh(geometry, materials.ground)
    body.name          = name
    body.castShadow    = true
    body.receiveShadow = true

    // A block to the contact shade (`props/casters.ts`): the phone's seat and sun shadow for the house.
    body.userData.casters = propCaster(geometry, IDENTITY)

    const prop = new Ploppable(name, heightAt)
    prop.addPart('body', body)
    prop.plop(x, z, {
      angle,
      footprint:  { ...footprint, halfW: footprint.halfW * 0.9, halfD: footprint.halfD * 0.9 },
      skirt:      materials.ground,
      skirtColor: palette.granite,
    })

    root.add(prop)
    plopped.push(prop)

    // The claim still answers to the whole prop, roof included — two barns that
    // do not overlap at the sill can still overlap at the eaves.
    geometry.computeBoundingBox()

    const bounds = geometry.boundingBox
    const reach  = bounds
      ? Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.5
      : 3

    reserve(x, z, reach + 1.4)
  }

  /**
   * The buildings, arranged around the yard so they face each other.
   *
   * The arrangement itself lives in `steading.ts`, because the footpaths are
   * worn between these places and are painted into the ground before any of
   * this is raised on it. Two copies of the arrangement is how a path ends up
   * leading to where the barn used to be.
   */
  function raiseSteading (landmass: LandmassSurvey): void {
    const { farmhouse, barn, aitta, woodshed, sauna, well, cart, logPile, flagpole } =
      landmass.survey.places
    const { x: ox, z: oz } = landmass.origin

    raiseBuilding('farmhouse', farmhouse.x + ox, farmhouse.z + oz, farmhouse.angle)
    raiseBuilding('barn', barn.x + ox, barn.z + oz, barn.angle + 0.4)
    raiseBuilding('aitta', aitta.x + ox, aitta.z + oz, aitta.angle)
    raiseBuilding('woodshed', woodshed.x + ox, woodshed.z + oz, woodshed.angle)
    raiseBuilding('sauna', sauna.x + ox, sauna.z + oz, sauna.angle)

    placeHero('well', well.x + ox, well.z + oz, rng.range(0, TAU))
    placeHero('flagpole', flagpole.x + ox, flagpole.z + oz, 0)
    placeHero('cart', cart.x + ox, cart.z + oz, rng.range(0, TAU))
    placeHero('logPile', logPile.x + ox, logPile.z + oz, rng.range(0, TAU))

    for (const anchor of [ well, logPile ])
      reserve(anchor.x + ox, anchor.z + oz, 4)

    // The posts and rope; the cloth is `wash.ts`'s own draw.
    raiseWashLine(landmass, config, heightAt, rng.fork(`wash-line-${landmass.id}`), palette, heroes, (x, z, r) => reserve(x, z, r))

    // The hay rack belongs beside a field, not in the yard.
    const firstPlot: Plot | undefined = landmass.survey.layout.plots[0]
    if (firstPlot) {
      const rackX = firstPlot.x + ox + Math.cos(firstPlot.rotation) * (firstPlot.halfW + 1.6)
      const rackZ = firstPlot.z + oz + Math.sin(firstPlot.rotation) * (firstPlot.halfW + 1.6)
      placeHero('hayRack', rackX, rackZ, firstPlot.rotation + Math.PI / 2)
      reserve(rackX, rackZ, 5)
    }
  }

  /** The things that answer to the terrain rather than to the yard. */
  function raiseOutlying (landmass: LandmassSurvey): void {
    const { survey, config: localConfig } = landmass
    const { layout }                      = survey
    const { x: ox, z: oz }                = landmass.origin

    // Track furniture: a gate where the track reaches the yard, a mailbox beside it.
    const gateSpot = trackPointNear(layout, layout.yard.radius * 1.05)
    if (gateSpot) {
      placeHero('gate', gateSpot.x + ox, gateSpot.z + oz, gateSpot.angle + Math.PI / 2)
      placeHero(
        'mailbox',
        gateSpot.x + ox + Math.cos(gateSpot.angle) * 2.1,
        gateSpot.z + oz + Math.sin(gateSpot.angle) * 2.1,
        gateSpot.angle,
      )
    }

    raiseWaterfront({
      origin:  landmass.origin,
      survey,
      config:  localConfig,
      quality,
      rng,
      palette,
      water,
      heightAt,
      placeHero,
      placeHeroAt,
      reserve: (x: number, z: number, radius: number) => reserve(x, z, radius),
      heroes,
      anchors: harbourAnchors,
    })

    // The smokehouse, up the bank from the boats. Plopped rather than merged
    // into the steading draw, for the reason the five farmstead buildings are:
    // a shore bank slopes, and a merged geometry is baked at build time and can
    // only ever sit at one height. Its own socle takes up what is left of the
    // fall the site search already refused to exceed.
    if (survey.smokehouse) {
      const { x, z, angle } = survey.smokehouse

      raiseBuilding('smokehouse', x + ox, z + oz, angle)
    }

    // The lime kiln, cut into the brae along the same bank. Merged at the sill
    // rather than plopped, and it is the one building here that could not be
    // plopped: a `Ploppable` levels on the high side of its footprint and grows
    // a foundation down to the low side, and on a kiln that foundation walls up
    // the draw arch — the one opening the building has. So it is set down at the
    // ground under its own arch and the bank behind it swallows whatever it
    // reaches of the back of the drum, which is what being cut into a brae looks
    // like and costs no draw call at all.
    if (survey.kiln) {
      const { x, z, angle } = survey.kiln
      const sill            = kilnSill(survey.kiln)

      placeHeroAt('kiln', x + ox, heightAt(sill.x + ox, sill.z + oz) - PLOP_SINK, z + oz, angle)
      reserve(x + ox, z + oz, KILN_FOOTING)
    }

    // The hut and the barrow, which are the two things out on the open fell.
    // The hut is merged and the mound is plopped, and the difference is the
    // argument order: a barrow is a pile of the ground it stands on, so it has
    // no business being baked at one height and set down on ground that is not
    // at it — the skirt a `Ploppable` grows is the apron a mound on a slope is
    // revetted with, which is why the kerb's own fall gate can be as generous
    // as it is.
    raiseHillSites(
      survey,
      landmass.origin,
      placeHero,
      raiseBuilding,
      (x, z, radius) => reserve(x, z, radius),
    )

    raiseWatermill(survey.watermill, landmass.origin, walling)

    // The windmill, out on the shoulder the survey found for it. Merged rather
    // than plopped, unlike the five farmstead buildings: a mill stands on four
    // dry-laid piers and the search already refused ground the trestle could
    // not sit level on, so there is nothing here for a cut foundation to do.
    // The reserve is what it does need — the solver has no idea the mill exists,
    // and a spruce grown inside the sail sweep is a spruce being turned into
    // firewood four times a minute.
    if (layout.mill) {
      const millX = layout.mill.x + ox
      const millZ = layout.mill.z + oz

      placeHero('windmill', millX, millZ, yawAlong(layout.mill.bearing), MILL_SINK)
      reserve(millX, millZ, config.mill.sailSpan * 0.5 + 1)
    }

    // The light, out on whichever rock the survey found furthest from the
    // island. Merged like the mill and for the same reason — a tower on a
    // levelled plinth of its own would sit on a shelf cut into a skerry that is
    // barely wider than the plinth. The reserve keeps the storm boulders clear
    // of the driftwood and the pines the scatter would otherwise seed on top of
    // them; nothing is routed to it, because a seamark is reached by boat.
    if (survey.beacon) {
      const beaconX = survey.beacon.x + ox
      const beaconZ = survey.beacon.z + oz

      placeHero('lighthouse', beaconX, beaconZ, yawAlong(survey.beacon.bearing), BEACON_SINK)
      reserve(beaconX, beaconZ, BEACON_FOOTING + 1.2)
    }

    // The croft, on whichever rock the survey found the shortest row to. Merged
    // like the light beside it and for the same reason: an islet is a dome a few
    // metres across, and a plopped foundation would cut a shelf into most of it.
    // Its own socle takes up the fall the site search already refused to exceed.
    // The angle is the site's own — a `Standing`, aimed at the harbour by
    // `faceToward`, so it needs no `yawAlong`.
    if (survey.croft) {
      const croftX = survey.croft.x + ox
      const croftZ = survey.croft.z + oz

      placeHero('croft', croftX, croftZ, survey.croft.angle, CROFT_SINK)
      reserve(croftX, croftZ, CROFT_FOOTING + 1)
    }

    // The hull, on whichever rock the survey found low enough to have caught
    // one. Out in `dressing-helpers.ts` for the reason the shieling is: this
    // function is at the lint config's statement ceiling and the wreck had to
    // cost it exactly one. Nothing is routed to her, because there is nothing
    // out there to walk to.
    raiseWreck(
      survey.wreck,
      landmass.origin,
      placeHero,
      (x, z, radius) => reserve(x, z, radius),
    )

    // The hole in the headland, which is geometry rather than ground and so is
    // the one landform the dressing has to draw. Out in `dressing-helpers.ts`
    // for the wreck's reason, and costing this function the same one statement.
    raiseArch(survey.crag?.arch ?? null, landmass.origin, {
      water,
      blocks:  quality.archBlocks,
      rng,
      palette,
      heightAt,
      reserve: (x, z, radius) => reserve(x, z, radius),
      heroes,
    })
  }

  /**
   * Collapse one island's hero props into one geometry.
   *
   * They are static, so one merged draw beats fifteen — but one an *island*,
   * because a close frame stands on one of six and culls the other five.
   */
  function mergeSteading (): void {
    if (heroes.length === 0)
      return

    const merged  = mergeGeometryList(heroes, false)
    const casters = castersOf(heroes)
    for (const geometry of heroes.splice(0))
      geometry.dispose()

    merged.computeBoundingSphere()

    const steading            = new Mesh(merged, materials.ground)
    steading.name             = 'farmstead'
    steading.castShadow       = true
    steading.receiveShadow    = true
    steading.userData.casters = casters

    // Every building in it is baked into the merged geometry at its own place,
    // so the mesh holding them all sits at the origin and never leaves.
    steading.matrixAutoUpdate = false
    root.add(steading)
    owned.geometries.push(merged)
  }

  // What the walls and fences reach back through. Assembled rather than closed
  // over, because the enclosures moved out to their own module the run the
  // churchyard arrived — see `dressing-enclosures.ts`.
  const walling: Walling = {
    heightAt,
    waterLevel:   water,
    rng,
    palette,
    reserve:      (x, z, radius) => reserve(x, z, radius),
    addHero:      geometry => heroes.push(geometry),
    placeHero,
    raiseBuilding,
    dykeSpacing:  quality.dykeSpacing,
    fencePalings: quality.fencePalings,
    bridgeBoards: quality.pierBoards,
  }

  /**
   * Everything one island carries, in the order it was built in.
   *
   * The yard first, then what stands away from it, then what is walled or
   * fenced, and the bridges last — a crossing is sited on treads that are worn
   * between places, so there is nothing to bridge until the places are there.
   */
  function raiseLandmass (landmass: LandmassSurvey): void {
    raiseSteading(landmass)
    raiseOutlying(landmass)
    raiseEnclosures(landmass, walling)
    raiseCrossings(landmass, walling)
    mergeSteading()
  }

  archipelago.landmasses.forEach(raiseLandmass)

  // ---- structural scatter --------------------------------------------------
  //
  // The solver owns the claims registry; the candidate loop lives here. That
  // split is deliberate: `place()` claims a spot the moment it satisfies the
  // *query*, so a caller that then rejects it on its own rules — a slope test,
  // a ridge-density roll — leaves a claim behind that blocks everyone else. A
  // few hundred of those and the field is saturated with nothing in it. So the
  // rules are tested first and only an accepted spot is `reserve()`d.

  function tryPlace (
    radius:     number,
    accept:     (x: number, z: number) => boolean,
    attempts = 26,
    sample = sampleSpot,
    claimScale = 1,
  ): Vec2 | null {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const { x, z } = sample()

      if (!accept(x, z) || zones.onCauseway(x, z) || !spacingClear(x, z, radius, claimScale))
        continue

      reserve(x, z, radius)
      return { x, z }
    }
    return null
  }

  const {
    conifer, stoneRule, openGround, beachRule, birchRule, juniperRule, plotEdge, inPasture, inYard,
    canopy, inTheWood,
  } = createScatterRules(config, archipelago, field, rng, zones)


  // The same predicate the flocks were sited with — see `grazing.ts`. The
  // survey answers *where* the ground is; this answers whether one dart thrown
  // at it landed on grass rather than in the beck running through it.
  const onGrazing = createGrazingTest(archipelago, config, zones)

  /** Populate the ground, biggest footprints first. */
  function dressGround (): void {
    // The turf cuttings, claimed before anything is scattered. A peat bank is
    // bare ground by definition — it is ground somebody carried the turf off —
    // and the zone tests keep the cover off the floor itself, but a spruce
    // rooted a metre outside the edge still stands its whole canopy over the
    // working. So the solver is told about it the way it is told about a
    // building, and at half again the floor's own radius: what a cutting stands
    // in is a clearing, because blanket peat and a spruce wood are two things
    // the same ground cannot be doing at once.
    for (const working of workings)
      reserve(working.x, working.z, working.radius * CUTTING_CLEARING)

    // Standing water off the harbour. Tied to the harbour rather than to the
    // waterline in general: a stake belongs to the people who drove it.
    // The drying ground: the stripped floor itself, and the couple of metres of
    // moor beyond its back edge that the cutting has not reached yet. Ricks are
    // stood on both — on the floor while the face is being worked, and off it
    // once there is somewhere dry to put them — so one test covers both by
    // asking the working's disc rather than its rectangle.
    const onWorking = (x: number, z: number): boolean =>
      zones.onPeat(x, z) ||
        workings.some(working => hypot(x - working.x, z - working.z) < working.radius) &&
        heightAt(x, z) > water + 0.4

    const harbourShallows = (x: number, z: number): boolean => {
      if (!harbourAnchors.some(anchor => hypot(x - anchor.x, z - anchor.z) <= 30))
        return false

      const height = heightAt(x, z)
      return height < water - 0.25 && height > water - 1.7
    }

    // Biggest footprints first — a field already full of saplings has no room
    // left for a boulder, and the reverse is never a problem.
    scatterStructural('erratic', config.dressing.erratic, 1.6, stoneRule(0.2), 0.7, 1.4, 40, {}, TILT.loose)
    scatterStructural('cairn', config.dressing.cairn, 1.3, stoneRule(0.6), 0.85, 1.2, 40, {}, TILT.placed)

    // The five that answer to the treeline, and the four of them that are
    // scaled by it. Juniper is not: a juniper on the bare top is not a stunted
    // juniper, it is a juniper on the ground it prefers, and shrinking it there
    // would have taken the plant out of the one place this run gave it.
    scatterStructural('pine', config.dressing.pine, 0.9, conifer(0.7, 2.4, 0.6), 0.7, 1.35, 40, { scaleBy: canopy }, TILT.rooted)
    scatterStructural('spruce', config.dressing.spruce, 0.6, conifer(1, 1, 0.7), 0.62, 1.5, 40, { scaleBy: canopy }, TILT.rooted)
    scatterStructural('birch', config.dressing.birch, 0.7, birchRule, 0.68, 1.3, 40, { scaleBy: canopy }, TILT.rooted)
    scatterStructural('deadSpruce', config.dressing.deadSpruce, 0.6, conifer(0.5, 0.8, 0.9), 0.6, 1.2, 40, { scaleBy: canopy }, TILT.placed)
    scatterStructural('juniper', config.dressing.juniper, 0.55, juniperRule, 0.7, 1.35, 34, {}, TILT.rooted)
    scatterStructural('hayBale', config.dressing.hayBale, 1, plotEdge, 0.85, 1.15, 90, {}, TILT.placed)
    scatterStructural(
      'barrel',
      config.dressing.barrel,
      0.5,
      inYard,
      0.85,
      1.1,
      90,
      { sample: sampleYard, quota: yardQuota, claimScale: 0.55 },
    )
    scatterStructural(
      'firewood',
      config.dressing.firewood,
      0.7,
      inYard,
      0.9,
      1.1,
      90,
      { sample: sampleYard, quota: yardQuota, claimScale: 0.55 },
    )
    scatterStructural('fieldStone', config.dressing.fieldStone, 0.45, stoneRule(-0.4), 0.7, 1.5, 30, {}, TILT.loose)
    scatterStructural('driftwood', config.dressing.driftwood, 0.7, beachRule(0.4), 0.75, 1.3, 30, {}, TILT.fallen)
    scatterStructural(
      'mooringPost',
      config.dressing.mooringPost,
      1.1,
      harbourShallows,
      0.8,
      1.2,
      34,
      { sample: sampleHarbour, quota: harbourQuota, claimScale: 0.5 },
    )
    // Sampled from the pasture's own disc: forty darts thrown at the island
    // land inside a twelve-metre circle about once, and none of those ones
    // survive the barn's claim on the middle of it.
    scatterStructural(
      'hayPole',
      config.dressing.hayPole,
      0.8,
      inPasture,
      0.85,
      1.15,
      40,
      { sample: samplePasture, quota: pastureQuota, claimScale: 0.35 },
    )
    scatterStructural(
      'sapling',
      config.dressing.sapling,
      0.35,
      inTheWood(openGround(0.5, 0.95)),
      0.7,
      1.5,
      30,
      { scaleBy: canopy },
      TILT.rooted,
    )
    scatterStructural(
      'stump',
      config.dressing.stump,
      0.35,
      inTheWood(openGround(0.6, 0.85)),
      0.75,
      1.4,
      30,
      {},
      TILT.rooted,
    )

    // ---- ground cover --------------------------------------------------------

    // Grass takes almost everything — the road and the tread are the only ground
    // it is kept off, and a tuft in a tilled plot is a weed rather than a
    // mistake. Ice is the exception, and it is not a taste: this rule reads
    // *height above the water*, and the surface of a cap is the highest, driest,
    // gentlest ground in the archipelago by that measure. Without the refusal
    // the dome comes up in grass.
    scatterCover('grass', config.dressing.grass, (x, z) => {
      const height = heightAt(x, z)
      return height > water + 0.2 && !onTrack(x, z) && !onPath(x, z) && !onIce(x, z) &&
        onDune(x, z) < SWARD_SMOTHERED &&
        (onPlot(x, z) === 0 || onCourse('ley', x, z) > 0.35 || rng.next() > 0.75) &&
        onSaltings(x, z) < SWARD_DROWNED
    }, 0.6, 1.5, 0, 16, true, sampleSpot, TILT.rooted)

    // The one plant that grows where the sward cannot. Its own scatter rather
    // than a bias on the grass, because the two are opposite answers to the same
    // ground: the deeper the sand the worse it is for turf and the better it is
    // for marram, so the roll rises with the belt's own claim and the tussocks
    // are thickest along the ridge the blowouts have not taken.
    //
    // The roll comes first and is therefore always drawn. `rng` is the
    // dressing's shared stream, and a short-circuit past a draw moves every prop
    // stamped after this one — the trap the causeway test documents.
    scatterCover('marram', config.dressing.marram, (x, z) => {
      const roll = rng.next()
      return roll < onDune(x, z) && !onTrack(x, z) && !onPath(x, z)
    }, 0.75, 1.35, 0, 16, true, sampleSpot, TILT.rooted)

    scatterCover('heather', config.dressing.heather, (x, z) => {
      const height = heightAt(x, z)
      return height > water + 2.6 && clear(x, z)
    }, 0.7, 1.4, 0, 16, true, sampleSpot, TILT.rooted)

    // The one cover the pasture keeps: a mown hay meadow is the flowers.
    scatterCover('wildflower', config.dressing.wildflower, (x, z) => {
      const height = heightAt(x, z)
      return height > water + 0.5 && (clear(x, z) && height < water + 4.5 || onPasture(x, z) > 0.25)
    }, 0.7, 1.5, 0, 16, true, sampleSpot, TILT.rooted)

    // The shore and the scree: wherever the turf never took, the stone under it
    // is what shows. Not foliage, whatever the default says — a cobble that
    // takes the wind sway is a cobble that rocks in the breeze.
    // The ice is refused by name, and the slope half of the rule is why: it is
    // what puts stones on the scree, and on a glaciated island it puts them all
    // over the flanks of the dome as well. A cap sheds its stones at the
    // margin; it does not carry a scree slope on its back.
    scatterCover('cobble', config.dressing.cobble, (x, z) => {
      const height = heightAt(x, z)

      return !onIce(x, z) && (height < water + 0.7 || field.slopeAt(x, z) > 0.5)
    }, 0.7, 1.4, 0, 16, false, sampleSpot, TILT.loose)

    // The paving. Sampled along the legs themselves rather than thrown at the
    // island, so the whole budget lands on the tread — which is the difference
    // between a path that has stones on it and a path that is made of them.
    const sampleTread = createTreadSampler(paths, rng.fork('tread'))

    if (sampleTread)
      scatterCover('cobble', config.dressing.pathStone, onPath, 0.42, 0.95, 0, 4, false, sampleTread, TILT.loose)

    // Two waterlines now, and the rule says so rather than pretending there is
    // one: the sea's own band, and the band round a pool four metres above it.
    // The same plant grows in both, which is the point — a reed bed is what
    // tells a reader that the disc up on the shoulder is water at all.
    scatterCover('reeds', config.dressing.reeds, (x, z) => {
      const height = heightAt(x, z)
      return height > water - 0.55 && height < water + 0.3 || atTarnMargin(x, z)
    }, 0.7, 1.5, 0, 30, true, sampleSpot, TILT.rooted)

    scatterCover('lilyPads', config.dressing.lilyPads, (x, z) => {
      const height = heightAt(x, z)
      return height < water - 0.3 && height > water - 1.8
    }, 0.8, 1.4, water + 0.02, 30)

    // The standing crop, and it stands on a field *under* corn rather than on
    // any field at all. This is where the rotation does most of its visible
    // work: a plot's own ground colour is almost entirely hidden under what
    // grows on it, so a fallow that keeps its crop is a fallow nobody can see.
    // A field resting is bare, a field down to grass is covered by the sward
    // rule above, and only the corn carries this.
    scatterCover('crop', config.dressing.crop, (x, z) =>
      onCourse('corn', x, z) > 0.35 && heightAt(x, z) > water + 0.6, 0.85, 1.15, 0, 90, true, sampleSpot, TILT.rooted)

    // The tidal band on the rocks out in the open water. Its own sampler for the
    // reason the paving has one, and its own scale for the reason `budget` now
    // takes one. The two bands are height tests and nothing else — no rule
    // anywhere says "this is a skerry", because the sampler has already decided
    // that and the height decides the rest. Which is what lets the same two
    // bands dress an island shore the day somebody points them at one.
    const sampleSkerry = createSkerrySampler(archipelago.skerries, rng.fork('skerry'))

    // No rocks, no tidal band, and no second switch anywhere that says so.
    if (sampleSkerry) {
      const { weedDepth, weedRise, lichenBase, wrack, crust } = config.littoral

      scatterCover('bladderwrack', wrack, (x, z) => {
        const height = heightAt(x, z)
        return height > water - weedDepth && height < water + weedRise
      }, 0.7, 1.4, 0, 24, true, sampleSkerry, TILT.rooted, 1)

      // Stone rather than foliage, for the reason the cobbles are: lichen that
      // took the wind sway would be a crust breathing on the rock it grew to.
      scatterCover('rockLichen', crust, (x, z) =>
        heightAt(x, z) > water + lichenBase, 0.75, 1.45, 0, 24, false, sampleSkerry, TILT.loose, 1)
    }

    // The one plant that grows where both the sward and the marram fail. Its
    // own scatter rather than a bias on either, for the marram's reason: salt
    // mud is a ground a plant specialises in or fails on, and the roll rises
    // with the flat's own turf share, so the clumps close over on the marsh top
    // and give out into the bare mud below it.
    //
    // Stamped here rather than beside the marram it is modelled on, and for the
    // reason the flock is stamped last: placement draws from one shared rng, so
    // a scatter inserted in the middle of this function moves every tree, stone
    // and tuft the batches after it place. A new cover goes on the end of the
    // covers, where it disturbs nothing.
    //
    // The roll comes first and is therefore always drawn — see the marram.
    //
    // The spread is 1 rather than the island area, for the talus's reason: a
    // saltings is a *place* and not an area of ground, and the three flats in
    // this archipelago come to about a thousand square metres of turf between
    // them.
    scatterCover('cordgrass', config.dressing.cordgrass, (x, z) => {
      const roll = rng.next()
      return roll < onSaltings(x, z) && !onTrack(x, z) && !onPath(x, z)
    }, 0.8, 1.5, 0, 16, true, sampleSpot, TILT.rooted, 1)

    // ---- the flock -----------------------------------------------------------

    // Last, and that is not a taste decision. Placement draws from one shared
    // rng — the yaw, the scale, the tint and every dart the sampler throws —
    // so a scatter inserted in the middle of this function shifts the stream
    // every batch after it reads from, and a run that added forty sheep moved
    // every tree, stone and tuft in the archipelago by a metre. The flock goes
    // on the end, where it disturbs nothing, and the solver has by then
    // reserved every trunk and boulder the animals have to keep clear of.
    //
    // The flock, on the ground the survey found for it. Sampled from the flock
    // discs rather than from the island: rough grazing is a few hundred square
    // metres of a landmass that is tens of thousands, so darts thrown at the
    // island put a budget of seventy sheep on the hill as seven. A quota per
    // flock keeps every farm's stock at its own farm, and the lambs draw from
    // the same discs, so they come up among the ewes rather than in a field of
    // their own.
    //
    // The count is scaled by the *flocks* rather than by island area, for the
    // reason the guard's weed is scaled by the rocks: a budget aimed at ground
    // the survey found is a count of what stands on that ground. Taking
    // `areaScale` here multiplied ten ewes by a seven-island archipelago the
    // ground had nothing to do with, and asked seven metres of hillside to hold
    // seventy animals — which the spacing solver then spent four hundred
    // rejected darts declining to do.
    scatterStructural(
      'sheep',
      config.dressing.sheep,
      0.9,
      onGrazing,
      0.92,
      1.08,
      40,
      { sample: sampleGrazing, quota: grazingQuota, claimScale: 0.5 },
      TILT.footed,
      grazings.length,
    )
    scatterStructural(
      'lamb',
      config.dressing.lamb,
      0.6,
      onGrazing,
      0.88,
      1.12,
      40,
      { sample: sampleGrazing, quota: grazingQuota, claimScale: 0.5 },
      TILT.footed,
      grazings.length,
    )

    // After the flock, and for the flock's own reason: this batch is the newest
    // thing in the function, so it goes where inserting it disturbs nothing
    // downstream. Scaled by the workings rather than by island area — the count
    // is ricks on *a* bank, the way the sheep count is head in *a* flock.
    scatterStructural(
      'peatStack',
      config.dressing.peatStack,
      0.72,
      onWorking,
      0.85,
      1.15,
      40,
      { sample: samplePeat, quota: peatQuota, claimScale: 0.5 },
      TILT.placed,
      workings.length,
    )

    // What came off the face. Last in the function, where the ricks are and for
    // their reason: this batch is the newest thing in here, so it goes where
    // inserting it disturbs the fewest draws downstream. It does not buy an
    // unchanged world — a landform that moves the ground moves what every
    // acceptance test after it sees, and the darts re-deal from there whatever
    // order this call is in — but it is still the right place for the newest
    // batch, and there is nothing on a shore platform for a boulder to compete
    // with anyway.
    //
    // Rolled against the talus share rather than tested against a boundary, so
    // the blocks pile against the bottom of the cliff and thin across the
    // platform the way scree actually lies — and so an island with no crag on
    // it pays only for the darts that missed.
    //
    // Structural rather than cover, and the mutual spacing is the reason: these
    // are metre-wide blocks, and two of them in the same square metre reads as
    // one broken boulder rather than as two. The roll comes first and is
    // therefore always drawn — a short-circuit past a draw is a draw the stream
    // does not make.
    //
    // The spread is 1 rather than the island area, for the guard's reason: a
    // crag is a *place* and not an area of ground, so a budget scaled by how
    // much island the archipelago has would put five islands' worth of scree on
    // five headlands whose total footprint is under a thousand square metres.
    scatterStructural('talus', config.dressing.talus, 1.1, (x, z) => {
      const roll = rng.next()

      return roll < zones.atCragFoot(x, z)
    }, 0.6, 1.45, 40, {}, TILT.loose, 1)
  }

  dressGround()

  // ---- helpers -------------------------------------------------------------

  function stamp (
    name:  PropName,
    count: number,
    place: () => Shaded | null,
    foliage = false,
  ): InstancedMesh {
    const geometry = buildProp(name, rng.fork(`scatter-${name}`), palette)
    const chroma   = familyChroma(geometry)
    const far      = buildFarProp(name, rng.fork(`scatter-${name}`), palette)
    const { mesh } = scatterInstances({
      geometry,
      material: foliage ? materials.foliage : isLoose(name) ? materials.loose : materials.ground,
      count,

      // The grey shade is the rule's own roll; the lean is where the instance
      // stands, scaled by how coloured the family is. See `instance-tone.ts`.
      place: () => {
        const spot = place()

        if (!spot)
          return null

        const { shade, ...placed } = spot

        return { ...placed, tint: instanceTone(shade, placed.at[0], placed.at[2], chroma) }
      },
    })

    mesh.name          = name
    mesh.frustumCulled = false

    // The placements live in the instance matrices; the mesh carrying them is a
    // fixed point at the origin.
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    owned.geometries.push(geometry)
    owned.instances.push(mesh)
    if (far)
      farForms.set(name, far)
    return mesh
  }

  function scatterStructural (
    name:     PropName,
    count:    number,
    radius:   number,
    accept:   (x: number, z: number) => boolean,
    minScale: number,
    maxScale: number,
    attempts = 26,
    sampling: ScatterSampling = {},
    tilt: TiltWeight = 0,
    spread?: number,
  ): void {
    const total  = budget(count, spread)
    const sample = sampling.sample ?? sampleSpot
    let placement = 0

    root.add(stamp(name, total, () => {
      const quota  = sampling.quota
      const chosen = quota && quota.length > 0
        ? quota[placement % quota.length]
        : sample

      placement += 1

      const spot = tryPlace(
        radius,
        accept,
        attempts,
        chosen,
        sampling.claimScale,
      )

      if (!spot)
        return null

      const yaw = rng.range(0, TAU)

      // A quarter of the sink it used to take. The height is the drawn surface
      // now rather than the field it was sampled from, so what is left is
      // contact rather than compensation.
      return {
        at:     [ spot.x, surfaceAt(spot.x, spot.z) - 0.025, spot.z ],
        rotate: standing(spot.x, spot.z, yaw, tilt),
        scale:  rng.range(minScale, maxScale) *
          (sampling.scaleBy ? sampling.scaleBy(spot.x, spot.z) : 1),
        shade: rng.range(0.86, 1.1),
      }
    }, isFoliage(name)))
  }

  function scatterCover (
    name:     PropName,
    count:    number,
    accept:   (x: number, z: number) => boolean,
    minScale: number,
    maxScale: number,
    fixedY:   number,
    attempts = 16,
    foliage = true,
    sample = sampleSpot,
    tilt: TiltWeight = 0,
    spread?: number,
  ): void {
    const total = budget(count, spread)
    root.add(stamp(name, total, () => {
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        const { x, z } = sample()

        // The bar, stated once here rather than folded into each of the two
        // dozen rules that exist: it is the one piece of ground in the scape
        // that nothing at all stands on, and a rule written once is a rule the
        // next scatter cannot forget. See `onCauseway`.
        //
        // *After* the caller's rule and never before it. Some of those rules
        // roll the shared rng themselves, so short-circuiting one is a draw the
        // stream does not make — which moves every prop stamped after it.
        if (!accept(x, z) || zones.onCauseway(x, z))
          continue

        const yaw = rng.range(0, TAU)

        // Anything with a fixed height is floating on the water rather than
        // lying on the ground, so it takes no tilt whatever it was asked for —
        // a lily pad on a slope is a lily pad on a hill.
        return {
          at:     [ x, fixedY || surfaceAt(x, z) - 0.02, z ],
          rotate: standing(x, z, yaw, fixedY ? 0 : tilt),
          scale:  rng.range(minScale, maxScale),
          shade:  rng.range(0.84, 1.12),
        }
      }
      return null
    }, foliage))
  }

  // Last: the tiles are cut from the finished instance matrices.
  const scatter = createScatterLod(owned.instances, config.lod.tile, farForms)

  for (const mesh of scatter.meshes)
    if (!mesh.parent)
      root.add(mesh)

  return {
    object: root,
    update: scatter.update,

    dispose () {
      scatter.dispose()
      for (const prop of plopped)
        prop.dispose()
      plopped.length = 0

      for (const mesh of owned.instances)
        mesh.dispose()
      owned.instances.length = 0

      root.removeFromParent()
      root.clear()
      for (const geometry of [ ...owned.geometries, ...farForms.values() ])
        geometry.dispose()
      owned.geometries.length = 0
    },
  }
}

// perf: one merged draw for the whole steading, one InstancedMesh per scattered
// prop type (tiled and size-culled by `scatter-lod.ts`). Ground cover skips the
// solver's spacing check: the difference between a 40 ms build and a 4 s one.
