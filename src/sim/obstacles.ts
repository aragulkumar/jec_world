/** Spatial grid over walls and circles, so many small agents can stay off them cheaply. */
import type { CollisionWorld } from '../contracts'
import type { Vec2 } from '../data/campus'
import { inRing } from '../data/plane'

const CELL_M = 4
/** Largest agent radius the grid is built for. */
const MARGIN_M = 0.6

type Wall = readonly [Vec2, Vec2]
interface Cell {
  walls: Wall[]
  circles: { x: number; z: number; r: number }[]
}

export interface Obstacles {
  /** True inside a footprint (not its courtyards) or outside the boundary. */
  solid(x: number, z: number): boolean
  /** Pushes `point` clear of nearby walls and circles. */
  resolve(point: { x: number; z: number }, radius: number): void
  /** Whether a disc on the ground touches none of the circles: trunks, posts, furniture. */
  clear(x: number, z: number, radius: number): boolean
}

export function createObstacles(world: CollisionWorld): Obstacles {
  const cells = new Map<number, Cell>()
  const key = (cx: number, cz: number) => cx * 100000 + cz
  /** Every cell of a box and `MARGIN_M` round it that `takes`, asked with its middle, does not turn down. */
  const each = (minX: number, maxX: number, minZ: number, maxZ: number, add: (cell: Cell) => void, takes?: (x: number, z: number) => boolean) => {
    for (let cx = Math.floor((minX - MARGIN_M) / CELL_M); cx <= Math.floor((maxX + MARGIN_M) / CELL_M); cx += 1) {
      for (let cz = Math.floor((minZ - MARGIN_M) / CELL_M); cz <= Math.floor((maxZ + MARGIN_M) / CELL_M); cz += 1) {
        if (takes && !takes((cx + 0.5) * CELL_M, (cz + 0.5) * CELL_M)) continue
        let cell = cells.get(key(cx, cz))
        if (!cell) cells.set(key(cx, cz), (cell = { walls: [], circles: [] }))
        add(cell)
      }
    }
  }
  for (const ring of [world.boundary, ...world.polygons.flat()]) {
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      const wall: Wall = [a, b]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      // Only cells the wall itself comes near to: the box round a long slanted one holds thousands. Twice the margin, as
      // whoever is pushed out by one wall may come up against another.
      const reach = (CELL_M / 2 + 2 * MARGIN_M) * (Math.abs(dx) + Math.abs(dz))
      each(
        Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]),
        (cell) => cell.walls.push(wall),
        (x, z) => Math.abs((x - a[0]) * dz - (z - a[1]) * dx) <= reach,
      )
    }
  }
  for (const item of world.circles) {
    each(item.x - item.r, item.x + item.r, item.z - item.r, item.z + item.r, (cell) => cell.circles.push(item))
  }
  // A list that has been pushed to keeps room for sixteen more, and there are thousands of them.
  for (const cell of cells.values()) {
    cell.walls = cell.walls.slice()
    cell.circles = cell.circles.slice()
  }
  /** Low and high x and z of each footprint, in one row: everybody who walks asks for all of them at every step. */
  const bounds = Float64Array.from(
    world.polygons.flatMap((polygon) => {
      const xs = polygon[0].map((p) => p[0])
      const zs = polygon[0].map((p) => p[1])
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    }),
  )

  const inside = (x: number, z: number): boolean => {
    if (world.boundary.length > 2 && !inRing(x, z, world.boundary)) return true
    for (let i = 0; i < world.polygons.length; i += 1) {
      if (x < bounds[i * 4] || x > bounds[i * 4 + 1] || z < bounds[i * 4 + 2] || z > bounds[i * 4 + 3]) continue
      const polygon = world.polygons[i]
      if (!inRing(x, z, polygon[0])) continue
      let courtyard = false
      for (let hole = 1; hole < polygon.length; hole += 1) courtyard ||= inRing(x, z, polygon[hole])
      if (!courtyard) return true
    }
    return false
  }
  /** What was found for cells that no wall runs through, where it holds for every place in them. */
  const whole = new Map<number, boolean>()

  return {
    solid(x, z) {
      const at = key(Math.floor(x / CELL_M), Math.floor(z / CELL_M))
      if (cells.get(at)?.walls.length) return inside(x, z)
      let answer = whole.get(at)
      if (answer === undefined) whole.set(at, (answer = inside(x, z)))
      return answer
    },
    resolve(point, radius) {
      const cell = cells.get(key(Math.floor(point.x / CELL_M), Math.floor(point.z / CELL_M)))
      if (!cell) return
      for (const [a, b] of cell.walls) {
        const dx = b[0] - a[0]
        const dz = b[1] - a[1]
        const length2 = dx * dx + dz * dz
        const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.z - a[1]) * dz) / length2))
        const ox = point.x - a[0] - t * dx
        const oz = point.z - a[1] - t * dz
        const distance = Math.sqrt(ox * ox + oz * oz)
        if (distance >= radius || distance < 1e-9) continue
        point.x += (ox * (radius - distance)) / distance
        point.z += (oz * (radius - distance)) / distance
      }
      for (const item of cell.circles) {
        const ox = point.x - item.x
        const oz = point.z - item.z
        const reach = item.r + radius
        const distance = Math.sqrt(ox * ox + oz * oz)
        if (distance >= reach || distance < 1e-9) continue
        point.x += (ox * (reach - distance)) / distance
        point.z += (oz * (reach - distance)) / distance
      }
    },
    clear(x, z, radius) {
      const reach = Math.max(0, radius - MARGIN_M)
      for (let cx = Math.floor((x - reach) / CELL_M); cx <= Math.floor((x + reach) / CELL_M); cx += 1) {
        for (let cz = Math.floor((z - reach) / CELL_M); cz <= Math.floor((z + reach) / CELL_M); cz += 1) {
          for (const item of cells.get(key(cx, cz))?.circles ?? []) if (Math.hypot(item.x - x, item.z - z) < item.r + radius) return false
        }
      }
      return true
    },
  }
}
