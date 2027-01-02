/**
 * The heath: what grows where nobody has cleared, mown or trodden.
 *
 * Away from its farm a nordic island is a carpet of dwarf shrubs, knee high and
 * closed: crowberry, heather, bilberry, and reindeer lichen on the dry knolls.
 * The ground out there was sand and scree paint under a shader with no plant to
 * draw on it, so every bank printed as putty.
 *
 * **Where** is the painter's (`terrain.ts`, `mantleShare`). It reaches the
 * fragment in the terrain's vertex alpha, which is the one channel the four
 * terms that read it can spare half of: 1 is tended ground, and
 * {@link HEATH_ALPHA} is all heath. So a pasture stays a pasture however green
 * the moor beside it is.
 *
 * **What** it draws is cushions that stand up. Each cell of a lattice holds one
 * paraboloid, and the fragment walks the *eye's* ray to them in closed form, one
 * quadratic a cell ({@link cushionHit}): a near cushion hides the one behind it
 * and has a lit and a dark side, with no vertex and no march. Nine cells cover
 * every cushion a ray can meet. A cushion is one species, drawn from a field as
 * broad as a stand of it, so the kinds gather the way they do on a hill.
 *
 * Past {@link CUSHION_PIXELS} the cushions let go to their mean, and the stands
 * are what a wide frame has.
 *
 * On the terrain only, on every tier, with no texture, draw, program or uniform.
 * After the bedrock, which it lies over, and before the wet and the year, so the
 * snow lies on it and its crowns are the last thing the snow covers.
 */

/** A number, as glsl reads it: always with a point. */
const f    = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)
const vec3 = (v: readonly number[]): string => `vec3(${v.map(f).join(', ')})`

/** The terrain's vertex alpha where the ground is all heath; 1 where there is none. */
export const HEATH_ALPHA = 0.5

/** Metres between cushions. */
export const CUSHION_PITCH = 0.64

/** A cushion's radius, in pitches: the smallest and the largest. */
export const CUSHION_RADIUS = [ 0.52, 0.7 ] as const

/** How tall a cushion stands, as a share of its radius. */
export const CUSHION_RISE = 0.5

/** How far off its cell's middle a cushion may stand, in pitches. */
export const CUSHION_STRAY = 0.25

/** How far a cushion's edge runs in and out, as a share of its radius. */
export const CUSHION_RAG = 0.2

/** Metres across the finest sprig a cushion is made of: as small as they come, and as large as a wide frame draws it. */
export const SPRIG_SPAN = [ 0.05, 0.14 ] as const

/** Pixels the finest sprig is kept to: a smaller one is a blur, and a cushion with no leaf on it is a stone. */
export const SPRIG_PIXELS = 1.9

/** Pixels a pitch must span before its cushions show, and where they are whole. */
export const CUSHION_PIXELS = [ 2.5, 6 ] as const

/** The most the eye's ray runs sideways for each metre it climbs: an eye lower than this is read as this one. */
export const CUSHION_SLANT = 1.5

/** What a wide frame keeps of a cushion's light, once its own shade is under a pixel. */
export const CUSHION_MEAN = 1.1

/** The four kinds, the leaf down inside any of them, and the litter underneath: linear albedos. */
export const HEATH_KINDS = {
  crowberry: [ 0.044, 0.068, 0.016 ],
  heather:   [ 0.1, 0.066, 0.052 ],
  bilberry:  [ 0.07, 0.1, 0.022 ],
  lichen:    [ 0.19, 0.2, 0.13 ],
  shade:     [ 0.02, 0.032, 0.01 ],
  litter:    [ 0.05, 0.042, 0.022 ],
} as const

/** The terrain's vertex alpha for a share of heath. */
export const heathAlpha = (share: number): number => 1 - (1 - HEATH_ALPHA) * Math.min(1, Math.max(0, share))

/**
 * Where the eye's ray meets a cushion, as the height it meets it at, or -1.
 *
 * `dx, dz` is the ground point from the cushion's middle, `ex, ez` how far the ray
 * runs sideways for each unit it climbs. The cushion is `h(r) = rise (1 - r² / radius²)`,
 * so the ray's height is the larger root of a quadratic. The glsl's twin.
 */
export function cushionHit (dx: number, dz: number, ex: number, ez: number, radius: number, rise: number): number {
  const k    = rise / (radius * radius)
  const a    = Math.max(k * (ex * ex + ez * ez), 1e-3)
  const b    = 1 + 2 * k * (dx * ex + dz * ez)
  const c    = k * (dx * dx + dz * dz) - rise
  const disc = b * b - 4 * a * c

  return disc < 0 ? -1 : Math.max((Math.sqrt(disc) - b) / (2 * a), -1)
}

