/**
 * The water channel that falls from the pavilion: white tiled banks either side of a narrow
 * trough with a line of jets, and yellow-green shrubs along the outer beds. Its high end is at the
 * back (local -z), against the platform.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Finish } from '../materials/kinds'
import type { Edges } from '../materials/surfaceMesh'
import type { Mesher, Point } from './mesher'

const TILE: Finish = { color: '#dedbd2', surface: 'tile', wear: 0.35 }
const GROUT: Finish = { color: '#a6a299', surface: 'concrete', wear: 0.5 }
const SIDE: Finish = { color: '#c9c5bb', surface: 'concrete', wear: 0.4 }
const SOIL: Finish = { color: '#5f4833', surface: 'soil' }
const WATER: Finish = { color: '#3f6d7e', surface: 'water' }
const SHRUB: Finish = { color: '#6c7e2c', surface: 'leaf' }
const SHRUB_DARK: Finish = { color: '#576c27', surface: 'leaf' }
const SPRAY = '#e4f4fa'

const LOW_END_M = 0.34
const TROUGH_HALF_M = 0.7

export function buildChannel(item: LandmarkStructure, solid: Mesher, water: Mesher, detail: boolean) {
  const half = item.widthM / 2
  const end = item.depthM / 2
  const bed = half - 0.95
  const top = (z: number) => item.heightM - ((item.heightM - LOW_END_M) * (z + end)) / item.depthM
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

    const spacing = detail ? 1.3 : 2.3
    for (const side of [-1, 1]) {
      let count = 0
      for (let z = -end + 0.7; z < end - 0.4; z += spacing) {
        const foot = top(z) - 0.12
        const size = count % 3 === 0 ? 1.15 : 0.95
        const x = side * (half - 0.55)
        const profile = [[0.28, 0], [0.42, 0.14], [0.4, 0.3], [0.24, 0.43], [0, 0.48]]
        solid.lathe(x, z, profile.map(([r, y]) => [r * size, foot + y * size] as const), detail ? 8 : 5, count % 2 ? SHRUB : SHRUB_DARK, true)
        count += 1
      }
    }
  })

  water.at(item.x, item.z, item.heading, () => {
    const spacing = detail ? 1.5 : 2.6
    let jet = 0
    for (let z = -end + 1; z < end - 0.6; z += spacing) {
      const foot = top(z) - 0.22
      // Phase along the channel, so the jets rise and fall one after another.
      water.motion = [jet * 0.7, foot, 0]
      water.lathe(0, z, [[0.09, foot], [0.035, foot + 0.45], [0, foot + 0.72]], 4, SPRAY)
      jet += 1
    }
    water.motion = [0, 0, 0]
  })
}
