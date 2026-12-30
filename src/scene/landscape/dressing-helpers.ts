import type { BufferGeometry } from 'three'
import type { SeededRng } from 'threejs-scene'
import type { ScapeConfig } from '../config.ts'
import { buildArchSpan } from '../props/arch.ts'
import type { ArchFooting } from '../props/arch.ts'
import type { FencePoint } from '../props/fence.ts'
import type { PropName } from '../props/index.ts'
import type { NordicPalette } from '../props/palette.ts'
import { WRECK_SINK } from '../props/wreck.ts'
import { alignToSlope } from './align.ts'
import type { Arch } from './arch.ts'
import type { TiltWeight } from './align.ts'
import type { ArchipelagoSurvey } from './archipelago.ts'
import type { Spot } from './landing.ts'
import { yawAlong } from './layout.ts'
import type { Plot, ScapeLayout, Vec2 } from './layout.ts'
import { HOWE_FOOTING } from './howe.ts'
import type { HoweSite } from './howe.ts'
import { SHIELING_FOOTING } from './shieling.ts'
import type { ShielingSite } from './shieling.ts'
import { WRECK_FOOTING } from './wreck.ts'
import type { WreckSite } from './wreck.ts'
import { drawnSurfaceOf, patchSegments } from './terrain.ts'
import { hypot } from '../hypot.ts'


/** Where a prop meets the ground, and which way that ground is facing. */
export interface GroundContact {

  /**
   * The continuous field, as the rules read it.
   *
   * Carried here beside the drawn surface so both answers come from one place:
   * a *rule* asks whether ground is above the water or steep enough for scree
   * and wants the smooth field, and a *placement* asks where the triangle
   * actually is. Mixing the two up is how a prop passes the beach test and then
   * gets laid half a metre under the beach.
   */
  heightAt(x: number, z: number): number

  /**
   * The ground *as the terrain draws it*.
   *
   * Placements used to read `heightAt`, which is the continuous field the
   * terrain's vertices were sampled *from* rather than the chord they were
   * joined into. The two differ by tens of centimetres wherever the ground
   * curves, and that gap is what every scattered prop's `- 0.1` sink was
   * quietly paying for: sink everything far enough and nothing floats, at the
   * price of everything on level ground being buried a little.
   */
  surfaceAt(x: number, z: number): number

  /**
   * The euler that stands a prop at `(x, z)` facing `yaw`, taking `tilt` of the
   * ground's lean. See `align.ts`.
   */
  standing(x: number, z: number, yaw: number, tilt: TiltWeight): [number, number, number]

  /**
   * Whether a placement has lost the dry ground its rule was read on: the drawn
   * chord off the lip of a stack or a holm falls metres under the field, and a
   * birch the rule saw on the turf stood on the sea bed with its crown afloat.
   */
  adrift(at: readonly [number, number, number]): boolean
}

/** Metres the drawn ground may lie under the field before what stands there is on a cliff, not on the ground. */
const FOOTING = 0.9

/**
 * One answer about where the ground is, for everything that stands on it.
 *
 * Dispatched per landmass because each patch is drawn on its own grid, at the
 * density `patchSegments` fixes — the same function the terrain itself uses, so
 * there is one answer to how finely an island is drawn rather than two that can
 * drift apart.
 */
export function createGroundContact (
  config:      ScapeConfig,
  archipelago: ArchipelagoSurvey,
  segments:    number,
): GroundContact {
  const { field } = archipelago
  const drawn     = new Map(archipelago.landmasses.map(landmass => [
    landmass.id,
    drawnSurfaceOf(
      landmass.survey.field,
      landmass.config.terrain.size,
      patchSegments(
        config.terrain.size,
        landmass.config.terrain.size,
        segments,
        landmass.detail,
      ),
    ),
  ]))

  // Reused by every placement. `normalAt` writes into a caller-owned record for
  // the reason the samplers do, and `alignToSlope` does the same with its euler.
  const normal                           = { x: 0, y: 1, z: 0 }
  const facing: [number, number, number] = [ 0, 0, 0 ]

  return {
    heightAt: field.heightAt,

    adrift (at) {
      const height = field.heightAt(at[0], at[2])

      return height > config.terrain.waterLevel && at[1] < height - FOOTING
    },

    surfaceAt (x, z) {
      const landmass = field.landmassAt(x, z)
      const patch    = landmass && drawn.get(landmass.id)

      // A holm may stand in the empty corner of a patch, and is drawn over it.
      return patch && landmass
        ? Math.max(patch(x - landmass.origin.x, z - landmass.origin.z), archipelago.holms.heightAt(x, z))
        : field.heightAt(x, z)
    },

    /**
     * The tilt is taken from the *continuous* field while the height is taken
     * from the drawn one, and the split is deliberate. A chord's normal is
     * constant across a quad and then jumps at the diagonal, so two cobbles a
     * hand apart would lean at visibly different angles; the field is smooth,
     * and a prop only has to look like it belongs on the triangle it is resting
     * on rather than to be co-planar with it.
     */
    standing (x, z, yaw, tilt) {
      return alignToSlope(field.normalAt(x, z, normal), yaw, tilt, facing)
    },
  }
}


