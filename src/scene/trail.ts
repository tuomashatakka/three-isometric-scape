import { Color, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector4 } from 'three'
import type { IUniform } from 'three'
import { repeatKeepGlsl } from './frame.ts'
import { hypot } from './hypot.ts'
import { VERGE } from './landscape/footpath.ts'
import type { Footpaths } from './landscape/footpath.ts'
import type { Vec2 } from './landscape/path.ts'

/**
 * The trodden ground: every footpath of the archipelago, drawn by the fragment.
 *
 * The wear used to be vertex paint, and the terrain's vertices stand 0.7 m apart
 * at best and 2.3 m on the phone. A tread is 1.5 m wide, so it was a stain on
 * the one and nothing at all on the other.
 *
 * It is one small map now, and what it holds is not the wear but the **offset to
 * the nearest path**. A wear has an edge and would need a texel finer than it;
 * the offset to a straight line is linear in place, so the sampler's own
 * interpolation gives it back exactly, and a 2 m texel draws an edge as sharp
 * as the pixel. Half way between two paths the offsets point opposite ways and
 * cancel to a path that is not there, so the plain distance rides along and
 * overrules it. Two paths under five metres apart are one trodden strip.
 *
 * What is laid there is only bare earth, sunk a little. Everything a bare
 * surface does is keyed on the albedo already (`tread.ts`, `gravel.ts`,
 * `margin.ts`), so a path takes its stones, its boot prints, its damp and its
 * rank verge from the terms that make the yard.
 */

/** Metres a texel. */
export const TRAIL_CELL = 2

/** Metres out from a path the offset is kept: past the widest tread, with a texel to spare on every side. */
export const TRAIL_REACH = 7

/**
 * The most the interpolated distance overstates the offset along a real path:
 * half a texel, whatever its bearing. Past it the offsets have cancelled between
 * two paths, and the distance is believed instead, over this many metres.
 */
const TRAIL_SLACK = TRAIL_CELL / 2
const TRAIL_DOUBT = 0.4

/** Metres the edge wanders either way, where the frame can show it. */
export const TRAIL_RAG = 0.3

/** How much wider a tread is where a route ends, as at a door, and the metres along it that takes. */
export const TRAIL_APRON       = 0.8
export const TRAIL_APRON_REACH = 3.5

/** Metres a tread is worn down into the turf. */
export const TRAIL_SUNK = 0.2

/** The depth of snow, of a full winter's 1, that feet keep off a tread. */
export const TRAIL_SNOW = 0.68

/** Metres over the still water at which a tread begins: the swash keeps its own beach. */
const TRAIL_SHORE = [ 0.1, 0.6 ] as const

/** Metres of view over which a tread, by then a pixel wide, lets go. */
const TRAIL_FRAME = [ 420, 900 ] as const

/** Repeats of the edge's noise over the frame at which it straightens. */
const TRAIL_REPEATS = [ 110, 240 ] as const

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const byte    = (v: number): number => Math.round(clamp01(v) * 255)

export interface TrailBake {
  data: Uint8Array
  size: number
}

/** Running length at each point of a route. */
function lengths (points: readonly Vec2[]): number[] {
  const along = [ 0 ]

  for (let k = 1; k < points.length; k += 1)
    along.push(along[k - 1] + hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z))

  return along
}

/**
 * The map over a square `span` metres a side about the origin. A texel holds
 * the offset to the nearest path in `rg` (±{@link TRAIL_REACH}, 128 is none), its
 * length in `b`, and in `a` how near that path's point is to an end.
 */
