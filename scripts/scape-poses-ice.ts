import type { Pose } from './scape-poses.ts'


/** Open water east of the home island, world metres: the shore, the fast ice and the drift ice in one frame. */
const OVER_THE_SOUND = [ 'camera.focusX=111', 'camera.focusZ=-6' ]

/**
 * The week the sound is shut *and* there is sun on it. Not midwinter: `freezeAmount`
 * peaks after the shortest day (`ICE_LAG`), and season 0.02 is a polar night.
 */
const SHUT = 0.12

/** The week the freeze is about seven tenths up: a front rather than a state. */
const MAKING = 0.17

const NOON = 0.5


export const ICE_TOURS: Record<string, Pose[]> = {

  /**
   * The frozen sound (`water-ice.ts`), dry. `pack` and `pack-near` are the drifts,
   * the ridges and the skinned leads; `pack-reach` is the sizes and ages of the
   * floes; `pack-blue` is the polar noon, where the light is the sky's alone;
   * `pack-making` is the front half out; `pack-summer` is the control, open water.
   */
  pack: [
    { name: 'pack', zoom: 110, season: SHUT, time: NOON, set: [ ...OVER_THE_SOUND, 'weather.time=0' ]},
    { name: 'pack-near', zoom: 24, season: SHUT, time: NOON, set: [ ...OVER_THE_SOUND, 'weather.time=0' ]},
    { name: 'pack-reach', zoom: 420, season: SHUT, time: NOON, set: [ ...OVER_THE_SOUND, 'weather.time=0' ]},
    { name: 'pack-blue', zoom: 140, season: 0, time: 0.45, set: [ 'weather.time=0' ]},
    { name: 'pack-making', zoom: 110, season: MAKING, time: NOON, set: [ ...OVER_THE_SOUND, 'weather.time=0' ]},
    { name: 'pack-summer', zoom: 110, season: 0.5, time: NOON, set: OVER_THE_SOUND },
  ],
}
