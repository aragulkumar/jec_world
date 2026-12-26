/**
 * Where the estimated street furniture stands: benches, bins and flowering bushes beside the
 * mapped roads, and the openings in the compound wall. Shared by drawing and walk collision.
 */
import type { Structure, CampusData, Vec2 } from '../data/campus'
import { hedges } from '../data/landmarks'
import { life } from '../data/life'
import { siteDetails } from '../data/siteDetails'
import { inForecourt, porchAreas } from '../../scripts/site-geometry.mjs'
import { appearance } from '../data/appearance'
import { DEFAULT_ROAD_WIDTH_M, ROAD_WIDTH_M } from './config'
import { noise } from './foliage'
import { inClearing, onLandmark } from './landmarks/keepout'

export interface Placement {
  x: number
  z: number
  /** faces local +Z towards the road */
  yaw: number
}

export interface RoadFurniture {
  benches: Placement[]
  bins: Placement[]
  bushes: { x: number; z: number; scale: number; tint: number }[]
}

/** How near a parked vehicle of each kind nothing else may stand. */
const PARKED_M: Record<string, number> = { bus: 6.5, car: 3.5, rickshaw: 2.5, motorbike: 1.8 }

/** Nobody sets a bench or a bin behind a hedge. */
const byHedge = (x: number, z: number) =>
  hedges.some((line) => line.slice(1).some((end, i) => segmentDistance(x, z, line[i], end) < 3))

const parkedOn = (x: number, z: number) =>
  life.parking.some((spot) => Math.hypot(spot.x - x, spot.z - z) < (PARKED_M[spot.kind] ?? 3.5))

