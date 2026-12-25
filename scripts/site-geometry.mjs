/** Small planar helpers shared by the site-details generator, validator and tests. */
import { facingEdge, wallPoint } from '../src/world/buildings/frames.ts'
export function pointInRing([x, z], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function inMultiPolygon(point, polygons) {
  return polygons.some((rings) => pointInRing(point, rings[0]) && !rings.slice(1).some((hole) => pointInRing(point, hole)))
}

export function segmentDistance([px, pz], [ax, az], [bx, bz]) {
  const dx = bx - ax
  const dz = bz - az
  const length2 = dx * dx + dz * dz
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / length2))
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

export function ringDistance(point, ring) {
  let best = Infinity
  for (let i = 0; i < ring.length; i += 1) best = Math.min(best, segmentDistance(point, ring[i], ring[(i + 1) % ring.length]))
  return best
}

export function lineDistance(point, points) {
  let best = Infinity
  for (let i = 1; i < points.length; i += 1) best = Math.min(best, segmentDistance(point, points[i - 1], points[i]))
  return best
}

export function signedArea(ring) {
  let sum = 0
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    sum += ax * bz - bx * az
  }
  return sum / 2
}

const COMPASS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }

/** Longest outer wall facing a compass direction, with its midpoint and outward normal. */
export function facingWall(polygons, facing) {
  const ring = polygons[0][0]
  const turn = signedArea(ring) > 0 ? 1 : -1
  const [fx, fz] = COMPASS[facing]
  let best = null
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    const length = Math.hypot(bx - ax, bz - az)
    if (length === 0) continue
    const normal = [(turn * (bz - az)) / length, (-turn * (bx - ax)) / length]
    if (normal[0] * fx + normal[1] * fz < 0.7) continue
    if (!best || length > best.length) best = { length, normal, mid: [(ax + bx) / 2, (az + bz) / 2] }
  }
  return best
}

/** Every building drawn on the campus: the numbered ones and the glass building without a number. */
export const footprints = (campus) => [...campus.buildings, ...campus.unnumberedBuildings]

/** Metres from a placed object's centre to anything it must not touch. */
export const CLEARANCE = {
  tree: { building: 3, road: 1.5, area: 1.5, boundary: 1.5 },
  lamp: { building: 1, road: 0.5, area: 0.8, boundary: 0.8 },
  shrub: { building: 1, road: 0.6, area: 0.6, boundary: 0.6 },
  spawn: { building: 2, road: null, area: 0.5, boundary: 2 },
}

/** Returns why a point is not allowed, or null when it is clear. `road: null` permits roads. */
export function obstruction(campus, roadWidth, wetlands, point, clearance) {
  if (!pointInRing(point, campus.boundary) || ringDistance(point, campus.boundary) < clearance.boundary) return 'boundary'
  for (const building of footprints(campus)) {
    if (inMultiPolygon(point, building.polygons)) return `building ${building.id}`
    if (building.polygons.some((rings) => rings.some((ring) => ringDistance(point, ring) < clearance.building))) {
      return `building ${building.id}`
    }
  }
  if (clearance.road !== null) {
    for (const line of [...campus.roads, ...campus.trackLines]) {
      if (lineDistance(point, line.points) < roadWidth(line.kind) / 2 + clearance.road) return `road ${line.id}`
    }
  }
  for (const area of [...campus.areas.filter((item) => item.kind === 'track'), ...wetlands]) {
    if (inMultiPolygon(point, area.polygons)) return `area ${area.id}`
    if (area.polygons.some((rings) => rings.some((ring) => ringDistance(point, ring) < clearance.area))) return `area ${area.id}`
  }
  return null
}

/** Open ground kept in front of each portico, metres. The University Building's matches its paved lawn. */
export const FORECOURT = { width: 35, depth: 32 }
export const FORECOURTS = { 'relation/14231039': { width: 48, depth: 47 } }

export function porticoForecourts(campus, appearance) {
  return Object.entries(appearance.buildings).flatMap(([id, item]) => {
    if (!item.portico) return []
    const building = campus.buildings.find((entry) => entry.id === id)
    const wall = building && facingWall(building.polygons, item.portico.facing)
    if (!wall) throw new Error(`No ${item.portico.facing} wall for portico on ${id}`)
    return [{ id, ...wall, ...(FORECOURTS[id] ?? FORECOURT) }]
  })
}

/** True inside the rectangle that starts at the wall and extends outwards from its midpoint. */
export function inForecourt([x, z], { mid, normal, width, depth }) {
  const dx = x - mid[0]
  const dz = z - mid[1]
  const forward = dx * normal[0] + dz * normal[1]
  const side = Math.abs(dx * normal[1] - dz * normal[0])
  return forward > -1 && forward <= depth && side <= width / 2
}

/**
 * The floor of each arcade porch in data/appearance.json, as inForecourt reads it: from the wall out
 * to the columns. Nothing is to be planted, lit or parked there.
 */
export function porchAreas(campus, appearance) {
  return Object.entries(appearance.buildings).flatMap(([id, item]) => {
    const porch = item.arcade?.porch
    if (!porch) return []
    const building = campus.buildings.find((entry) => entry.id === id)
    // The same wall the drawing hangs the porch on.
    const wall = building && facingEdge(building.polygons, item.arcade.front)
    if (!wall) throw new Error(`No ${item.arcade.front} wall for the porch of ${id}`)
    const bays = item.arcade.runs.reduce((sum, run) => sum + run.bays, 0)
    const mid = wallPoint(wall, wall.length / 2, 0)
    return [{ id, mid, normal: [wall.nx, wall.nz], width: (porch.bays * wall.length) / bays, depth: porch.depthM }]
  })
}
