/**
 * How much of the scatter is drawn at the zoom it is seen at. See
 * `landscape/scatter-lod.ts`.
 *
 * **Pixels and metres.** `pixels` is a screen size; `tile` and `wide` are world
 * metres, because a tile is a patch of ground and `wide` is compared against
 * how much ground the camera shows.
 */
export interface LodConfig {
  lod: {

    /**
     * The smallest a scattered family is drawn at, in pixels on screen.
     *
     * Measured off the family's typical instance, so at the whole-archipelago
     * frame the grass, cobbles and weed — a fifth of a pixel each — are not
     * drawn. Two pixels, not one: a family drawn under two pixels is a speck
     * per instance, a dot of the crown's darkest texel rather than the crown,
     * and at the wide frames the trees under it were a third of the triangles
     * and moved no pixel an A/B could see. 0 draws everything at every zoom.
     */
    pixels: number

    /**
     * Pixels on screen under which a family with a far form (the trees, the
     * juniper, the heather) draws it: a quarter of the sprays, each wider.
     */
    coarse: number

    /** Edge of a culling tile, in metres. Build-time; 0 is no tiles. */
    tile: number

    /**
     * Metres of view past which each family is drawn as one world-wide mesh
     * rather than as its tiles. Wider than this, most tiles are in frame anyway
     * and one draw beats twenty.
     */
    wide: number
  }
}

export const SCAPE_LOD: LodConfig = {
  lod: {
    pixels: 2,
    coarse: 40,
    tile:   160,
    wide:   420,
  },
}