export function bakeTrail (paths: Footpaths['paths'], span: number): TrailBake {
  const size    = Math.max(1, Math.round(span / TRAIL_CELL))
  const cell    = span / size
  const nearest = new Float32Array(size * size).fill(TRAIL_REACH)
  const data    = new Uint8Array(size * size * 4)

  for (let at = 0; at < data.length; at += 4)
    data.set([ 128, 128, 255, 0 ], at)

  const texel = (v: number): number => (v + span / 2) / cell - 0.5
  const low   = (v: number): number => Math.max(0, Math.ceil(texel(v - TRAIL_REACH)))
  const high  = (v: number): number => Math.min(size - 1, Math.floor(texel(v + TRAIL_REACH)))

  /** One leg of a route, over every texel it comes within reach of. */
  function lay (a: Vec2, b: Vec2, from: number, total: number): void {
    const [ dx, dz ] = [ b.x - a.x, b.z - a.z ]
    const square     = dx * dx + dz * dz

    for (let row = low(Math.min(a.z, b.z)); row <= high(Math.max(a.z, b.z)); row += 1)
      for (let column = low(Math.min(a.x, b.x)); column <= high(Math.max(a.x, b.x)); column += 1) {
        const x     = (column + 0.5) * cell - span / 2
        const z     = (row + 0.5) * cell - span / 2
        const t     = square > 0 ? clamp01(((x - a.x) * dx + (z - a.z) * dz) / square) : 0
        const offX  = a.x + dx * t - x
        const offZ  = a.z + dz * t - z
        const away  = hypot(offX, offZ)
        const index = row * size + column

        if (away >= nearest[index])
          continue

        const along = from + Math.sqrt(square) * t

        nearest[index]      = away
        data[index * 4]     = Math.round(128 + offX / TRAIL_REACH * 127)
        data[index * 4 + 1] = Math.round(128 + offZ / TRAIL_REACH * 127)
        data[index * 4 + 2] = byte(away / TRAIL_REACH)
        data[index * 4 + 3] = byte(1 - Math.min(along, total - along) / TRAIL_APRON_REACH)
      }
  }

  for (const { points } of paths) {
    const along = lengths(points)

    for (let k = 0; k + 1 < points.length; k += 1)
      lay(points[k], points[k + 1], along[k], along[along.length - 1])
  }

  return { data, size }
}

/** Metres from a point to the nearest path as the shader reads it, off the four texels round it: the glsl's twin. */
export function trailDistance ({ data, size }: TrailBake, span: number, x: number, z: number): number {
  const u     = (x / span + 0.5) * size - 0.5
  const v     = (z / span + 0.5) * size - 0.5
  const clamp = (k: number): number => Math.min(size - 1, Math.max(0, k))
  const read  = (channel: number): number => [ 0, 1, 2, 3 ].reduce((sum, corner) => {
    const [ right, down ] = [ corner & 1, corner >> 1 ]
    const column          = Math.floor(u) + right
    const row             = Math.floor(v) + down
    const weight          = (1 - Math.abs(u - column)) * (1 - Math.abs(v - row))

    return sum + weight * data[(clamp(row) * size + clamp(column)) * 4 + channel]
  }, 0)

  const away  = hypot(read(0) - 128, read(1) - 128) / 127 * TRAIL_REACH
  const plain = read(2) / 255 * TRAIL_REACH
  const t     = clamp01((plain - TRAIL_SLACK - away) / TRAIL_DOUBT)

  return away + (plain - away) * t * t * (3 - 2 * t)
}

export interface Trail {
  uniforms: Record<string, IUniform>

  /** Lay these paths over a world `span` metres a side. Replaces any earlier bake. */
  bake(paths: Footpaths['paths'], span: number): void

  /** The tread's width in metres, how bare it is worn (0..1) and the colour of its earth. */
  update(footpath: { width: number, wear: number }, earth: number): void
  dispose(): void
}

function textureOf ({ data, size }: TrailBake): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)

  texture.magFilter   = LinearFilter
  texture.minFilter   = LinearFilter
  texture.needsUpdate = true

  return texture
}

/** One texel out of reach of everything: nobody has walked here. */
const untrodden = (): DataTexture => textureOf(bakeTrail([], TRAIL_CELL))

export function createTrail (): Trail {
  const map: IUniform<DataTexture> = { value: untrodden() }
  const rect                       = new Vector4()
  const tread                      = new Vector4()
  const earth                      = new Color()

  return {
    uniforms: {
      uTrailMap:   map,
      uTrailRect:  { value: rect },
      uTrailTread: { value: tread },
      uTrailEarth: { value: earth },
    },

    bake (paths, span) {
      map.value.dispose()
      map.value = textureOf(bakeTrail(paths, span))
      rect.set(-span / 2, -span / 2, 1 / span, 1 / span)
    },

    update ({ width, wear }, colour) {
      tread.set(width / 2, wear, 0, 0)
      earth.set(colour)
    },

    dispose () {
      map.value.dispose()
      map.value = untrodden()
    },
  }
}

