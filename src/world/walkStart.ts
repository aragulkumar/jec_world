/** Where "Walk here" puts the student: in front of the selected building, or near the viewed spot. */
import type { CollisionWorld } from '../contracts'
import type { BuildingView, Vec2 } from '../data/campus'
import { moveCircle } from '../data/collision'
import { entranceFrame, ringEdges, wallPoint, type Edge } from './facade'

export interface WalkStart {
  position: Vec2
  /** radians, 0 faces grid north (-Z), positive turns east */
  heading: number
}

/** Room to spare around the start, so the first step is never against a wall or trunk. */
const CLEARANCE_M = 1.2
/** Preferred distances from the facade: far enough to see the building. */
const STAND_OFF_M = [22, 18, 14, 10, 7, 4, 2]
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8]
/** How far behind the student the follow camera sits. */
const BEHIND_M = 8.5

function inRing(x: number, z: number, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Open ground on the campus. Courtyards are excluded: there is no way out of them on foot. */
function isOpen(world: CollisionWorld, [x, z]: Vec2): boolean {
  if (!inRing(x, z, world.boundary) || world.polygons.some((polygon) => inRing(x, z, polygon[0]))) return false
  const [px, pz] = moveCircle(world, [x, z], [0, 0], CLEARANCE_M)
  return Math.hypot(px - x, pz - z) < 1e-6
}

const headingTo = (from: Vec2, to: Vec2) => Math.atan2(to[0] - from[0], from[1] - to[1])

/** `towards` is the horizontal direction from the building to the orbit camera. */
function beside(world: CollisionWorld, building: BuildingView, towards: Vec2): WalkStart | null {
  const length = Math.hypot(...towards) || 1
  const score = (edge: Edge) =>
    edge.length * (1 + 0.8 * Math.max(0, (edge.nx * towards[0] + edge.nz * towards[1]) / length))
  const edges = building.geometry.polygons
    .flatMap((polygon) => ringEdges(polygon[0], false))
    .sort((a, b) => score(b) - score(a))
  const entrance = entranceFrame(building)
  if (entrance) edges.unshift(entrance.edge)

  let fallback: WalkStart | null = null
  for (const edge of edges) {
    for (const along of ALONG) {
      for (const distance of STAND_OFF_M) {
        const position = wallPoint(edge, edge.length * along, distance)
        if (!isOpen(world, position)) continue
        const start = { position, heading: headingTo(position, wallPoint(edge, edge.length * along, 0)) }
        // Best if the camera behind the student is on open ground too.
        if (isOpen(world, wallPoint(edge, edge.length * along, distance + BEHIND_M))) return start
        fallback ??= start
      }
    }
  }
  return fallback
}

function nearTarget(world: CollisionWorld, buildings: BuildingView[], [x, z]: Vec2): WalkStart | null {
  for (let radius = 0; radius <= 150; radius += 3) {
    const steps = radius === 0 ? 1 : 24
    for (let step = 0; step < steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2
      const position: Vec2 = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]
      if (!isOpen(world, position)) continue
      let nearest: Vec2 | null = null
      let best = Infinity
      for (const building of buildings) {
        const distance = Math.hypot(building.geometry.anchor[0] - position[0], building.geometry.anchor[1] - position[1])
        if (distance < best) {
          best = distance
          nearest = building.geometry.anchor
        }
      }
      return { position, heading: nearest ? headingTo(position, nearest) : 0 }
    }
  }
  return null
}

export function walkStart(
  world: CollisionWorld,
  buildings: BuildingView[],
  selected: BuildingView | undefined,
  target: Vec2,
  towards: Vec2,
  spawn: WalkStart,
): WalkStart {
  return (selected && beside(world, selected, towards)) || nearTarget(world, buildings, target) || spawn
}
