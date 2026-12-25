/** Independent geometry for walk checks: deliberately does not reuse the app's collision code. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export type Point = [number, number]
type Ring = Point[]

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'))
export const campus = read('data/generated/campus.json') as {
  boundary: Ring
  buildings: { id: string; anchor: Point; polygons: Ring[][] }[]
  unnumberedBuildings: { id: string; polygons: Ring[][] }[]
}
export const site = read('data/generated/site-details.json') as {
  spawn: { x: number; z: number; heading: number }
  trees: { x: number; z: number; scale: number }[]
  lamps: { x: number; z: number }[]
}

export function inRing([x, z]: Point, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}

export interface Post {
  x: number
  z: number
  r: number
}

export interface Blockers {
  /** trunks, posts, furniture, flag poles, palms and parked vehicles */
  posts: Post[]
  /** outlines of landmarks: gate, dome, channel, fences, walls, hedges */
  rings: Ring[]
}

/**
 * Everything besides buildings and the boundary that can stop a walker, so that a straight walk can be
 * chosen clear of it. Much is placed at runtime, so ask the app's own code where it is.
 */
export async function loadBlockers(): Promise<Blockers> {
  const server = await createServer({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const foliage = await server.ssrLoadModule('/src/world/foliage.ts')
    const data = await server.ssrLoadModule('/src/data/campus.ts')
    const planted: { x: number; z: number; scale: number }[] = foliage.campusTrees(data.campus, data.buildBuildingViews())
    const furniture = await server.ssrLoadModule('/src/world/furniture.ts')
    const facade = await server.ssrLoadModule('/src/world/facade.ts')
    const landmarks = await server.ssrLoadModule('/src/data/landmarks.ts')
    const views = data.buildBuildingViews()
    const solids = landmarks.landmarkSolids() as { polygons: Ring[][]; circles: Post[] }
    const parking = read('data/generated/life.json').parking as { x: number; z: number; kind: string }[]
    return {
      posts: [
        ...site.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
        ...planted.map((tree) => ({ x: tree.x, z: tree.z, r: 0.28 * tree.scale })),
        ...site.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
        ...(furniture.furnitureObstacles(data.campus, views) as Post[]),
        ...views.flatMap((building: unknown) => facade.facadeFor(building).obstacles as Post[]),
        ...solids.circles,
        ...parking.map((spot) => ({ x: spot.x, z: spot.z, r: spot.kind === 'bus' ? 5.2 : 2.2 })),
      ],
      rings: solids.polygons.flat(),
    }
  } finally {
    await server.close()
  }
}

/** Everything solid: the numbered buildings and the glass building by the avenue. */
const footprints = [...campus.buildings, ...campus.unnumberedBuildings]

/** Inside a footprint but not inside one of its courtyards. */
export const inBuilding = (point: Point) =>
  footprints.some((building) =>
    building.polygons.some(([outer, ...holes]) => inRing(point, outer) && !holes.some((hole) => inRing(point, hole))),
  )

function segmentDistance([x, z]: Point, [ax, az]: Point, [bx, bz]: Point): number {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}

const ringDistance = (point: Point, ring: Ring) =>
  Math.min(...ring.map((a, index) => segmentDistance(point, a, ring[(index + 1) % ring.length])))

const appearance = read('data/appearance.json') as { buildings: Record<string, { portico?: unknown; model?: string }> }
/** Walls of buildings without a portico or a front of their own, whose columns and steps would stop the walker short of the wall. */
export const openWallRings = campus.buildings
  .filter(({ id }) => !appearance.buildings[id]?.portico && !appearance.buildings[id]?.model)
  .flatMap((building) => building.polygons.flat())

export const buildingRings = footprints.flatMap((building) => building.polygons.flat())
export const distanceToBuildings = (point: Point) => Math.min(...buildingRings.map((ring) => ringDistance(point, ring)))
/** Distance to the walls of the building with this number. */
export function distanceToBuilding(point: Point, number: number): number {
  const records = read('data/buildings.json').buildings as { number: number; osm_id: string }[]
  const id = records.find((record) => record.number === number)!.osm_id
  const rings = campus.buildings.find((building) => building.id === id)!.polygons.flat()
  return Math.min(...rings.map((ring) => ringDistance(point, ring)))
}
export const distanceToBoundary = (point: Point) => ringDistance(point, campus.boundary)

/**
 * The nearest wall of the given rings that can be walked to from the start in a straight line, meeting it
 * reasonably squarely and clear of other walls, landmarks, trunks and parked vehicles. Returns the point on the wall.
 */
export function straightTarget(rings: Ring[], start: Point, { posts, rings: blocks }: Blockers): { point: Point; yaw: number; distance: number } {
  const allRings = [...buildingRings, campus.boundary, ...blocks]
  const candidates: { point: Point; yaw: number; distance: number }[] = []
  for (const ring of rings) {
    ring.forEach((a, index) => {
      const b = ring[(index + 1) % ring.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      // Sample every couple of metres: gaps between the trees are narrow.
      for (let t = 1 / Math.ceil(length / 2); t < 1; t += 1 / Math.ceil(length / 2)) {
        const point: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        const dx = point[0] - start[0]
        const dz = point[1] - start[1]
        const distance = Math.hypot(dx, dz)
        // |cos| of the angle between travel and the wall direction: 0 is head-on.
        if (Math.abs((dx * (b[0] - a[0]) + dz * (b[1] - a[1])) / (distance * length)) > 0.7) continue
        let clear = true
        for (let along = 0.5; along < distance - 2.5 && clear; along += 0.5) {
          const p: Point = [start[0] + (dx / distance) * along, start[1] + (dz / distance) * along]
          clear =
            !inBuilding(p) &&
            !blocks.some((ring) => inRing(p, ring)) &&
            allRings.every((other) => ringDistance(p, other) > 0.6) &&
            posts.every((post) => Math.hypot(p[0] - post.x, p[1] - post.z) > post.r + 0.55)
        }
        if (clear) candidates.push({ point, yaw: Math.atan2(dx, -dz), distance })
      }
    })
  }
  candidates.sort((a, b) => a.distance - b.distance)
  if (!candidates.length) throw new Error('no straight walk from the start reaches these walls')
  return candidates[0]
}
