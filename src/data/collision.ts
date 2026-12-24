import type { CollisionWorld, MoveCircle } from '../contracts'
import type { Vec2 } from './campus'

const SKIN = 1e-4
const ITERATIONS = 6

function inRing(x: number, z: number, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** True inside a footprint but not inside one of its courtyards. */
function inSolid(x: number, z: number, polygon: Vec2[][]): boolean {
  return inRing(x, z, polygon[0]) && !polygon.slice(1).some((hole) => inRing(x, z, hole))
}

function nearest(x: number, z: number, rings: Vec2[][]) {
  let best = { x, z, distance: Infinity }
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, az] = ring[i]
      const [bx, bz] = ring[(i + 1) % ring.length]
      const dx = bx - ax
      const dz = bz - az
      const length2 = dx * dx + dz * dz
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length2))
      const px = ax + t * dx
      const pz = az + t * dz
      const distance = Math.hypot(x - px, z - pz)
      if (distance < best.distance) best = { x: px, z: pz, distance }
    }
  }
  return best
}

/**
 * Push a circle out of one wall set. `wrongSide` means the centre has crossed the
 * wall, so it is carried back through the nearest point.
 */
function pushFromWall(point: Vec2, rings: Vec2[][], wrongSide: boolean, radius: number): Vec2 {
  const hit = nearest(point[0], point[1], rings)
  if (!wrongSide && hit.distance >= radius) return point
  if (hit.distance < 1e-9) return point // exactly on a wall: rejected by isClear
  const sign = wrongSide ? -1 : 1
  const scale = (sign * (radius + SKIN)) / hit.distance
  return [hit.x + (point[0] - hit.x) * scale, hit.z + (point[1] - hit.z) * scale]
}

function resolve(world: CollisionWorld, start: Vec2, radius: number): Vec2 {
  let point = start
  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    const before = point
    for (const polygon of world.polygons) {
      point = pushFromWall(point, polygon, inSolid(point[0], point[1], polygon), radius)
    }
    if (world.boundary.length > 2) {
      point = pushFromWall(point, [world.boundary], !inRing(point[0], point[1], world.boundary), radius)
    }
    for (const circle of world.circles) {
      const reach = circle.r + radius
      const dx = point[0] - circle.x
      const dz = point[1] - circle.z
      if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue
      const distance = Math.hypot(dx, dz)
      if (distance >= reach) continue
      const [ux, uz] = distance < 1e-9 ? [1, 0] : [dx / distance, dz / distance]
      point = [circle.x + ux * (reach + SKIN), circle.z + uz * (reach + SKIN)]
    }
    if (point === before) break
  }
  return point
}

function isClear(world: CollisionWorld, [x, z]: Vec2, radius: number): boolean {
  const limit = radius - SKIN
  if (world.boundary.length > 2 && (!inRing(x, z, world.boundary) || nearest(x, z, [world.boundary]).distance < limit)) {
    return false
  }
  if (world.polygons.some((polygon) => inSolid(x, z, polygon) || nearest(x, z, polygon).distance < limit)) return false
  return world.circles.every((circle) => Math.hypot(x - circle.x, z - circle.z) >= circle.r + limit)
}

/**
 * Moves in sub-steps shorter than the radius (no tunnelling) and resolves overlaps
 * after each one, which leaves the along-wall part of the motion (sliding).
 * A courtyard is reachable only if the walker can get there without crossing a wall.
 */
export const moveCircle: MoveCircle = (world, from, delta, radius) => {
  const size = Math.max(radius, 0.05)
  const steps = Math.max(1, Math.ceil(Math.hypot(delta[0], delta[1]) / (size * 0.5)))
  const stepX = delta[0] / steps
  const stepZ = delta[1] / steps
  let position: Vec2 = [from[0], from[1]]
  for (let step = 0; step < steps; step += 1) {
    const next = resolve(world, [position[0] + stepX, position[1] + stepZ], size)
    if (isClear(world, next, size)) position = next
    // Wedged in a tight corner: stay put. An invalid start is allowed to move out.
    else if (!isClear(world, position, size)) position = next
  }
  return position
}
