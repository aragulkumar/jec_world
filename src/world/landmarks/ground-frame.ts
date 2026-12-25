/** Measurements taken off a surveyed four-cornered surface, so that markings follow its tilt. */
import type { Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import type { Mesher, Point } from './mesher'

export interface Plot {
  centre: Vec2
  /** unit vectors: `u` roughly east, `v` roughly north */
  u: Vec2
  v: Vec2
  wide: number
  tall: number
  /** a point `east` metres along u and `north` metres along v from the centre */
  at: (east: number, north: number) => Vec2
}

export function plot(id: string): Plot | null {
  const ring = landmarks.surfaces.find((surface) => surface.id === id)?.polygon
  if (!ring || ring.length !== 4) return null
  const centre: Vec2 = [ring.reduce((sum, p) => sum + p[0], 0) / 4, ring.reduce((sum, p) => sum + p[1], 0) / 4]
  // The two pairs of opposite sides; the pair running more nearly east to west gives `u`.
  const side = (a: number, b: number): Vec2 => [ring[b][0] - ring[a][0], ring[b][1] - ring[a][1]]
  const pairs = [
    [side(0, 1), side(3, 2)],
    [side(1, 2), side(0, 3)],
  ].map(([p, q]) => ({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2 }))
  const eastward = Math.abs(pairs[0].x) * Math.hypot(pairs[1].x, pairs[1].z) > Math.abs(pairs[1].x) * Math.hypot(pairs[0].x, pairs[0].z) ? 0 : 1
  const along = pairs[eastward]
  const across = pairs[1 - eastward]
  const wide = Math.hypot(along.x, along.z)
  const tall = Math.hypot(across.x, across.z)
  const flip = along.x < 0 ? -1 : 1
  const u: Vec2 = [(along.x / wide) * flip, (along.z / wide) * flip]
  const v: Vec2 = [u[1], -u[0]]
  return { centre, u, v, wide, tall, at: (east, north) => [centre[0] + u[0] * east + v[0] * north, centre[1] + u[1] * east + v[1] * north] }
}

/**
 * Paints a plot as a grid of cells with a colour at each corner, so that patches of soil and grass
 * blend into one another without hard edges or overlapping layers.
 */
export function blendedGround(ground: Mesher, area: Plot, cells: number, y: number, colorAt: (east: number, north: number) => string) {
  const corner = (column: number, row: number) => {
    const east = (column / cells - 0.5) * area.wide
    const north = (row / cells - 0.5) * area.tall
    const [x, z] = area.at(east, north)
    return { at: [x, y, z] as Point, color: colorAt(east, north) }
  }
  for (let column = 0; column < cells; column += 1) {
    for (let row = 0; row < cells; row += 1) {
      const [a, b, c, d] = [corner(column, row), corner(column + 1, row), corner(column + 1, row + 1), corner(column, row + 1)]
      // West to east, then north: counter-clockwise seen from above.
      for (const vertex of [a, b, c, a, c, d]) ground.point(vertex.at, vertex.color)
    }
  }
}
