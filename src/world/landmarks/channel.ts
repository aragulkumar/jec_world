/**
 * The water channel that falls from the pavilion: white tiled banks either side of a narrow
 * trough with a line of jets, and yellow-green shrubs along the outer beds. Its high end is at the
 * back (local -z), against the platform.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Mesher, Point } from './mesher'

const TILE = '#dedbd2'
const GROUT = '#a6a299'
const SIDE = '#c4c0b6'
const SOIL = '#6b5037'
const WATER = '#4d8096'
const SHRUB = '#a7bb38'
const SHRUB_DARK = '#8aa531'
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
    const strip = (x0: number, x1: number, drop: number, color: string, z0 = -end, z1 = end) =>
      solid.face([x0, top(z0) - drop, z0], [x1, top(z0) - drop, z0], [x1, top(z1) - drop, z1], [x0, top(z1) - drop, z1], up, color)
    /** An upright face along the channel, from `low` below the surface to `high` below it. */
    const flank = (x: number, low: number | null, high: number, facing: number, color: string) =>
      solid.face(
        [x, low === null ? 0 : top(-end) - low, -end],
        [x, low === null ? 0 : top(end) - low, end],
        [x, top(end) - high, end],
        [x, top(-end) - high, -end],
        [facing, 0, 0],
        color,
      )

    for (const side of [-1, 1]) {
      strip(side * TROUGH_HALF_M, side * bed, 0, TILE)
      strip(side * bed, side * (half - 0.14), 0.1, SOIL)
      strip(side * (half - 0.14), side * half, -0.04, SIDE)
      flank(side * TROUGH_HALF_M, 0.22, 0, -side, SIDE)
      flank(side * bed, 0.1, 0, side, SIDE)
      flank(side * (half - 0.14), 0.1, -0.04, -side, SIDE)
      flank(side * half, null, -0.04, side, SIDE)
      strip(side * ((TROUGH_HALF_M + bed) / 2) - 0.03, side * ((TROUGH_HALF_M + bed) / 2) + 0.03, -0.006, GROUT)
      for (let z = -end + 1.4; z < end - 0.3; z += detail ? 1.4 : 2.8) {
        strip(side * TROUGH_HALF_M, side * bed, -0.008, GROUT, z, z + 0.07)
      }
    }
    strip(-TROUGH_HALF_M, TROUGH_HALF_M, 0.22, WATER)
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
        solid.dome([x, foot + 0.18, z], 0.42 * size, 0.32 * size, () =>
          solid.lathe(x, z, profile.map(([r, y]) => [r * size, foot + y * size]), detail ? 8 : 5, count % 2 ? SHRUB : SHRUB_DARK),
        )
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