const FOLIAGE: ReadonlySet<string> = new Set([
  'spruce', 'pine', 'birch', 'sapling', 'juniper', 'heather', 'wildflower', 'reeds', 'lilyPads',
])


export function isFoliage (name: PropName): boolean {
  return FOLIAGE.has(name)
}

/** The families that lie loose on the ground, each instance cut to its own outline (`props/loose.ts`). */
const LOOSE: ReadonlySet<string> = new Set([ 'erratic', 'talus', 'fieldStone', 'cobble' ])

export function isLoose (name: PropName): boolean {
  return LOOSE.has(name)
}


/** The point on the track a given distance out from the yard, and its heading. */
export function trackPointNear (layout: ScapeLayout, distance: number): Spot | null {
  const points = layout.track.points

  for (let index = points.length - 1; index > 0; index -= 1) {
    const point = points[index]
    const gap   = hypot(point.x - layout.yard.x, point.z - layout.yard.z)

    if (gap >= distance) {
      const previous = points[index - 1]
      return {
        x:     point.x,
        z:     point.z,
        angle: Math.atan2(point.z - previous.z, point.x - previous.x),
      }
    }
  }

  return null
}

/** The four corners of a plot, in world space and in winding order. */
export function plotOutline (plot: Plot): FencePoint[] {
  const cos = Math.cos(plot.rotation)
  const sin = Math.sin(plot.rotation)

  return ([[ -1, -1 ], [ 1, -1 ], [ 1, 1 ], [ -1, 1 ]] as const).map(([ sx, sz ]) => {
    const localX = sx * plot.halfW
    const localZ = sz * plot.halfD

    return {
      x: plot.x + localX * cos - localZ * sin,
      z: plot.z + localX * sin + localZ * cos,
    }
  })
}

/**
 * The hut on the summer grazing, and the fold the scatter has to stay out of.
 *
 * Merged rather than plopped, unlike the smokehouse it is otherwise built like:
 * the site search refuses more than half a metre of fall across the room's four
 * corners — the tightest sill gate in the scape — so the hut's own granite socle
 * is the whole foundation it needs, and a `Ploppable` would have cost two draws
 * for a skirt with nothing to bridge.
 *
 * Here rather than inside the dressing's closure, where everything else that
 * raises a building lives, and the reason is arithmetic: `createDressing`,
 * `raiseOutlying` and `dressing.ts` itself were each within a line or two of a
 * lint ceiling, so the hut had to cost that file exactly one statement and one
 * import. Hence the two collaborators as parameters — `placeHero` and the
 * placement solver's `reserve`, which are the only things in the closure it
 * wants.
 *
 * The reserve is the half that is not obvious. The solver has no idea the hut
 * exists, and a spruce grown inside a sheep pen is a sheep pen nobody could use.
 */
export function raiseShieling (
  site:    ShielingSite | null,
  origin:  Vec2,
  place:   (name: PropName, x: number, z: number, angle: number) => void,
  reserve: (x: number, z: number, radius: number) => void,
): void {
  if (!site)
    return

  place('shieling', site.x + origin.x, site.z + origin.z, site.angle)
  reserve(site.x + origin.x, site.z + origin.z, SHIELING_FOOTING + 0.8)
}


/**
 * The barrow on the skyline, and the ground round it the scatter stays off.
 *
 * Merged rather than plopped, and for a reason the hut's note only half covers.
 * A `Ploppable` cuts a level shelf and skirts it, which is right for a building
 * with a floor and exactly wrong for this: a barrow is a pile of the ground it
 * stands on, so it follows that ground by being dumped on it. The kerb gate in
 * the siting — `kerbFall` — is what keeps the ring from standing in the air on
 * the downhill side, and it is a metre rather than the hut's half, because a
 * pile forgives what a sill does not.
 *
 * Here rather than inside the dressing's closure for the reason `raiseShieling`
 * is, and with its two collaborators for the same arithmetic.
 *
 * The reserve is wider than the mound by more than any other here. Turf that
 * has been grazed for three thousand years does not grow spruce, and a tree
 * stamped on a barrow's flank is the one thing that would stop a reader seeing
 * it as a made shape at all.
 */
export function raiseHowe (
  site:    HoweSite | null,
  origin:  Vec2,
  place:   (name: PropName, x: number, z: number, angle: number) => void,
  reserve: (x: number, z: number, radius: number) => void,
): void {
  if (!site)
    return

  place('howe', site.x + origin.x, site.z + origin.z, site.angle)
  reserve(site.x + origin.x, site.z + origin.z, HOWE_FOOTING + 1.2)
}


