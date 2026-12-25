/**
 * Extra tree cover, generated from a fixed seed. Entirely estimated: it shows a leafy campus and
 * countryside, not surveyed trees. Campus trees are solid in walk mode; outside ones are scenery.
 */
import { appearance } from '../data/appearance'
import type { BuildingView, CampusData, Vec2 } from '../data/campus'
import { life } from '../data/life'
import { siteDetails } from '../data/siteDetails'
import { surroundings } from '../data/surroundings'
import { entranceFrame, wallPoint } from './facade'
import { inClearing, onLandmark } from './landmarks/keepout'

export interface Tree {
  x: number
  z: number
  scale: number
  /** 0..1, picks the leaf colour */
  tint: number
}

/** Repeatable 0..1 value for a grid cell. */
export function noise(x: number, z: number, salt = 0): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453
  return value - Math.floor(value)
}

/** Smooth noise, for woods that clump instead of an even scatter. */
export function clump(x: number, z: number, size: number): number {
  const [gx, gz] = [Math.floor(x / size), Math.floor(z / size)]
  const [fx, fz] = [x / size - gx, z / size - gz]
  const [sx, sz] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)]
  const top = noise(gx, gz) * (1 - sx) + noise(gx + 1, gz) * sx
  const bottom = noise(gx, gz + 1) * (1 - sx) + noise(gx + 1, gz + 1) * sx
  return top * (1 - sz) + bottom * sz
}

interface Region {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  test: (x: number, z: number) => boolean
}