const f = (v: number): string => Number.isInteger(v) ? v.toFixed(1) : v.toFixed(5)

/** Declared once per program, terrain only: nothing else is walked on. */
export const TRAIL_PARS_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  #define SCAPE_TRAIL
  uniform sampler2D uTrailMap;
  uniform vec4 uTrailRect;
  uniform vec4 uTrailTread;
  uniform vec3 uTrailEarth;

  // How trodden this fragment is, 0..1, and the slope of the edge it stands on. The snow reads both.
  float scapeTrod    = 0.0;
  vec2 scapeTrodLean = vec2(0.0);
#endif
`

/**
 * The term, before every ground term that is keyed on bare earth. Needs
 * `scapeFlat`, `normal`, `vScapeGround`, `uSwashLevel` and the hummock's
 * `scapeOctave` in scope.
 */
export const TRAIL_FRAGMENT = /* glsl */`
#ifdef USE_COLOR_ALPHA
  {
    vec4 trail  = texture2D(uTrailMap, (vScapeGround - uTrailRect.xy) * uTrailRect.zw);
    vec2 toPath = (trail.xy * 255.0 - 128.0) * ${f(TRAIL_REACH / 127)};
    float away  = length(toPath);
    float plain = trail.z * ${f(TRAIL_REACH)};
    float gone  = mix(away, plain, smoothstep(0.0, ${f(TRAIL_DOUBT)}, plain - ${f(TRAIL_SLACK)} - away));
    float bare  = uTrailTread.x * (1.0 + ${f(TRAIL_APRON)} * trail.w * trail.w);

    if (gone < bare + ${f(VERGE + TRAIL_RAG * 1.5)}) {
      float ragged = ${repeatKeepGlsl('scapeFrameMetres() * 1.1', TRAIL_REPEATS)};
      float rag    = ragged > 0.0
        ? ragged * (scapeOctave(vScapeGround * 1.1 + vec2(31.0, -7.0)).x + 0.5 * scapeOctave(vScapeGround * 3.7 + vec2(-11.0, 43.0)).x)
        : 0.0;
      float alt    = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz) - uSwashLevel;
      float t      = clamp((gone + ${f(TRAIL_RAG)} * rag - bare) * ${f(1 / (VERGE + 0.25))} + ${f(0.25 / (VERGE + 0.25))}, 0.0, 1.0);

      scapeTrod = (1.0 - t * t * (3.0 - 2.0 * t)) * uTrailTread.y * scapeFlat
        * smoothstep(${f(TRAIL_SHORE[0])}, ${f(TRAIL_SHORE[1])}, alt)
        * (1.0 - smoothstep(${f(TRAIL_FRAME[0])}, ${f(TRAIL_FRAME[1])}, scapeFrameMetres()));

      // The bank a tread is sunk behind: the profile's own slope, away from the middle.
      scapeTrodLean = -toPath / max(away, 0.05) * 6.0 * t * (1.0 - t) * ${f(TRAIL_SUNK / (VERGE + 0.25))} * uTrailTread.y * scapeFlat;
      normal        = normalize(normal - mat3(viewMatrix) * vec3(scapeTrodLean.x, 0.0, scapeTrodLean.y));

      // Earth shows where turf was walked off; a yard or a road is bare of something else already.
      vec3 c      = diffuseColor.rgb;
      float green = clamp((c.g * 2.0 - c.r - c.b) / (c.g + 0.05) * 2.0, 0.0, 1.0);
      diffuseColor.rgb = mix(c, uTrailEarth * (1.0 + 0.16 * rag), scapeTrod * (0.8 + 0.2 * green));
    }
  }
#endif
`

// perf: one fetch a terrain fragment of a 2 MB map, on every tier; two octaves
// of noise inside a tread's width, and only where the frame can show its edge.
