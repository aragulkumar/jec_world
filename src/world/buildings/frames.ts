/** Wall geometry of the mapped footprints: edges, compass sides and local wall frames. */
import type { Facing } from '../../contracts'
import type { MultiPolygon, Ring, Vec2 } from '../../data/campus'
import type { Point } from '../materials/surfaceMesh'

export type { Point } from '../materials/surfaceMesh'

/** Outward direction of each compass facing in world XZ. */
export const COMPASS: Record<Facing, Vec2> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }

/** A wall segment with a local frame: u runs along the wall, d points out of the building. */
export interface Edge {
  ax: number
  az: number
  ux: number
  uz: number
  nx: number
  nz: number
  length: number
}

/** A wall seen from outside: x runs from its left end to its right end, d points towards the viewer. */
export interface Frame {
  ox: number
  oz: number
  rx: number
  rz: number
  nx: number
  nz: number
  length: number
}

function signedArea(ring: Ring): number {
  let sum = 0
  for (let index = 0; index < ring.length; index += 1) {
    const [ax, az] = ring[index]
    const [bx, bz] = ring[(index + 1) % ring.length]
    sum += ax * bz - bx * az
  }
  return sum / 2
}

export function ringEdges(ring: Ring, hole: boolean): Edge[] {
  // With the shoelace sign taken in (x, z), positive area means the outward normal is (uz, -ux).
  const sign = signedArea(ring) > 0 !== hole ? 1 : -1
  return ring.flatMap(([ax, az], index) => {
    const [bx, bz] = ring[(index + 1) % ring.length]
    const length = Math.hypot(bx - ax, bz - az)
    if (length < 0.05) return []
    const ux = (bx - ax) / length
    const uz = (bz - az) / length
    return [{ ax, az, ux, uz, nx: uz * sign, nz: -ux * sign, length }]
  })
}

export function wallPoint(edge: Edge, u: number, d: number): [number, number] {
  return [edge.ax + edge.ux * u + edge.nx * d, edge.az + edge.uz * u + edge.nz * d]
}

/** The longest outer wall that faces a compass side; the campus grid is turned about 12 degrees. */
export function facingEdge(polygons: MultiPolygon, facing: Facing): Edge | null {
  const [fx, fz] = COMPASS[facing]
  let best: Edge | null = null
  let bestScore = 0
  for (const polygon of polygons) {
    for (const edge of ringEdges(polygon[0], false)) {
      const score = edge.length * Math.max(0, edge.nx * fx + edge.nz * fz) ** 4
      if (score > bestScore) {
        best = edge
        bestScore = score
      }
    }
  }
  return best
}

/** Frame of the wall between two points, given left and right as seen from outside. */
export function frameBetween([lx, lz]: Vec2, [px, pz]: Vec2): Frame {
  const length = Math.hypot(px - lx, pz - lz)
  const rx = (px - lx) / length
  const rz = (pz - lz) / length
  return { ox: lx, oz: lz, rx, rz, nx: -rz, nz: rx, length }
}

export function frameOf(edge: Edge): Frame {
  const a: Vec2 = [edge.ax, edge.az]
  const b = wallPoint(edge, edge.length, 0)
  return edge.ux * edge.nz - edge.uz * edge.nx > 0 ? frameBetween(a, b) : frameBetween(b, a)
}

export function onWall(frame: Frame, x: number, d = 0): Vec2 {
  return [frame.ox + frame.rx * x + frame.nx * d, frame.oz + frame.rz * x + frame.nz * d]
}

export function at(frame: Frame, x: number, y: number, d: number): Point {
  return [frame.ox + frame.rx * x + frame.nx * d, y, frame.oz + frame.rz * x + frame.nz * d]
}

export const mix = ([ax, az]: Vec2, [bx, bz]: Vec2, t: number): Vec2 => [ax + (bx - ax) * t, az + (bz - az) * t]
