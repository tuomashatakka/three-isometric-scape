import type { BufferGeometry } from 'three'
import type { SeededRng } from 'threejs-scene'
import { buildLighthouse } from './beacon.ts'
import { buildAitta, buildBarn, buildFarmhouse, buildSauna, buildWoodshed } from './buildings.ts'
import { buildCarter } from './carter.ts'
import { buildChapel, buildGraveMarker } from './chapel.ts'
import { buildCreelBuoy, buildCreelStack } from './creel.ts'
import { buildCroft } from './croft.ts'
import { buildStockfish } from './hjell.ts'
import { buildLinen } from './wash.ts'
import { buildKiln } from './kiln.ts'
import { buildWindmill } from './mill.ts'
import { buildBladderwrack, buildRockLichen } from './littoral.ts'
import { buildLamb, buildSheep } from './livestock.ts'
import {
  buildBarrel,
  buildDriftwood,
  buildFirewood,
  buildHayBale,
  buildMailbox,
  buildPeatStack,
  buildRowboat,
} from './objects.ts'
import type { NordicPalette } from './palette.ts'
import { buildBoathouse, buildMooringPost, buildNetRack } from './shore.ts'
import { buildHowe } from './howe.ts'
import { buildShieling } from './shieling.ts'
import { buildSmokehouse } from './smokehouse.ts'
import { buildCairn, buildCobble, buildErratic, buildFieldStone, buildTalusBlock } from './stone.ts'
import {
  buildCart,
  buildFlagpole,
  buildGate,
  buildHayRack,
  buildJetty,
  buildLogPile,
  buildWell,
} from './structures.ts'
import { buildHayPole, buildMeadowBarn } from './upland.ts'
import {
  buildCordgrass,
  buildCropRow,
  buildDeadSpruce,
  buildGrassTuft,
  buildLilyPads,
  buildMarram,
  buildReeds,
  buildStump,
  buildWildflower,
} from './vegetation.ts'
import { buildFloe } from './ice.ts'
import { buildGuillemot } from './seabird.ts'
import { buildSeal } from './wildlife.ts'
import { buildBirch, buildHeather, buildJuniper, buildPine, buildSapling, buildSpruce } from './woodland.ts'
import { buildWatermill } from './watermill.ts'
import { buildWreck } from './wreck.ts'


/** Every prop builder is a pure geometry factory — no scene, no GL context. */
export type PropBuilder = (rng: SeededRng, palette: NordicPalette) => BufferGeometry

/**
 * The whole roster, in one table.
 *
 * Hero props are placed by hand at layout anchors and merged into a single
 * geometry; scattered props are stamped through `scatterInstances`, one draw
 * call each. Which list a prop belongs to is a cost decision, not a taste one —
 * see the part-count discipline noted in `vegetation.ts`.
 */
export const PROPS = {
  barn:      buildBarn,
  farmhouse: buildFarmhouse,
  sauna:     buildSauna,
  aitta:     buildAitta,
  woodshed:  buildWoodshed,

  meadowBarn:  buildMeadowBarn,
  windmill:    buildWindmill,
  lighthouse:  buildLighthouse,
  chapel:      buildChapel,
  graveMarker: buildGraveMarker,
  smokehouse:  buildSmokehouse,
  kiln:        buildKiln,
  shieling:    buildShieling,
  howe:        buildHowe,
  watermill:   buildWatermill,
  croft:       buildCroft,
  wreck:       buildWreck,

  jetty:     buildJetty,
  boathouse: buildBoathouse,
  netRack:   buildNetRack,
  well:      buildWell,
  hayRack:   buildHayRack,
  logPile:   buildLogPile,
  flagpole:  buildFlagpole,
  cart:      buildCart,
  carter:    buildCarter,
  gate:      buildGate,
  rowboat:   buildRowboat,
  hayBale:   buildHayBale,
  firewood:  buildFirewood,
  barrel:    buildBarrel,
  mailbox:   buildMailbox,
  driftwood: buildDriftwood,

  spruce:     buildSpruce,
  pine:       buildPine,
  birch:      buildBirch,
  deadSpruce: buildDeadSpruce,
  sapling:    buildSapling,
  stump:      buildStump,
  juniper:    buildJuniper,
  grass:      buildGrassTuft,
  marram:     buildMarram,
  cordgrass:  buildCordgrass,
  heather:    buildHeather,
  wildflower: buildWildflower,
  reeds:      buildReeds,
  lilyPads:   buildLilyPads,
  crop:       buildCropRow,

  bladderwrack: buildBladderwrack,
  rockLichen:   buildRockLichen,
  stockfish:    buildStockfish,
  linen:        buildLinen,

  erratic:    buildErratic,
  talus:      buildTalusBlock,
  fieldStone: buildFieldStone,
  cobble:     buildCobble,
  cairn:      buildCairn,

  creelStack: buildCreelStack,
  creelBuoy:  buildCreelBuoy,

  mooringPost: buildMooringPost,
  hayPole:     buildHayPole,
  peatStack:   buildPeatStack,

  floe: buildFloe,

  sheep:     buildSheep,
  lamb:      buildLamb,
  seal:      buildSeal,
  guillemot: buildGuillemot,
} as const satisfies Record<string, PropBuilder>

/** Name of a prop in {@link PROPS}. */
export type PropName = keyof typeof PROPS

/** Placed once, by hand, then merged into the steading draw. */
export const HERO_PROPS = [
  'barn', 'farmhouse', 'sauna', 'aitta', 'woodshed', 'meadowBarn', 'windmill', 'lighthouse',
  'chapel', 'graveMarker', 'smokehouse', 'kiln', 'shieling', 'howe', 'watermill', 'croft', 'wreck',
  'jetty', 'boathouse', 'netRack', 'well', 'hayRack', 'logPile', 'flagpole',
  'cart', 'gate', 'rowboat', 'mailbox', 'creelStack',
] as const satisfies readonly PropName[]

/** Stamped in quantity through a single `InstancedMesh` each. */
export const SCATTER_PROPS = [
  'spruce', 'pine', 'birch', 'deadSpruce', 'sapling', 'stump', 'juniper',
  'grass', 'marram', 'cordgrass', 'heather', 'wildflower', 'reeds', 'lilyPads', 'crop',
  'erratic', 'talus', 'fieldStone', 'cobble', 'cairn',
  'bladderwrack', 'rockLichen', 'stockfish', 'linen',
  'hayBale', 'firewood', 'barrel', 'driftwood', 'mooringPost', 'hayPole', 'peatStack',
  'creelBuoy', 'carter',
  'sheep', 'lamb', 'seal', 'guillemot', 'floe',
] as const satisfies readonly PropName[]

/** Build one prop's geometry. The caller owns and disposes the result. */
export function buildProp (name: PropName, rng: SeededRng, palette: NordicPalette): BufferGeometry {
  return PROPS[name](rng.fork(name), palette)
}

/** The families with a form of their own for frames where one is a few pixels tall. */
const FAR_FORMS: Partial<Record<PropName, typeof buildSpruce>> = {
  spruce:  buildSpruce,
  pine:    buildPine,
  birch:   buildBirch,
  sapling: buildSapling,
  juniper: buildJuniper,
  heather: buildHeather,
}

/** The same prop as {@link buildProp}, drawn coarse; null for a family with one form. The caller owns the result. */
export function buildFarProp (name: PropName, rng: SeededRng, palette: NordicPalette): BufferGeometry | null {
  return FAR_FORMS[name]?.(rng.fork(name), palette, 'far') ?? null
}

export { resolvePalette } from './palette.ts'
export type { NordicPalette } from './palette.ts'
