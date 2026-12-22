/**
 * A continuous knob, addressed by where it lives in the config.
 *
 * The path is the whole design. An earlier version carried a `get`/`set` pair
 * per control, which meant every knob was three lines of closure and — worse —
 * that nothing outside the closure could tell *what* it wrote. A string can be
 * collected, diffed and persisted, which is how the same list now drives the
 * overlay and the local-storage snapshot without either one enumerating the
 * scene's settings a second time.
 */
export interface RangeControl {
  kind:  'range'
  path:  string
  label: string
  min:   number
  max:   number
  step:  number

  /** Unavailable knobs still render, greyed, so the tier is visible rather than mysterious. */
  available?: boolean

  /** Re-read while the panel is open — for values the scene drives on its own. */
  live?: boolean
}

/**
 * An effect switch, with the knobs it owns nested underneath.
 *
 * There is no separate "enabled" flag anywhere in the config — an effect is off
 * when its strength is zero, and `children[0]` is that strength. So the switch
 * remembers the value it turned off at and restores it, which is what makes
 * toggling non-destructive.
 */
export interface ToggleControl {
  kind:     'toggle'
  label:    string
  children: RangeControl[]

  /** Value to come back to when switched on from a config authored at zero. */
  restore: number
}

export type ScapeControl = RangeControl | ToggleControl

export interface ControlSection {
  title:    string
  controls: ScapeControl[]

  /**
   * The heading this section files under.
   *
   * Ten flat fieldsets in a nineteen-rem drawer is a list, not an interface —
   * finding the snow line meant reading every legend on the way past it. Runs of
   * sections that share a group get one heading and a rule above them, and each
   * section collapses on its own underneath it.
   */
  group?: string

  /** Whether the section starts open. Most do not; the drawer is small. */
  open?: boolean

  /**
   * Whether the snapshot should remember this section. Defaults to yes.
   *
   * Everything else on the panel describes the place, and a place is worth
   * keeping. The performance section describes the budget the place is drawn on,
   * and that is seeded from whatever tier the device resolved to *this* load. A
   * pixel ratio or an uncapped frame rate kept from one session and replayed
   * into the next is how a device that has already lost a context gets handed
   * back the budget that took it — underneath a tier the memory had correctly
   * held down.
   */
  persist?: boolean
}

/**
 * Every leaf path the overlay persists, in declaration order.
 *
 * The paths themselves are read and written with `readPath`/`writePath` from
 * the runtime — this module owns the *tree*, not the addressing.
 */
export function controlPaths (sections: readonly ControlSection[]): string[] {
  return sections
    .filter(section => section.persist !== false)
    .flatMap(section => section.controls.flatMap(
      control => control.kind === 'toggle'
        ? control.children.map(child => child.path)
        : [ control.path ],
    ))
}

function range (
  path: string,
  label: string,
  min: number,
  max: number,
  step: number,
  available = true,
): RangeControl {
  return { kind: 'range', path, label, min, max, step, available }
}

function toggled (
  label: string,
  strength: RangeControl,
  restore: number,
  extra: RangeControl[] = [],
): ToggleControl {
  return { kind: 'toggle', label, restore, children: [ strength, ...extra ]}
}

/**
 * The tunable surface, as sections.
 *
 * Nothing here holds a reference to the config — these are paths into it. The
 * panel binds them, the settings store persists them, and the scene modules
 * re-read the same fields every frame, so there is exactly one copy of every
 * number in the program.
 *
 * A row is a *look* someone would turn: how hard it rains, how much snow lies.
 * The rate a beacon turns at, the height of the haar's top, how far ahead of
 * the rain the ice veil runs, the lag of high water, the wind's bearing, the
 * camera's tilt, the latitude, the strength of the surface detail
 * every material shares — those are the physics of the place, and live on as config leaves for `--set` and the url, not rows.
 * Every effect is one strength row; the panel only shrinks.
 */
export function createScapeControls (): ControlSection[] {
  return [
    {
      group:    'look',
      title:    'optics',
      open:     true,
      controls: [
        // The grade, the glass and the light it scatters are one camera
        // (`gradeAmount` and `glareAmount` in film.ts).
        toggled('camera', range('look.lens', 'grade, glare & veil, fringe, halation, grain', 0, 2, 0.01), 1),
      ],
    },
    {
      // One weather: the hour, the year and the front are what the sky is
      // doing over the place.
      group:    'weather',
      title:    'the day & the weather',
      controls: [
        // Outside any switch on purpose: freezing a clock is exactly when you
        // want to scrub it.
        { ...range('daylight.time', 'time of day', 0, 1, 0.002), live: true },
        { ...range('season.time', 'time of year', 0, 1, 0.002), live: true },
        // The rain closes the deck (`skyCover`) and the distance
        // (`showerExtinction`), and leaves the wet (`wetAlbedo`) and the mist
        // (`dampAir`); the sea state carries the wind that made it
        // (`restingWind`), the wash and the wakes.
        toggled('the front · cloud, rain, hail, the wet, the mist, the wind and the sea', range('weather.rain', 'how hard it falls', 0, 1, 0.01), 0.9, [
          range('water.state', 'wind & sea · gusts, swell, surf, caps, wash', 0, 2, 0.01),
        ]),
      ],
    },
  ]
}
