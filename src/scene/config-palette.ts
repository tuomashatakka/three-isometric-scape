/**
 * Every colour in the scape, in one list.
 *
 * The fifth section kept outside `config.ts`, and the first one moved for the
 * ceiling rather than for the subject — though it is a subject, and a whole
 * one. `config.ts`'s own note names this seam: a slice at a time, schema and
 * numbers together, spread back into `SCAPE_CONFIG` there. The palette is the
 * cleanest slice the document has, because nothing in here is a knob that
 * interacts with another section's arithmetic — it is a list of what things are
 * made of, and every entry earns its place by being a *substance* rather than a
 * shade of one already listed.
 *
 * That rule is the one thing to keep when adding to it. `wrack`, `moss`,
 * `peat`, `dune` and `seaRock` all have notes saying why they are not a darker
 * something else, and they all say the same thing: a second name for an
 * existing tone is how two surfaces in one scape drift apart on the first
 * retune.
 *
 * **Baked, not live.** The ground colours here are written into the terrain's
 * vertex colours at build and the prop colours into merged geometry, so none of
 * this is in the tuning overlay: a slider that needs a rebuild to be seen lies
 * about what a slider does.
 */
export interface ScapePalette {
  sky:       number
  fog:       number
  deepWater: number
  foam:      number

  /**
   * The light in torn water, and the one entry here that is not a surface.
   *
   * Its own colour rather than a cold {@link foam}, because it is not the same
   * kind of thing: foam is white water lit by the sky, and this is plankton
   * lighting *itself* — a narrow emission line a long way off anything the
   * northern palette has in it, which is exactly why a sea fire reads as
   * unearthly rather than as a brighter surf. It goes into the lake's
   * `outgoingLight` and never into an albedo.
   */
  phosphor: number

  silt:  number
  shore: number

  /**
   * Blown shell sand — the belt on the weather shore, and nothing else.
   *
   * Its own entry rather than a lighter `shore`, and for the reason `wrack`
   * has one: sand the wind has sorted is a different substance from the
   * shingle the tide left, paler and greyer because what survives the trip up
   * the beach is the light fraction. A second name for an existing tone is how
   * two beaches in one scape drift apart on the first retune.
   */
  dune:     number
  meadow:   number
  dryGrass: number
  heath:    number

  /**
   * Conifer forest read from kilometres off: the stands on the far coast's
   * lower slopes and vales. Darker and bluer than any one tree, because a
   * canopy from that far is mostly the shade between the crowns.
   */
  farForest: number
  scree:     number

  /**
   * The granite the islands are made of, where the shore is bare: paler and
   * pinker than `scree`, which is broken stone with lichen on it. Its chroma
   * has to stay under `ROCK_CHROMA` (`props/bedrock.ts`), which is how the
   * ground's fragment knows it for rock.
   */
  bedrock: number
  lichen:  number

  /**
   * Bladderwrack on wet stone — the tidal band on the rocks in the open sea.
   *
   * Olive-brown and very dark, because weed out of the water nearly is. Its
   * own entry rather than a reuse of `heath` or `streambed`: the band has to
   * read as a different substance from the rock it is on, and a second name
   * for an existing tone is how two rocks in one scape end up different
   * colours. See `ScapeConfig.littoral`.
   */
  wrack: number

  /**
   * Wet rock at the foot of a crag — the shore platform, and the scree on it.
   *
   * Its own entry rather than a darker `scree`, and for the reason `wrack`
   * has one: the platform is rock the sea washes over twice a day, and rock
   * that never dries is a different substance from the dry stone the scree
   * band paints on a hillside — darker, colder, and with none of the lichen
   * that makes `scree` warm. The face above it needs no colour of its own,
   * because seventy degrees of ground is already scree by the slope rule.
   */
  seaRock: number

