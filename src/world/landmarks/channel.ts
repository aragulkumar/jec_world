/**
 * The water channel that falls from the pavilion: white tiled banks either side of a narrow
 * trough with a line of jets, and yellow-green shrubs along the outer beds. Its high end is at the
 * back (local -z), against the platform.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Finish } from '../materials/kinds'
import type { Edges } from '../materials/surfaceMesh'
import { toWorld } from './layout'
import type { Mesher, Point } from './mesher'

const TILE: Finish = { color: '#dedbd2', surface: 'tile', wear: 0.35 }
const GROUT: Finish = { color: '#a6a299', surface: 'concrete', wear: 0.5 }
const SIDE: Finish = { color: '#c9c5bb', surface: 'concrete', wear: 0.4 }
const SOIL: Finish = { color: '#5f4833', surface: 'soil' }
const WATER: Finish = { color: '#3f6d7e', surface: 'water' }
const SPRAY = '#f2f8fa'
/** How far the foam reaches round the foot of a jet. */
const FOAM_M = 0.46

const LOW_END_M = 0.34
const TROUGH_HALF_M = 0.7

/** Height of the sloping channel at a distance along it. */
const topAt = (item: LandmarkStructure, z: number) => item.heightM - ((item.heightM - LOW_END_M) * (z + item.depthM / 2)) / item.depthM

/** The low shrubs in the beds on either side. */
export function channelBushes(item: LandmarkStructure) {
  if (item.kind !== 'channel') return []
  const bushes: { x: number; z: number; scale: number; base: number }[] = []
  const end = item.depthM / 2
  for (const side of [-1, 1]) {
    for (let along = -end + 0.7, count = 0; along < end - 0.4; along += 1.05, count += 1) {
      const [x, z] = toWorld(item, side * (item.widthM / 2 - 0.55), along)
      bushes.push({ x, z, scale: count % 3 === 0 ? 0.52 : 0.44, base: topAt(item, along) - 0.12 })
    }
  }
  return bushes
}

export function buildChannel(item: LandmarkStructure, solid: Mesher, water: Mesher, detail: boolean) {
  const half = item.widthM / 2
  const end = item.depthM / 2
  const bed = half - 0.95
  const top = (z: number) => topAt(item, z)
  const up: Point = [0, 1, 0]

  solid.at(item.x, item.z, item.heading, () => {
    /** A strip of the sloping surface between two offsets across the channel. */
    const strip = (x0: number, x1: number, drop: number, finish: Finish, edges?: Edges, z0 = -end, z1 = end) =>
      solid.face([x0, top(z0) - drop, z0], [x1, top(z0) - drop, z0], [x1, top(z1) - drop, z1], [x0, top(z1) - drop, z1], up, finish, edges)
    /** An upright face along the channel, from `low` below the surface to `high` below it. */
    const flank = (x: number, low: number | null, high: number, facing: number, finish: Finish) =>
      solid.face(
        [x, low === null ? 0 : top(-end) - low, -end],
        [x, low === null ? 0 : top(end) - low, end],
        [x, top(end) - high, end],
        [x, top(-end) - high, -end],
        [facing, 0, 0],
        finish,
        [-1, 0, 1, 0],
      )

    for (const side of [-1, 1]) {
      strip(side * TROUGH_HALF_M, side * bed, 0, TILE, [0, 1, 0, 1])
      strip(side * bed, side * (half - 0.14), 0.1, SOIL, [0, -1, 0, -1])
      strip(side * (half - 0.14), side * half, -0.04, SIDE, [0, 1, 0, 1])
      flank(side * TROUGH_HALF_M, 0.22, 0, -side, SIDE)
      flank(side * bed, 0.1, 0, side, SIDE)
      flank(side * (half - 0.14), 0.1, -0.04, -side, SIDE)
      flank(side * half, null, -0.04, side, SIDE)
      strip(side * ((TROUGH_HALF_M + bed) / 2) - 0.03, side * ((TROUGH_HALF_M + bed) / 2) + 0.03, -0.006, GROUT)
      for (let z = -end + 1.4; z < end - 0.3; z += detail ? 1.4 : 2.8) {
        strip(side * TROUGH_HALF_M, side * bed, -0.008, GROUT, undefined, z, z + 0.07)
      }
    }
    strip(-TROUGH_HALF_M, TROUGH_HALF_M, 0.22, WATER, [0, -1, 0, -1])
    for (const z of [-end, end]) {
      solid.face([-half, 0, z], [half, 0, z], [half, top(z) - 0.1, z], [-half, top(z) - 0.1, z], [0, 0, Math.sign(z)], SIDE)
    }
  })

  water.at(item.x, item.z, item.heading, () => {
    const spacing = detail ? 1.5 : 2.6
    let jet = 0
    for (let z = -end + 1; z < end - 0.6; z += spacing) {
      // Phase along the channel, so the jets rise and fall one after another. The shader spreads the jet out from its foot.
      const corner = (which: number, x: number, along: number, over: number) => ({ at: [x, top(along) - 0.22 + over, along] as Point, look: SPRAY, motion: [jet * 0.7, which, 0] as Point })
      water.blended([0, 1, 2, 3].map((which) => corner(which, 0, z, 0)), up)
      water.blended([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, along], which) => corner(which + 4, x * FOAM_M, z + along * FOAM_M, 0.012)), up)
      jet += 1
    }
  })
}
