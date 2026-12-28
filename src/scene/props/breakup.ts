/**
 * The breakup: a surface at every distance.
 *
 * The ground's terms are each a size in metres — a strand, a hummock, a patch
 * of moor — and each lets go when the frame grows past it. Between the frames
 * they were made for there was a gap: at thirty to three hundred metres of
 * view a pebble is under a pixel, a moor is half the picture, and a strand or
 * a bank was its vertex colour, blended smooth between vertices. It read as
 * airbrush.
 *
 * Real ground has no such gap. Its detail is close to the same at every scale:
 * whatever the distance, there is structure at the size the eye just resolves.
 * So this term is a **window of octaves that follows the frame**. The three
 * finest a frame can draw are kept, whatever their size in metres
 * ({@link breakupWindow}); an octave fades in at the fine end as the camera
 * closes and out at the broad end, and each is fixed to the ground, so a zoom
 * finds more in the same place and nothing swims.
 *
 * What it does with the field is what the ground there is made of:
 *
 * - **everywhere**, a slope: each octave leans the normal by the same angle, as
 *   ground whose height goes as its width does, so the light finds relief at
 *   every zoom;
 * - **sand, soil and scree** are shingle bars and wash, pale where they are dry
 *   and proud, dark where they lie wet;
 * - **a bank of sand** is held by marram, in the field's hollows, and
 *   everything on it runs down the fall line: water cuts a bank in rills, and
 *   the sand and the tufts lie between them ({@link RILL_RUN});
 * - **the seam between turf and bare ground** frays. Vertex colour draws a turf
 *   edge as a gradient metres wide; a real one is a ragged line of tufts and
 *   scars, so the half-way colours are pushed to one side or the other.
 *
 * On the terrain and the far coast only (the `USE_COLOR_ALPHA` variant). No
 * texture, no uniform, no program: three value noises, on every tier. After
 * the massif, before the year, so the snow lies over it.
 */

/** A number, as glsl reads it: always with a point. */
const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : String(v)

/** The finest octave a frame draws, as cells across its width: about five pixels of a phone's. */
export const BREAKUP_CELLS = 220

/** The finest and the broadest octave the ground has, metres. Under the first the sward and the grit draw it. */
export const BREAKUP_SPAN = [ 0.3, 24 ] as const

/** The slope each whole octave leans the ground by. */
export const BREAKUP_SLOPE = 0.3

/** How far a bare surface's lightness swings, at the field's extremes. */
export const BREAKUP_TONE = 0.46

/** How much of that swing turf takes: a sward hides its soil. */
export const BREAKUP_TURF = 0.75

/** How far the field is stretched before it is clamped to -1..1: patches with edges, not a haze. */
export const BREAKUP_CONTRAST = 1.5

/**
 * What holds a bank: marram, bent and dead stalks, as a tint on the sand's
 * own colour, and the lean (the up component of the face) over which a warm
 * bare slope has it. A strand is too level and too often under water.
 */
export const BANK_GRASS = [ 0.5, 0.54, 0.26 ] as const
export const BANK_LEAN  = [ 0.99, 0.94 ] as const

/**
 * How far a rill runs, in its own widths, each way from the point. The field is
 * the mean of taps along the fall line rather than one stretched along it: a
 * stretch needs one direction for the whole bank, and shears wherever it turns.
 */
export const RILL_RUN = 3.2

/** A rill's width, as a share of the finest octave the frame draws: thin, or it is a smear. */
export const RILL_WIDTH = 0.8

/** What a rill or a tuft moves the bank's lightness by, and how deep a rill is cut, as a slope. */
export const RILL_TONE  = 0.55
export const RILL_SLOPE = 0.5

/** How hard the half-way colours of a turf edge are pushed apart. */
export const BREAKUP_FRAY = 0.8

export interface BreakupWindow {

  /** The finest octave's cell, metres. */
  cell: number

  /** The three octaves' weights, finest first; they always sum to two. */
  weights: readonly [number, number, number]
}

/** The octaves a frame this many metres wide draws. The glsl's twin. */
export function breakupWindow (frame: number): BreakupWindow {
  const lod  = Math.log2(Math.min(BREAKUP_SPAN[1] / 4, Math.max(BREAKUP_SPAN[0], frame / BREAKUP_CELLS)))
  const step = Math.floor(lod)
  const t    = lod - step

  return { cell: 2 ** step, weights: [ 1 - t, 1, t ]}
}