  /**
   * The whitewash under a seabird ledge — decades of guano on bare rock.
   *
   * Its own entry rather than a colder `snow`, and not for `wrack`'s reason but
   * for the opposite one: snow is the colour this has to stay *distinguishable
   * from*, because the two sit on the same rock at opposite ends of the year
   * and a stain that read as lying snow would turn every winter still into a
   * cliff that had already thawed. So it is warm where snow is blue, chalk with
   * a little sulphur in it, and it does not brighten toward white — a bird
   * cliff at noon is pale, not luminous.
   */
  guano: number

  /**
   * Moss on the shaded side — the ground that never dries out.
   *
   * Its own entry rather than a darker `meadow`, and for the reason `wrack`
   * has one: moss is a different plant from grass, colder and bluer than any
   * amount of shade would make a sward, and a second name for an existing
   * tone is how two greens in one scape drift apart on the first retune. The
   * props already paint from a moss of their own in `props/palette.ts` — this
   * is the ground's, and the two are deliberately close.
   */
  moss: number

  /** Mown upland grass — the clearing inside the pasture wall. */
  pasture: number

  /** Wet gravel in the beck's channel, above and below the waterline alike. */
  streambed: number

  /**
   * Tidal mud — the bare half of the flat at the beck's mouth.
   *
   * Its own entry rather than a darker `silt`, and for the reason `wrack` has
   * one: `silt` is what settles nine metres down in still water and is never
   * seen out of it, and this is ground the sea uncovers twice a day. Warmer,
   * browner and much lighter than the seabed, because mud out of the water
   * dries at the top before the next tide covers it again.
   */
  slob: number

  /**
   * Salt-marsh turf — the vegetated half of the same flat.
   *
   * Its own entry rather than a greyer `meadow`, and for the reason `moss` has
   * one: a sward that is flooded with salt water several times a month is a
   * different set of plants from a hay field, glaucous and grey rather than
   * green, and a second name for an existing tone is how two greens in one
   * scape drift apart on the first retune. Deliberately close to
   * `props.marram`, which is the other plant in this scape that lives on salt.
   */
  saltings: number

  /**
   * Cut peat — the floor of the working, and the face standing over it.
   *
   * Its own entry rather than a darker `trodden`, and for the reason `wrack`
   * and `moss` have one: peat is a different substance from soil, nearly black
   * and faintly red where it has been turned, and no amount of darkening a
   * footpath produces it. It is also, deliberately, the darkest thing on the
   * island — which is what lets a rectangle of it read as a cutting from the
   * pulled-out zoom rather than as a shadow.
   */
  peat: number

  /**
   * Bare earth underfoot. Greyer and darker than `track`, because a cart road
   * is gravel laid down and a footpath is only the turf taken off.
   */
  trodden: number
  track:   number
  tilled:  number

  /**
   * Standing cereal on a rig.
   *
   * Its own entry rather than a yellower {@link meadow}, and for the reason
   * `moss` and `pasture` have one: a sown crop is a different plant community
   * from a wild sward and from a mown one — one species, planted in one week,
   * ripening together — and what makes it read as sown rather than as grass is
   * that it is both lighter and less blue than anything growing wild beside
   * it. It is deliberately green rather than gold: the year's own tint turns it
   * (see `config-rigs.ts`), and a colour authored at harvest would have no
   * spring to come back from.
   */
  crop: number
  yard: number

  /** Lying snow. The one colour the year adds that the scape has no other use for. */
  snow: number

  /** Turned leaf — what the year leans the straw toward in autumn. */
  autumn: number

  /**
   * Sea ice. Colder and greyer than lying snow on purpose — new ice is the
   * water seen through it, and it only goes white where it has been broken.
   */
  ice: number

  /**
   * Glacier ice, on the surface of a cap.
   *
   * Its own colour rather than `snow` reused, and the difference is the whole
   * reason the cap is visible in July. Lying snow is fresh and white; the
   * surface of an ice cap is old firn, denser and faintly blue, and it sits
   * beside a summer hillside rather than on top of a white one. Give it
   * `snow` and midsummer paints the ice the same colour as ground that has no
   * snow on it at all.
   */
  glacier: number