/** The fragment: needs the bedrock's frame (`scapeLay`, `scapePixel`), the two noises, `scapeCrown`, `uDetailStrength` and `normal`. */
export const HEATH_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  {
    float share = clamp((1.0 - vColor.a) * ${f(1 / (1 - HEATH_ALPHA))}, 0.0, 1.0) * smoothstep(0.0, 0.25, uDetailStrength);

    if (share > 0.02) {
      vec3 stand = scapeNoised(scapeLay * 0.13 + 31.7);
      vec3 clump = scapeNoised(scapeLay * 0.47 - 11.3);
      vec3 tuft  = scapeNoised(scapeLay * 1.9 + 4.1);
      float on   = smoothstep(0.4, 0.56, share + (0.5 * clump.x + 0.3 * tuft.x + 0.25 * stand.x) * 1.6 * share * (1.0 - share) + (share - 0.5) * 0.3);

      if (on > 0.0) {
        float kind   = 0.75 * stand.x + 0.45 * clump.x;
        float sees   = smoothstep(${f(CUSHION_PIXELS[0])}, ${f(CUSHION_PIXELS[1])}, ${f(CUSHION_PITCH)} / scapePixel);
        float height = 0.0;
        float own    = 0.5 + 0.5 * tuft.x;
        vec2 lean    = vec2(0.0);
        vec2 at      = scapeLay * ${f(1 / CUSHION_PITCH)};

        if (sees > 0.0) {
          // The eye's ray in the ground's own plane: how far it runs for each unit it climbs.
          vec3 eye  = normalize(vViewPosition) * mat3(viewMatrix);
          float up  = dot(eye, scapeFace);
          vec2 run  = (eye - scapeFace * up).xz / max(up, 0.3);
          run      *= min(1.0, ${f(CUSHION_SLANT)} / max(length(run), 1e-3));
          vec2 base = floor(at + run * ${f(Number((0.5 * CUSHION_RISE * CUSHION_RADIUS[1] * (1 + CUSHION_RAG)).toFixed(3)))});
          vec2 foot = at;
          float rag = 1.0 + ${f(CUSHION_RAG)} * (scapeNoised(scapeLay * 4.3).x * 0.6 + scapeNoised(scapeLay * 9.7 + 2.3).x * 0.4);

          for (int i = 0; i < 9; i++) {
            vec2 cell    = base + vec2(float(i % 3), float(i / 3)) - 1.0;
            float h0     = scapeMottleHash(cell + 3.1);
            float h1     = scapeMottleHash(cell + 57.7);
            float radius = mix(${f(CUSHION_RADIUS[0])}, ${f(CUSHION_RADIUS[1])}, h0) * rag;
            float rise   = radius * ${f(CUSHION_RISE)};
            vec2 d       = foot - cell - 0.5 - (vec2(h1, fract(h0 * 17.3)) - 0.5) * ${f(2 * CUSHION_STRAY)};
            float k      = rise / (radius * radius);
            float a      = max(k * dot(run, run), 1e-3);
            float b      = 1.0 + 2.0 * k * dot(d, run);
            float disc   = b * b - 4.0 * a * (k * dot(d, d) - rise);
            float hit    = disc < 0.0 ? -1.0 : (sqrt(disc) - b) / (2.0 * a);

            if (hit > height) {
              height = hit;
              own    = h1;
              lean   = 2.0 * k * (d + run * hit);
              at     = foot + run * hit;
            }
          }
        }

        // One cushion, one kind; the field only says which is likely here.
        float pick = kind + (own - 0.5) * 0.9;
        vec3 plant = mix(${vec3(HEATH_KINDS.crowberry)}, ${vec3(HEATH_KINDS.heather)}, smoothstep(-0.3, -0.14, pick));
        plant      = mix(plant, ${vec3(HEATH_KINDS.bilberry)}, smoothstep(0.08, 0.22, pick));
        plant      = mix(plant, ${vec3(HEATH_KINDS.lichen)}, smoothstep(0.74, 0.9, pick + 0.8 * (scapeRelief.x - 0.5)));
        plant     *= 0.8 + 0.4 * fract(own * 7.9);

        // The sprigs it is made of, as small as the frame can draw: three
        // octaves that follow the pixel, as the breakup's follow the frame.
        float lod  = log2(clamp(scapePixel * ${f(SPRIG_PIXELS)}, ${f(SPRIG_SPAN[0])}, ${f(SPRIG_SPAN[1])}));
        float rung = floor(lod);
        float t    = lod - rung;
        vec3 sprig = vec3(0.0);
        for (int i = 0; i < 3; i++)
          sprig += (i == 0 ? 1.0 - t : (i == 1 ? 1.0 : t)) * scapeNoised(at * ${f(CUSHION_PITCH)} * exp2(-rung - float(i)) + (rung + float(i)) * vec2(3.7, -5.9));
        sprig *= 0.8 * smoothstep(${f(SPRIG_SPAN[1] * 2)}, ${f(SPRIG_SPAN[1])}, scapePixel);

        // The kind's colour is its tips': inside, every shrub is the same dark leaf.
        plant      = mix(${vec3(HEATH_KINDS.shade)}, plant * 1.7, smoothstep(-0.55, 0.55, sprig.x));

        // The sky sees the crowns and not the gaps between them.
        float crown = smoothstep(0.0, 0.3, height);
        vec3 heath  = mix(plant * ${f(CUSHION_MEAN)}, mix(${vec3(HEATH_KINDS.litter)} * (0.7 + 0.4 * sprig.x), plant * (0.55 + 0.55 * crown), smoothstep(0.0, 0.07, height)), sees);

        diffuseColor.rgb = mix(diffuseColor.rgb, heath, on);
        lean       = lean * 0.7 * sees - sprig.yz * 0.4 - clump.yz * 0.1;
        normal     = normalize(mix(normal, nonPerturbedNormal, on * 0.7) + mat3(viewMatrix) * vec3(lean.x, 0.0, lean.y) * on);
        scapeCrown = mix(scapeCrown, crown * sees, on);
        roughnessFactor = mix(roughnessFactor, 0.92, on);
      }
    }
  }
#endif
`
