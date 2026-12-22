import { smoothstep } from 'threejs-scene'
import { hypot } from '../hypot.ts'
import { smoothProfile, surfaceQueries } from './height.ts'
import type { HeightField } from './height.ts'
import { createPathQuery } from './path.ts'
import type { Vec2 } from './path.ts'


/**
 * The ground people levelled, cut into the ground they found.
 *
 * A footpath was a stripe of paint: the tread lay at whatever tilt the hill had
 * there, so a path along a slope leaned like the slope and nobody could have
 * walked it. Feet, hooves and a spade cut a *bench* — level from side to side,
 * graded along its length, with a short bank above and below. The same cut
 * round a building's door is a {@link Pad}.
 *
 * It wraps the surveyed field rather than going into it, because it answers to
 * the paths and the paths are traced over that field.
 */
export interface Pad extends Vec2 {

  /** Level out to here, metres; {@link PAD_BANK} of it again is the bank. */
  radius: number
}

export interface BenchOptions {
  paths: readonly { points: readonly Vec2[] }[]
  pads:  readonly Pad[]

  /** Width of the bare tread, metres. */
  width:      number
  waterLevel: number

  /** Ground already cut to a level of its own — the beck, the pool, the peat face — 0..1. */
  keptAt: (x: number, z: number) => number
}

/** Metres the tread is level past its own edge, so the mesh has a vertex on the flat. */
const SHOULDER = 0.35

/** Metres of bank either side of the tread. */
export const TREAD_BANK = 1.9

/** The bank round a pad, as a share of its radius. */
export const PAD_BANK = 0.75

/** Passes over a tread's long profile: a path climbs a hill, not its bumps. */
const GRADE_PASSES = 14

/** Metres over the sea by which a bench is whole. A shore is the sea's to grade. */
const FREEBOARD = 0.7

export function cutBenches (field: HeightField, options: BenchOptions): HeightField {
  const { paths, pads, width, waterLevel, keptAt } = options

  const inner  = width * 0.5 + SHOULDER
  const outer  = inner + TREAD_BANK
  const treads = paths
    .filter(path => path.points.length > 1)
    .map(({ points }) => ({
      query:   createPathQuery(points, outer),
      profile: smoothProfile(points.map(point => field.heightAt(point.x, point.z)), GRADE_PASSES),
    }))
  const levels = pads.map(pad => ({ ...pad, level: field.heightAt(pad.x, pad.z) }))

  // Every tread claiming a point has a say in proportion to the square of its
  // claim, so two meet at a junction without a step, and the deepest claim says
  // how much of the hill is left.
  function trodden (x: number, z: number, ground: number): number {
    let most   = 0
    let weight = 0
    let level  = 0

    for (const { query, profile } of treads) {
      const hit = query(x, z)

      if (hit.distance >= outer)
        continue

      const index = Math.min(Math.floor(hit.at), profile.length - 2)
      const share = 1 - smoothstep(inner, outer, hit.distance)

      most    = Math.max(most, share)
      weight += share * share
      level  += share * share * (profile[index] + (profile[index + 1] - profile[index]) * (hit.at - index))
    }

    return weight > 0 ? ground + (level / weight - ground) * most : ground
  }

  // The courts over the treads: a path arrives at a court, never through its floor.
  function heightAt (x: number, z: number): number {
    const ground = field.heightAt(x, z)
    let cut      = trodden(x, z, ground)

    for (const pad of levels) {
      const away = hypot(x - pad.x, z - pad.z)

      if (away < pad.radius * (1 + PAD_BANK))
        cut += (pad.level - cut) * (1 - smoothstep(pad.radius, pad.radius * (1 + PAD_BANK), away))
    }

    return cut === ground
      ? ground
      : ground + (cut - ground) * smoothstep(0, FREEBOARD, ground - waterLevel) * (1 - Math.min(1, keptAt(x, z)))
  }

  return { heightAt, ...surfaceQueries(heightAt) }
}
