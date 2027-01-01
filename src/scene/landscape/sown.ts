import type { BufferGeometry, Material } from 'three'
import { createSeededRng } from 'threejs-scene'
import type { ScapeConfig } from '../config.ts'
import type { Occluders } from '../contact.ts'
import { bladeTuft, cornClump } from '../props/blades.ts'
import { resolvePalette } from '../props/palette.ts'
import type { ArchipelagoSurvey } from './archipelago.ts'
import { CORN_SHARE, cornSower } from './corn.ts'
import { driftDirection } from './drift.ts'
import { createZoneTests } from './dressing-zones.ts'
import { createStand } from './stand.ts'
import type { Stand } from './stand.ts'
import { turfSower } from './turf.ts'


export interface SownOptions {
  config:      ScapeConfig
  archipelago: ArchipelagoSurvey
  terrain:     BufferGeometry
  casters:     Occluders
  material:    Material

  /** The tier's tufts of turf (`quality.turfTufts`); the corn takes its share of the same number. */
  tufts: number
}

/** Everything sown under the camera: the grass, and the corn it gives way to. One draw each. */
export function sowGround ({ config, archipelago, terrain, casters, material, tufts }: SownOptions): Stand[] {
  const { seed }     = config
  const { onCourse } = createZoneTests(archipelago)
  const { hay, rye } = resolvePalette()
  const shared       = {
    casters,
    water: config.terrain.waterLevel,
    claim: (x: number, z: number): number => onCourse('corn', x, z),
    wind:  driftDirection(config.wind.bearing),
  }
  const turf = turfSower({
    ...shared,
    claim:    (x, z) => Math.max(shared.claim(x, z), archipelago.paths.wearAt(x, z)),
    geometry: bladeTuft(createSeededRng(seed).fork('blade-tuft')),
  })
  const corn = cornSower({ ...shared, geometry: cornClump(createSeededRng(seed).fork('corn-clump'), { straw: hay, ear: rye }) })

  return [
    createStand({ seed, terrain, material, budget: tufts, sower: turf }),
    createStand({ seed, terrain, material, budget: Math.round(tufts * CORN_SHARE), sower: corn }),
  ]
}