  /**
   * The blue inside a crevasse.
   *
   * Deep, and deliberately far from every other blue in the palette: this is
   * not water and not shadow but ice thick enough to have taken the red out
   * of what came back up. It is only ever a fraction of a vertex — the
   * fractures are lines a metre or two across — so a colour that reads as
   * blue at full strength reads as a hairline at the strength it is used at.
   */
  crevasse: number

  /**
   * A falling drop.
   *
   * Not the water's colour and not the fog's. A streak of rain seen against
   * dark ground is the sky it is falling out of, so this is a pale, slightly
   * blue grey — and the same streak is mixed toward `snow` as the year freezes
   * it, which is why there is no second colour for the snowfall.
   */
  rain: number

  /**
   * The cool end of the star field.
   *
   * One colour rather than two: the warm end of the field is the scape's own
   * `daylight.dusk` amber, so the sky's warm and its low sun stay in one
   * family and there is no second red that only the stars can be tuned by.
   */
  star: number

  /** The lit face of the moon. Paler and cooler than lying snow — it is a light, not a surface. */
  moon: number

  /**
   * Wood smoke, at the mouth of the flue.
   *
   * Neither the fog's grey nor the snow's white, and one colour rather than
   * two: a plume is dense and warm where it leaves the brick and pale where it
   * has spread, and the pale end is this same colour seen through less of it.
   * Browner than `fog` on purpose — birch smoke off a damp autumn fire is not
   * the sea haze it drifts into.
   */
  smoke: number

  /**
   * A gull, at its brightest.
   *
   * One colour rather than three, the way the star field carries one: a gull
   * is a white bird with a grey back and black tips, and both of those are
   * this white seen at a fraction of it. Three entries would be three things
   * to keep in one family by hand, and the first retune is when they stop
   * being in one.
   */
  gull: number

  /** The dense heart of an auroral curtain, where it is thick enough to be green. */
  aurora: number

  /** What the same curtain thins out to at its fringes and its crown. */
  auroraCrown: number }

type SCAPE_PALETTEType = { palette: ScapePalette }

export const SCAPE_PALETTE: SCAPE_PALETTEType = {
  palette: {
    sky:         0x9eaab0,
    fog:         0x8c9ba5,
    deepWater:   0x183a49,
    foam:        0xd9e2da,
    phosphor:    0x3fdba6,
    silt:        0x565b4a,
    shore:       0xa9977a,
    dune:        0xd8d0b2,
    meadow:      0x4e6530,
    dryGrass:    0x7b7a3e,
    heath:       0x61603f,
    farForest:   0x2e3a30,
    scree:       0x7d7a72,
    bedrock:     0x6c6761,
    lichen:      0x9aa088,
    wrack:       0x3f3a20,
    seaRock:     0x4b5150,
    guano:       0xd9d2bc,
    moss:        0x3d5a30,
    pasture:     0x5c7331,
    streambed:   0x585f57,
    // Measured against `silt` rather than chosen: the seabed is 0x565b4a, and
    // tidal mud is the same deposit with the water off it — two and a half
    // stops lighter and turned toward brown, which is what a drying flat does
    // between one tide and the next. The turf is a fifth of the way from
    // `meadow` toward `scree` and desaturated, which is a sward with salt in it.
    slob:        0x7a6f55,
    saltings:    0x66714a,
    peat:        0x342a20,
    trodden:     0x5d4d37,
    track:       0x7d6a4f,
    tilled:      0x6d5a44,
    crop:        0x7c8a3d,
    yard:        0x8a8560,
    snow:        0xe6ecf0,
    autumn:      0xb4762f,
    ice:         0xa8bcc0,
    glacier:     0xd8e6ee,
    crevasse:    0x3f6f96,
    rain:        0xc6d2d8,
    star:        0xdce8ff,
    moon:        0xe4e9e0,
    smoke:       0xb7b1a6,
    gull:        0xf2f4f1,
    aurora:      0x6df2a8,
    auroraCrown: 0x7a5bd6,
  },
}