/**
 * Both of the things that stand out on the hill, in one statement.
 *
 * One call rather than two for the arithmetic reason the two of them are out
 * here at all: `raiseOutlying` is at the lint config's statement ceiling, and
 * the barrow arriving cost it exactly one more than it had. The pairing is not
 * only accounting, though — the hut and the mound are the only two things in
 * this scape sited on the open fell, they are sited against each other in the
 * survey, and the one real difference between them at this end is which way
 * they are raised: the hut is merged, and the mound is plopped. Handing both
 * verbs in side by side is the clearest place that difference is stated.
 */
type SitesType = { shieling: ShielingSite | null, howe: HoweSite | null }

export function raiseHillSites (
  sites:   SitesType,
  origin:  Vec2,
  merge:   (name: PropName, x: number, z: number, angle: number) => void,
  plop:    (name: PropName, x: number, z: number, angle: number) => void,
  reserve: (x: number, z: number, radius: number) => void,
): void {
  raiseShieling(sites.shieling, origin, merge, reserve)
  raiseHowe(sites.howe, origin, plop, reserve)
}


/**
 * The hull out on the low rock, and the ground round her the scatter keeps off.
 *
 * Merged rather than plopped, like the light and the croft on the rocks beside
 * her and for their reason: an islet is a dome a few metres across, and a cut
 * foundation under a plopped hull would shave a shelf off most of it. Bedded
 * deeper than either — `WRECK_SINK` — because she drove onto the rock rather
 * than being set on it.
 *
 * Here rather than inside the dressing's closure for the reason `raiseShieling`
 * is: `raiseOutlying` was four statements under the lint ceiling, so the wreck
 * had to cost that function exactly one. Hence the same two collaborators as
 * parameters. The bearing is turned into a yaw here rather than at the call
 * site, because `yawAlong` is already imported in this file and a compass
 * heading converted in two places is a hull pointing two ways.
 *
 * The reserve is the half that is not obvious. The solver has no idea she is
 * there, and driftwood stamped inside her frames is driftwood growing through a
 * hull.
 */
export function raiseWreck (
  site:    WreckSite | null,
  origin:  Vec2,
  place:   (name: PropName, x: number, z: number, angle: number, sink: number) => void,
  reserve: (x: number, z: number, radius: number) => void,
): void {
  if (!site)
    return

  const x = site.x + origin.x
  const z = site.z + origin.z

  place('wreck', x, z, yawAlong(site.bearing), WRECK_SINK)
  reserve(x, z, WRECK_FOOTING + 0.8)
}


/**
 * The sea arch, stood over the portal the headland's survey solved.
 *
 * The one landform in this scape that arrives as geometry rather than as a
 * height, and that is the whole reason it is dressed at all — `raiseCrag`
 * composes the cliff and the pillar into the ground in one call, and it cannot
 * compose this, because a height field has one surface per column of air and an
 * arch needs two. See `landscape/arch.ts`.
 *
 * Here rather than inside the dressing's closure for `raiseWreck`'s reason:
 * `raiseOutlying` is at the lint config's statement ceiling, so the arch had to
 * cost that function exactly one.
 *
 * The legs are footed on the **drawn** terrain rather than on the bare bed the
 * solve refused against, which is the same seam the pier's bents are cut on: an
 * arch is metres of granite standing in a few metres of water, and a foot set
 * from the falloff would hang the whole landform a hand's width off a shelved
 * shore. The reserve is the other half — the solver has no idea the span is
 * there, and the littoral band seeds wrack at exactly this depth.
 */
type OptionsType = {
  water:   number
  blocks:  number
  rng:     SeededRng
  palette: NordicPalette
  heightAt(x: number, z: number): number
  reserve(x: number, z: number, radius: number): void
  heroes:  BufferGeometry[]
}

export function raiseArch (
  arch:    Arch | null,
  origin:  Vec2,
  options: OptionsType,
): void {
  if (!arch)
    return

  const { water, blocks, rng, palette, heightAt, reserve, heroes } = options

  const footing = (leg: Vec2): ArchFooting => {
    const x = leg.x + origin.x
    const z = leg.z + origin.z

    return { x, z, bed: heightAt(x, z) }
  }

  const inner = footing(arch.inner)
  const outer = footing(arch.outer)

  heroes.push(buildArchSpan({
    inner,
    outer,
    girth:     arch.girth,
    springing: arch.springing,
    crown:     arch.crown,
    soffitAt:  arch.soffitAt,
    blocks,
    water,
    rng:       rng.fork('arch'),
    palette,
  }))

  for (const leg of [ inner, outer ])
    reserve(leg.x, leg.z, arch.girth + 0.6)
}
