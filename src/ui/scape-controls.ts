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

export interface SelectControl {
  kind:    'select'
  path:    string
  label:   string
  options: readonly string[]

  /**
   * Whether changing this needs the scape built again.
   *
   * Almost nothing does — the whole point of the dotted-path design is that the
   * modules re-read the config every frame. What does are the decisions taken
   * *once*, when the renderer and its programs are made: whether there is a post
   * chain at all, whether shadow maps compile, how many drops are in the rain's
   * one static buffer. A knob that silently did nothing until the next reload
   * would lie about what a knob does, so this one says so and rebuilds.
   */
  rebuild?: boolean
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

export type ScapeControl = RangeControl | SelectControl | ToggleControl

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
 * What the device is allowed to build.
 *
 * `tier` is the budget the device was detected into, which leaves whole systems
 * out on the cheap ones rather than drawing poor versions of them. `all` builds
 * every effect the scape has, on whatever tier is running — the reader's call to
 * make on their own hardware, and the switch that puts the optical chain back on
 * a phone that the mobile preset takes it off.
 */
const EFFECT_MODES: readonly string[] = [ 'tier', 'all' ]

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
        // (`gradeAmount` and `glareAmount` in film.ts): the grade at a full
        // camera is the stock's (`FILM_GRADE`), and the veil, bloom, streak and
        // the rays through the deck are the glass's — all of it this one row.
        // The light that arrives second-hand — the sky a neighbour hides and the
        // sunlit ground lighting every face from below (\`ground-bounce.ts\`) —
        // is the light of the place, not a look: \`look.ao\` is a config leaf
        // for \`--set\` and the url, measured at one and left there.
        toggled('camera', range('look.lens', 'grade, glare & veil, fringe, halation, grain', 0, 2, 0.01), 1),
        // Which effects are built at all is the camera's too: the tier's or
        // every one. It was a section of its own, one row under a `device`
        // heading — the optics drawer holds it now, one section fewer. The
        // pixel ratio, the shadow's cadence and the frame cap are the tier's
        // decisions (\`main.ts\` writes them): config leaves for \`--set\`.
        {
          kind: 'select', path: 'runtime.effects', label: 'effects built', options: EFFECT_MODES, rebuild: true,
        },
      ],
    },
    {
      // One weather: the year's cover, the front, the air and the sea are
      // what the sky is doing over the place, and they were three sections
      // under two headings — one drawer now, four rows.
      group:    'weather',
      title:    'the day & the weather',
      controls: [
        // The clocks were a section of their own, two rows under one heading.
        // The hour and the year are what the sky is doing as much as the front
        // is, so they head the weather's drawer: one section fewer. They sit
        // outside any switch on purpose: freezing a clock is exactly when you
        // want to scrub it. How fast the day, the year and the fronts turn
        // (`daylight.speed`, `season.speed`, `weather.speed`) are rates, not
        // looks — config leaves for `--set` and the url.
        { ...range('daylight.time', 'time of day', 0, 1, 0.002), live: true },
        { ...range('season.time', 'time of year', 0, 1, 0.002), live: true },
        // How far the leaves turn and how hard the winter bites are the
        // year's own, carried by the clock above: the time of year brings the
        // snow, the sound's freeze and the floes (`winterFreeze`), and how
        // severe this latitude's winter is — \`season.snow\` — is the place's
        // climate, a config leaf for \`--set\` and the url like \`season.turn\`
        // and \`pack.cover\`.
        // Hail falls out of the same showers, so it rides this row:
        // \`weather.hail\` is its share (a config leaf). What the rain leaves
        // is one film on every surface (`wetAlbedo` in runoff.ts). The far
        // squall and its lightning, and the bow and the halo, are what the
        // front brings through on its own clock: \`squall.strength\` and
        // \`rainbow.strength\` are config leaves for \`--set\` and the url.
        // One weather: the deck closes with the rain (`skyCover` in
        // cloud-shadow.ts) and the shower closes the distance
        // (`showerExtinction` in aerial.ts), so \`atmosphere.cloudCover\` and
        // \`atmosphere.cloudShadow\` are config leaves for \`--set\` and the url.
        // One air: the haze rides the mist (`airHaze` in aerial.ts) and the
        // mist rides the wet the front leaves (`dampAir`), so a soaked island
        // stands in its own haze, ground mist and night bank — the air row went
        // into the front's. The dry-day mist, \`atmosphere.mistAmount\`, is the
        // place's climate: a config leaf like \`atmosphere.fogDensity\`.
        // The night sky is the place's: the stars, the aurora and the moon's
        // share of the light are what this latitude has on a clear night, and
        // the film's eye (\`mesopic\` in film.ts) is what makes them read —
        // \`atmosphere.starlight\` is a config leaf for \`--set\` and the url.
        // The sky in the water is Fresnel's, not a look: how much a surface
        // mirrors at an angle is the index of water. \`water.mirror\` (the
        // sea's mirror, the glitter and the tarns' polish at once) is a config
        // leaf for \`--set\` and the url.
        // The wash rides the sea state (its run-up scales with the wave), so
        // \`swash.reach\` — Hunt's coefficient, physics — is a config leaf only.
        // The lamps are the place's, not a look: they light by the hour and
        // the household, so every lamp's strength — the windows, the far
        // coast's glow, the lantern, the beacon and the chimneys
        // (\`windows.glow\` and its shares) — is a config leaf for \`--set\`
        // and the url, and the panel lost its lamps section.
        // A wake is the sea's answer to a hull, so it rides the sea state's row
        // (\`water.ts\` scales it by the state up to 1): \`water.wakeStrength\`
        // is a config leaf for \`--set\` and the url.
        // One weather: the wind rests at \`wind.strength\` times the sea state
        // (`restingWind` in wind.ts), so the row that raises the sea raises the
        // wind that made it — \`wind.strength\` is a config leaf.
        // One front: the wind that brings the rain is the wind that raises the
        // sea, so the sea state rides in the front's drawer rather than as a
        // row of its own — the drawer holds the weather's three looks.
        toggled('the front · cloud, rain, hail, the wet, the mist, the wind and the sea', range('weather.rain', 'how hard it falls', 0, 1, 0.01), 0.9, [
          { ...range('weather.time', 'where in the front', 0, 1, 0.002), live: true },
          range('water.state', 'wind & sea · gusts, swell, surf, caps, wash', 0, 2, 0.01),
        ]),
        // The tide's spring range and the beck's flow are the place's
        // hydrology — a range in metres, a speed in metres a second — not a
        // look anyone turns: \`tide.range\` and \`beck.flow\` are config
        // leaves for \`--set\` and the url.
      ],
    },
  ]
}