/** The fragment: needs the massif's noise, `scapeFlat`, `uDetailStrength`, `normal` and `vScapeGround`. */
export const BREAKUP_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  {
    float lod   = log2(clamp(scapeFrameMetres() * ${f(1 / BREAKUP_CELLS)}, ${f(BREAKUP_SPAN[0])}, ${f(BREAKUP_SPAN[1] / 4)}));
    float rung  = floor(lod);
    float t     = lod - rung;
    float cell  = exp2(rung);
    vec3 weight = vec3(1.0 - t, 1.0, t);

    // Each octave turned off the lattice of the last, by its own rung, so the
    // ground under a zoom is always the same ground.
    vec3 field  = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float turn = (rung + float(i)) * 1.13;
      mat2 spin  = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
      vec3 n     = scapeNoised(spin * vScapeGround / cell + turn * vec2(17.3, -9.1));
      field     += weight[i] * vec3(n.x, n.yz * spin);
      cell      *= 2.0;
    }

    float gain = smoothstep(0.0, 0.25, uDetailStrength) * scapeFlat;
    normal     = normalize(normal - mat3(viewMatrix) * vec3(field.y, 0.0, field.z) * ${f(BREAKUP_SLOPE)} * gain);

    vec3 c     = diffuseColor.rgb;
    float bar  = clamp(field.x * ${f(BREAKUP_CONTRAST)}, -1.0, 1.0);
    float leaf = smoothstep(0.0, 0.4, (c.g * 2.0 - c.r - c.b) / (c.g + 0.05));

    // The seam: a colour half-way between turf and soil becomes one or the other.
    float seam  = 4.0 * leaf * (1.0 - leaf) * gain;
    float side  = smoothstep(-0.25, 0.25, bar + (leaf - 0.5) * 1.6) * 2.0 - 1.0;
    vec3 frayed = c * (side > 0.0 ? vec3(0.62, 0.86, 0.5) : vec3(1.22, 1.08, 1.12));
    c = mix(c, frayed, seam * abs(side) * ${f(BREAKUP_FRAY)});

    // A bank of sand is held by what grows in its hollows. Warm ground only, and
    // the islands' own: the far coast's bare slopes are rock.
    float warm = smoothstep(0.06, 0.16, (c.r - c.b) / (c.r + 0.02));
    float bank = smoothstep(${f(BANK_LEAN[0])}, ${f(BANK_LEAN[1])}, vScapeFace.x) * warm * (1.0 - leaf) * step(vColor.a, 1.0) * gain;
    float held = bar;
    float cut  = 0.0;

    // Only where there is a bank: the taps along its fall line are the term's cost.
    if (bank > 0.01) {
      float width = exp2(rung) * ${f(RILL_WIDTH)};
      vec2 fall   = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix).xz + vec2(1e-5, 0.0));
      vec2 along  = fall * ${f(RILL_RUN)} * 0.5;
      vec2 at     = vScapeGround / width;
      vec3 rill   = (scapeNoised(at - along * 2.0) + scapeNoised(at - along) + scapeNoised(at) + scapeNoised(at + along) + scapeNoised(at + along * 2.0)) * 0.42;
      float tuft  = scapeNoised(at * 1.5 + 31.7).x;

      normal = normalize(normal - mat3(viewMatrix) * vec3(rill.y, 0.0, rill.z) * ${f(RILL_SLOPE)} * bank);
      cut    = clamp(rill.x + 0.45 * tuft, -1.0, 1.0) * bank;
      held   = mix(bar, bar * 0.3 + rill.x + tuft * 0.5, bank);
      bar   *= 1.0 - 0.75 * bank;
    }

    c = mix(c, c * vec3(${BANK_GRASS.map(f).join(', ')}), bank * smoothstep(0.3, -0.15, held));
    c *= 1.0 + cut * ${f(RILL_TONE)};

    diffuseColor.rgb = c * (1.0 + bar * ${f(BREAKUP_TONE)} * mix(1.0, ${f(BREAKUP_TURF)}, leaf) * gain);
    roughnessFactor  = clamp(roughnessFactor + bar * 0.08 * gain, 0.05, 1.0);
  }
#endif
`
