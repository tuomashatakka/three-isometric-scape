/**
 * The filter on the front of the lens.
 *
 * Three lights reach the camera that never touched what it is pointed at: the
 * sky's sheen on the sea, its gloss on leaf, slate and wet stone, and the light
 * the air scatters in between. All three are *polarised*, which is why every
 * landscape photograph worth keeping is taken through a polariser — it takes
 * them away and leaves the colour underneath. This scape's eye is set for it:
 * the camera looks down at 21° in a yard and 52° over the archipelago
 * (`tiltNear`, `tiltFar`), so it meets level water at 38° to 69° off the
 * vertical, either side of Brewster's 53.3°, where a reflected sky is wholly
 * polarised.
 *
 * The filter's axis is the camera's own up, the way it is turned to cut the
 * glare off water, and everything follows from Malus's law for that one axis:
 *
 * - **a surface** reflects its two polarisations by Fresnel ({@link fresnelPair}):
 *   the one across the plane of incidence is stopped by how far it lies across
 *   the axis, so a level sea loses its sheen and a wall seen edge-on gains some.
 * - **the air** scatters as Rayleigh's molecules do, polarised across the plane
 *   of the sun and the ray, most at a right angle ({@link airPolarised}). Turn
 *   the camera side-on to the sun and the filter passes the haze instead, which
 *   is what a photographer turning on the spot sees.
 *
 * It has no knob: a filter is screwed on. {@link POLARISER} is how good it is
 * and how far the ring is turned.
 */

/** The share of the unwanted polarisation the filter stops. Short of one: a sea with no sky in it at all is a hole. */
export const POLARISER = 0.7

/** Refractive indices: sea water's, and the film, wax and glaze of everything else. */
export const WATER_INDEX = 1.34
export const SOLID_INDEX = 1.5

/** Fresnel's two reflectances off a dielectric: across the plane of incidence and in it, for the cosine of the incidence. */
export function fresnelPair (cosine: number, index: number): [across: number, along: number] {
  const c      = Math.min(1, Math.max(0, cosine))
  const inside = Math.sqrt(1 - (1 - c * c) / (index * index))
  const across = (c - index * inside) / (c + index * inside)
  const along  = (inside - index * c) / (inside + index * c)

  return [ across * across, along * along ]
}

/**
 * What the filter leaves of a reflection, over what an open lens takes, for the
 * incidence's cosine and `level` 0..1: how nearly the polarisation across the
 * plane of incidence lies across the filter's axis (1 on level ground, 0 on a
 * face turned side-on). The filter's own half is given back, as a meter does.
 */
export function polarisedMirror (cosine: number, index: number, level = 1): number {
  const [ across, along ] = fresnelPair(cosine, index)
  const kept              = (along * level + across * (1 - level)) * 2 / Math.max(1e-6, across + along)

  return 1 + (kept - 1) * POLARISER
}

/** A Rayleigh sky's measured polarisation at a right angle: multiple scattering keeps it from being whole. */
export const SKY_POLARISED = 0.75

/**
 * What the filter leaves of the air's light. `cosine` is the ray against the
 * sun; `level` 0..1 as above, for the plane the sun and the ray lie in; `clean`
 * is the share of it that is a beam on molecules (droplets and an overcast
 * scatter no polarisation worth having).
 */
export function airPolarised (cosine: number, level: number, clean: number): number {
  const degree = SKY_POLARISED * (1 - cosine * cosine) / (1 + cosine * cosine)

  return 1 - POLARISER * degree * Math.min(1, Math.max(0, clean)) * (2 * level - 1)
}

interface Vec { x: number, y: number, z: number }

/** How nearly level the normal of the plane holding `ray` and `sun` lies in the frame whose up is `up`: `level` for {@link airPolarised}. */
export function planeLevel (ray: Vec, sun: Vec, up: Vec): number {
  const x      = ray.y * sun.z - ray.z * sun.y
  const y      = ray.z * sun.x - ray.x * sun.z
  const z      = ray.x * sun.y - ray.y * sun.x
  const length = x * x + y * y + z * z
  const along  = x * up.x + y * up.y + z * up.z

  return length < 1e-8 ? 0.5 : 1 - along * along / length
}

/**
 * `float scapePolariser(vec3 facet, vec3 eye, float index)`: {@link polarisedMirror}
 * for a facet and an eye in view space, where the filter's axis is y.
 */
export const POLARISER_GLSL = /* glsl */`
float scapePolariser( const in vec3 facet, const in vec3 eye, const in float index ) {
  float c      = saturate( dot( facet, eye ) );
  float inside = sqrt( 1.0 - ( 1.0 - c * c ) / ( index * index ) );
  float across = pow2( ( c - index * inside ) / ( c + index * inside ) );
  float along  = pow2( ( inside - index * c ) / ( inside + index * c ) );
  vec3 side    = cross( facet, eye );
  float level  = 1.0 - side.y * side.y / max( dot( side, side ), 1e-6 );
  float kept   = mix( across, along, level ) * 2.0 / max( across + along, 1e-6 );
  return mix( 1.0, kept, ${POLARISER.toFixed(2)} );
}
`

// perf: ~30 scalar operations a reflecting fragment and one number a frame for
// the air; no uniform, no texture, no pass, no program.
