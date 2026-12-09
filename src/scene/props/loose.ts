/**
 * No two alike: a per-instance outline for the things that lie loose.
 *
 * A scattered family is one geometry drawn a few hundred times, and an
 * `InstancedMesh` varies only what its matrix can — where, which way, how big.
 * For a family of *shapes* that is the tell: the pack ice was one fractured
 * floe rotated 420 times, and the moor's erratics one boulder in three sizes.
 * A second outline would be a second draw. This bends every instance's outline
 * in the vertex stage instead, for nothing but a few multiplies a vertex:
 *
 * - **an oval and a lobe.** The local position's distance from the axis is
 *   scaled by the second and third harmonics of its bearing, each at its own
 *   amplitude and phase — the two lowest orders a broken plate or a split stone
 *   differs by. The fourth and up are the outline's own fracture, which
 *   `slab.ts` and `chisel.ts` already cut.
 * - **a squat.** The height is scaled on its own, so a field of stones has
 *   flat ones and proud ones.
 *
 * The roll is keyed on the instance colour the scatter already writes — a hash
 * of its bits — rather than on the instance index or its place: the index is a
 * different number in a scatter tile than in the world-wide mesh (`scatter-lod.ts`
 * swaps them by zoom, and the outline would pop), and a floe's place works
 * with the wind (its outline would melt). The colour is fixed at build and
 * copied into every tile. A program with no instance colour is not warped.
 *
 * The normal is carried through the same scale (an inverse transpose,
 * leaving out the harmonics' own slope): close enough at these amplitudes for
 * the light to follow the shape. The shadow-map depth pass draws the unwarped
 * instance — at a tenth of the radius, under the softness of the map.
 */

/** The oval's amplitude: the second harmonic of the bearing, as a share of the radius. */
export const LOOSE_OVAL = 0.17

/** The lobe's amplitude: the third harmonic. */
export const LOOSE_LOBE = 0.08

/** How far the height goes either way of the authored one. */
export const LOOSE_SQUAT = 0.2

/** The PCG hash of a 32-bit word, the shader's and this file's one roll. */
export function pcg (value: number): number {
  const state = Math.imul(value >>> 0, 747796405) + 2891336453 >>> 0
  const word  = Math.imul((state >>> (state >>> 28) + 4 ^ state) >>> 0, 277803737) >>> 0

  return (word >>> 22 ^ word) >>> 0
}

const BITS = new DataView(new ArrayBuffer(4))

/** The bits of a 32-bit float — `floatBitsToUint`. */
function floatBits (value: number): number {
  BITS.setFloat32(0, value)

  return BITS.getUint32(0)
}

/** The four rolls, 0..1, an instance colour keys: the oval's size and phase, the lobe's. */
export function looseRoll (r: number, g: number, b: number): [number, number, number, number] {
  const word = pcg(floatBits(r) ^ pcg(floatBits(g) ^ pcg(floatBits(b))))

  return [ 0, 8, 16, 24 ].map(shift => (word >>> shift & 255) / 255) as [number, number, number, number]
}

/**
 * The radial scale at a bearing (radians) and the height scale, for one roll.
 * The squat reuses the oval's size roll through a second hash so a long stone
 * is not always a flat one.
 */
type LooseWarpReturnType = { radial: number, lift: number }

export function looseWarp (roll: readonly number[], bearing: number): LooseWarpReturnType {
  const [ oval, ovalPhase, lobe, lobePhase ] = roll
  const radial                               = 1 +
    LOOSE_OVAL * (2 * oval - 1) * Math.cos(2 * bearing + ovalPhase * Math.PI * 2) +
    LOOSE_LOBE * (2 * lobe - 1) * Math.cos(3 * bearing + lobePhase * Math.PI * 2)
  const lift   = 1 + LOOSE_SQUAT * (2 * ((oval * 7.13 + lobePhase * 3.7) % 1) - 1)

  return { radial, lift }
}

const f = (value: number): string => value.toFixed(5)

/** Declared once ahead of `main`: the hash, as {@link pcg}. */
export const LOOSE_PARS_VERTEX = /* glsl */`
  uint loosePcg (uint v) {
    uint state = v * 747796405u + 2891336453u;
    uint word  = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
    return (word >> 22u) ^ word;
  }
`

/**
 * After `beginnormal_vertex`: the roll, the warp at this vertex's bearing, and
 * the normal through it. `looseRadial` and `looseLift` stay in scope for
 * {@link LOOSE_VERTEX}, which three's chunk order runs after the normal.
 */
export const LOOSE_NORMAL_VERTEX = /* glsl */`
  #include <beginnormal_vertex>
  float looseRadial = 1.0;
  float looseLift   = 1.0;
  #ifdef USE_INSTANCING_COLOR
  {
    uint  word    = loosePcg(floatBitsToUint(instanceColor.r) ^ loosePcg(floatBitsToUint(instanceColor.g) ^ loosePcg(floatBitsToUint(instanceColor.b))));
    vec4  roll    = vec4(uvec4(word, word >> 8u, word >> 16u, word >> 24u) & 255u) / 255.0;
    float bearing = atan(position.z, position.x);
    looseRadial = 1.0
      + ${f(LOOSE_OVAL)} * (2.0 * roll.x - 1.0) * cos(2.0 * bearing + roll.y * 6.2831853)
      + ${f(LOOSE_LOBE)} * (2.0 * roll.z - 1.0) * cos(3.0 * bearing + roll.w * 6.2831853);
    looseLift   = 1.0 + ${f(LOOSE_SQUAT)} * (2.0 * fract(roll.x * 7.13 + roll.w * 3.7) - 1.0);
    objectNormal = vec3(objectNormal.x / looseRadial, objectNormal.y / looseLift, objectNormal.z / looseRadial);
  }
  #endif
`

/** After `begin_vertex`: the position through the same scale. */
export const LOOSE_VERTEX = /* glsl */`
  #include <begin_vertex>
  transformed.xz *= looseRadial;
  transformed.y  *= looseLift;
`