export function segmentDistance(x: number, z: number, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

export function inRing(x: number, z: number, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export const roadWidth = (kind: string) => ROAD_WIDTH_M[kind] ?? DEFAULT_ROAD_WIDTH_M

interface Box {
  points: Vec2[]
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/** Lines with the box round each, so that most can be passed over without looking at their points. */
const boxed = new WeakMap<object, Box[]>()
function boxesOf(owner: object, lines: () => Vec2[][]): Box[] {
  let boxes = boxed.get(owner)
  if (!boxes) {
    boxes = lines().map((points) => {
      const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
      return { points, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    })
    boxed.set(owner, boxes)
  }
  return boxes
}
/** How far a point is from a box, 0 inside it. */
const outOf = (box: Box, x: number, z: number) => Math.hypot(Math.max(box.minX - x, 0, x - box.maxX), Math.max(box.minZ - z, 0, z - box.maxZ))

/** Distance from a point to the edge of the nearest road; negative on the road. */
export function roadClearance(campus: CampusData, x: number, z: number, skip?: string): number {
  let best = Infinity
  boxesOf(campus.roads, () => campus.roads.map((road) => road.points)).forEach((box, road) => {
    if (campus.roads[road].id === skip) return
    const half = roadWidth(campus.roads[road].kind) / 2
    if (outOf(box, x, z) - half >= best) return
    for (let index = 1; index < box.points.length; index += 1) {
      best = Math.min(best, segmentDistance(x, z, box.points[index - 1], box.points[index]) - half)
    }
  })
  return best
}

/** True where something could grow or stand: `margin` metres clear of buildings, the boundary, paving and courts. */
export function openGround(campus: CampusData, buildings: Structure[], x: number, z: number, margin: number): boolean {
  const along = (ring: Vec2[]) => ring.some((point, index) => segmentDistance(x, z, point, ring[(index + 1) % ring.length]) < margin)
  const on = (box: Box) => outOf(box, x, z) < margin && (inRing(x, z, box.points) || along(box.points))
  const paved = () => campus.areas.filter((area) => area.kind === 'park').flatMap((area) => area.polygons.map((polygon) => polygon[0]))
  return (
    inRing(x, z, campus.boundary) &&
    !along(campus.boundary) &&
    !boxesOf(buildings, () => buildings.flatMap((building) => building.geometry.polygons.map((polygon) => polygon[0]))).some(on) &&
    !boxesOf(campus.areas, paved).some(on) &&
    !onLandmark(x, z, margin) &&
    !inClearing(x, z)
  )
}

/** True on the floor of an entrance porch, or within a bush's width of it. */
export function porchesOf(campus: CampusData): (x: number, z: number) => boolean {
  const porches = porchAreas(campus, appearance).map((porch) => ({ ...porch, width: porch.width + 2, depth: porch.depth + 1 }))
  return (x, z) => porches.some((porch) => inForecourt([x, z], porch))
}

const cache = new WeakMap<CampusData, RoadFurniture>()

export function roadFurniture(campus: CampusData, buildings: Structure[]): RoadFurniture {
  const cached = cache.get(campus)
  if (cached) return cached
  const benches: Placement[] = []
  const bins: Placement[] = []
  const bushes: RoadFurniture['bushes'] = []
  const posts = [...siteDetails.trees, ...siteDetails.lamps, ...siteDetails.gates, siteDetails.spawn]
  // The same areas the planted trees and lamps keep off.
  const onPorch = porchesOf(campus)
  const free = (x: number, z: number, gap: number) =>
    !onPorch(x, z) &&
    openGround(campus, buildings, x, z, 2) &&
    !parkedOn(x, z) &&
    roadClearance(campus, x, z) > 0.9 &&
    !posts.some((post) => Math.hypot(post.x - x, post.z - z) < gap) &&
    !benches.some((bench) => Math.hypot(bench.x - x, bench.z - z) < gap)

  let bay = 0
  let patch = 0
  for (const road of campus.roads) {
    if (road.kind !== 'service') continue
    const half = roadWidth(road.kind) / 2
    let along = 0
    let nextBench = 18
    let nextPatch = 6
    for (let index = 1; index < road.points.length; index += 1) {
      const [ax, az] = road.points[index - 1]
      const [bx, bz] = road.points[index]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.1) continue
      const [ux, uz] = [(bx - ax) / length, (bz - az) / length]
      const at = (distance: number, side: number, out: number): Vec2 => {
        const u = distance - along
        return [ax + ux * u - uz * side * (half + out), az + uz * u + ux * side * (half + out)]
      }
      const yawTo = (side: number) => Math.atan2(uz * side, -ux * side)

      for (; nextBench < along + length; nextBench += 46) {
        const side = bay % 2 === 0 ? 1 : -1
        bay += 1
        const [x, z] = at(nextBench, side, 1.7)
        if (!free(x, z, 3) || byHedge(x, z)) continue
        const yaw = yawTo(side)
        benches.push({ x, z, yaw })
        const [px, pz] = at(nextBench + 2, side, 1.6)
        if (free(px, pz, 1.2)) bins.push({ x: px, z: pz, yaw })
      }
      for (; nextPatch < along + length; nextPatch += 19) {
        const side = noise(patch, 1, 41) > 0.5 ? 1 : -1
        patch += 1
        const tint = noise(patch, 2, 41)
        for (let bush = 0; bush < 4; bush += 1) {
          const [x, z] = at(Math.min(along + length, nextPatch + bush * 1.3), side, 2.6 + noise(patch, bush, 42))
          if (free(x, z, 1.6)) bushes.push({ x, z, tint, scale: 0.75 + noise(patch, bush, 43) * 0.5 })
        }
      }
      along += length
    }
  }
  const result = { benches, bins, bushes }
  cache.set(campus, result)
  return result
}

/** Walk-mode circles: two along each bench, one per bin. */
export function furnitureObstacles(campus: CampusData, buildings: Structure[]) {
  const { benches, bins } = roadFurniture(campus, buildings)
  return [
    ...benches.flatMap((bench) =>
      [-0.5, 0.5].map((offset) => ({
        x: bench.x + Math.cos(bench.yaw) * offset,
        z: bench.z - Math.sin(bench.yaw) * offset,
        r: 0.45,
      })),
    ),
    ...bins.map((bin) => ({ x: bin.x, z: bin.z, r: 0.32 })),
  ]
}

export interface WallRun {
  /** start and end along one boundary segment */
  a: Vec2
  b: Vec2
  gate: boolean
}

const wallsOf = new WeakMap<CampusData, WallRun[]>()

/** True where a building's own wall stands on the boundary, so that it closes the campus by itself. */
function onBuildingWall(campus: CampusData, x: number, z: number): boolean {
  return campus.buildings.some((building) =>
    building.polygons.some(([ring]) =>
      ring.some(([ax, az], index) => {
        const [bx, bz] = ring[(index + 1) % ring.length]
        const [dx, dz] = [bx - ax, bz - az]
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < 0.3
      }),
    ),
  )
}

/**
 * Splits the boundary into solid wall and gate openings, where a road crosses or reaches it. Where a
 * building stands on the boundary there is neither, or the compound wall would cover its doors and windows.
 */
export function wallRuns(campus: CampusData): WallRun[] {
  const known = wallsOf.get(campus)
  if (known) return known
  const runs: WallRun[] = []
  const ring = campus.boundary
  ring.forEach((start, index) => {
    const end = ring[(index + 1) % ring.length]
    const length = Math.hypot(end[0] - start[0], end[1] - start[1])
    const pieces = Math.max(1, Math.ceil(length / 0.8))
    const point = (piece: number): Vec2 => [
      start[0] + ((end[0] - start[0]) * piece) / pieces,
      start[1] + ((end[1] - start[1]) * piece) / pieces,
    ]
    const kind = (piece: number) => {
      const [x, z] = point(piece + 0.5)
      if (onBuildingWall(campus, x, z)) return 'building'
      const gate = roadClearance(campus, x, z) < 1.3 || siteDetails.gates.some((node) => Math.hypot(node.x - x, node.z - z) < 4.5)
      return gate ? 'gate' : 'wall'
    }
    let from = 0
    let current = kind(0)
    for (let piece = 1; piece <= pieces; piece += 1) {
      const next = piece < pieces ? kind(piece) : null
      if (next === current) continue
      if (current !== 'building') runs.push({ a: point(from), b: point(piece), gate: current === 'gate' })
      from = piece
      current = next ?? current
    }
  })
  wallsOf.set(campus, runs)
  return runs
}