function inRing(x: number, z: number, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

function segmentDistance(x: number, z: number, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

function bounds(points: Vec2[], margin: number) {
  const xs = points.map((point) => point[0])
  const zs = points.map((point) => point[1])
  return {
    minX: Math.min(...xs) - margin,
    maxX: Math.max(...xs) + margin,
    minZ: Math.min(...zs) - margin,
    maxZ: Math.max(...zs) + margin,
  }
}

/** Inside the ring, or within `margin` of its edge. */
function area(ring: Vec2[], margin = 0): Region {
  return {
    ...bounds(ring, margin),
    test: (x, z) =>
      inRing(x, z, ring) ||
      (margin > 0 && ring.some((point, index) => segmentDistance(x, z, point, ring[(index + 1) % ring.length]) < margin)),
  }
}

function lines(points: Vec2[], margin: number): Region[] {
  return points.slice(1).map((end, index) => ({
    ...bounds([points[index], end], margin),
    test: (x: number, z: number) => segmentDistance(x, z, points[index], end) < margin,
  }))
}

const blocked = (regions: Region[], x: number, z: number) =>
  regions.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && r.test(x, z))

/** Jittered grid over a rectangle, keeping cells that pass the clump test. */
function scatter(
  extent: { minX: number; maxX: number; minZ: number; maxZ: number },
  spacing: number,
  density: (x: number, z: number) => number,
  allowed: (x: number, z: number) => boolean,
): Tree[] {
  const trees: Tree[] = []
  for (let gx = Math.ceil(extent.minX / spacing); gx * spacing < extent.maxX; gx += 1) {
    for (let gz = Math.ceil(extent.minZ / spacing); gz * spacing < extent.maxZ; gz += 1) {
      const x = (gx + (noise(gx, gz, 1) - 0.5) * 0.8) * spacing
      const z = (gz + (noise(gx, gz, 2) - 0.5) * 0.8) * spacing
      if (noise(gx, gz, 3) > density(x, z) || !allowed(x, z)) continue
      trees.push({ x, z, scale: 0.75 + noise(gx, gz, 4) * 0.65, tint: noise(gx, gz, 5) })
    }
  }
  return trees
}

let campusCache: Tree[] | undefined

/** Fill planting on open campus ground, clear of everything mapped, the landmarks and entrance forecourts. */
export function campusTrees(campus: CampusData, buildings: BuildingView[]): Tree[] {
  if (campusCache) return campusCache
  const keepOut: Region[] = [
    ...buildings.flatMap((building) => building.geometry.polygons.map((polygon) => area(polygon[0], 8))),
    // The plaza gets a wider margin, so that no crown hangs through its kerb walls.
    ...campus.areas.flatMap((mapped) => mapped.polygons.map((polygon) => area(polygon[0], mapped.kind === 'park' ? 4 : 2))),
    ...campus.roads.flatMap((road) => lines(road.points, 6)),
    ...campus.trackLines.flatMap((line) => lines(line.points, 6)),
    ...siteDetails.wetlands.flatMap((wetland) => wetland.polygons.map((polygon) => area(polygon[0], 3))),
    ...lines([...campus.boundary, campus.boundary[0]], 4),
  ]
  // Entrance views and the university forecourt stay open.
  for (const building of buildings) {
    const entrance = entranceFrame(building)
    if (!entrance) continue
    const forecourt = appearance.buildings[building.id]?.style === 'university'
    const half = forecourt ? 28 : 16
    const depth = forecourt ? 66 : 60
    keepOut.push(
      area(
        [
          wallPoint(entrance.edge, entrance.u - half, 0),
          wallPoint(entrance.edge, entrance.u + half, 0),
          wallPoint(entrance.edge, entrance.u + half, depth),
          wallPoint(entrance.edge, entrance.u - half, depth),
        ],
        1,
      ),
    )
  }
  const posts: [number, number, number][] = [
    ...siteDetails.trees.map((tree): [number, number, number] => [tree.x, tree.z, 5]),
    ...siteDetails.lamps.map((lamp): [number, number, number] => [lamp.x, lamp.z, 3]),
    ...siteDetails.gates.map((gate): [number, number, number] => [gate.x, gate.z, 14]),
    [siteDetails.spawn.x, siteDetails.spawn.z, 14],
    [0, 0, 14],
    // Parked vehicles and groups of people need the ground they stand on.
    ...life.parking.map((spot): [number, number, number] => [spot.x, spot.z, spot.kind === 'bus' ? 7 : 3.5]),
    ...life.gatherings.map((group): [number, number, number] => [group.x, group.z, 3]),
  ]
  campusCache = scatter(
    campus.meta.extent,
    8.5,
    (x, z) => (clump(x, z, 55) > 0.42 ? 0.85 : 0.16),
    (x, z) =>
      inRing(x, z, campus.boundary) &&
      !blocked(keepOut, x, z) &&
      !onLandmark(x, z, 4) &&
      !inClearing(x, z) &&
      !posts.some(([px, pz, r]) => Math.abs(px - x) < r && Math.abs(pz - z) < r),
  )
  return campusCache
}

/** Woods and hedgerow trees on the context ground outside the campus. */
export function outsideTrees(boundary: Vec2[]): Tree[] {
  const keepOut: Region[] = [
    area(boundary, 5),
    ...surroundings.buildings.map((polygon) => area(polygon[0], 6)),
    ...surroundings.water.map((water) => area(water.rings[0], 3)),
    ...surroundings.green.filter((green) => green.kind !== 'forest' && green.kind !== 'wood').map((green) => area(green.rings[0], 2)),
    ...surroundings.roads.flatMap((road) => lines(road.points, road.kind === 'footway' ? 4 : 9)),
    ...surroundings.railways.flatMap((rail) => lines(rail.points, 9)),
  ]
  // Densest beside the campus, thinning towards the faded edge of the extract.
  const centreFalloff = (x: number, z: number) => 1 - Math.min(0.75, Math.hypot(x / 900, z / 620) * 0.6)
  // Stop short of the soft edge: trees do not fade, so they would float in the haze.
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const inset = 190
  return scatter(
    { minX: minX + inset, maxX: maxX - inset, minZ: minZ + inset, maxZ: maxZ - inset },
    10.5,
    (x, z) => (clump(x, z, 120) > 0.47 ? 0.95 : 0.1) * centreFalloff(x, z),
    (x, z) => !blocked(keepOut, x, z),
  )
}
