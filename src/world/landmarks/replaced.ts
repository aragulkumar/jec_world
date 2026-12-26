/**
 * What the video shows in place of the mapped ground: which roads are concrete and which are dusty
 * tracks, where a landmark draws its own surface, and what is not drawn at all.
 */
import type { CampusData, Vec2 } from '../../data/campus'
import { clearings, landmarks } from '../../data/landmarks'
import { carriageways } from './avenue'
import { forecourtCorners } from './layout'

export type RoadSurface = 'concrete' | 'sand' | 'walk' | 'footway'

export interface RoadStretch {
  surface: RoadSurface
  points: Vec2[]
}

/** The tracks round the sports grounds and the University Building are sandy (k_024.6, k_033.2). */
const SANDY = new Set(['way/1067904853', 'way/1067904857', 'way/1067904858', 'way/1067904859', 'way/1067904860'])
/** Where this mapped road passes between the two halves of the plaza it is a paved walk. */
const PLAZA_CROSSING = 'way/1067904856'

const inside = ([x, z]: Vec2, ring: Vec2[]) => {
  let found = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) found = !found
  }
  return found
}

/** Metres from a point to the outline of a ring. */
export const ringDistance = ([x, z]: Vec2, ring: Vec2[]) =>
  Math.min(
    ...ring.map(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length]
      const [dx, dz] = [bx - ax, bz - az]
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(x - ax - dx * t, z - az - dz * t)
    }),
  )

/** Cricket grounds replace the lawns mapped there, and the paths listed as replaced. */
const CRICKET = landmarks.surfaces.filter((surface) => surface.kind === 'cricket').map((surface) => surface.polygon)
const REPLACED_PATHS = new Set((landmarks as unknown as { life?: { replacedFootways?: string[] } }).life?.replacedFootways)
/** The avenue's own carriageways, drawn in place of the roads mapped along it. */
export const PAVED = carriageways()

/** A mapped lawn or other area that a cricket ground covers. */
export const isUnderCricket = (ring: Vec2[]) => {
  const centre: Vec2 = [ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]
  return CRICKET.some((ground) => inside(centre, ground))
}

/** The stretches of a polyline outside the avenue's concrete, to within half a metre. */
export function outsideAvenue(points: Vec2[]): Vec2[][] {
  const covered = (point: Vec2) => PAVED.some((ring) => inside(point, ring))
  const runs: Vec2[][] = []
  let run: Vec2[] = []
  const close = () => {
    if (run.length > 1) runs.push(run)
    run = []
  }
  points.slice(1).forEach((end, index) => {
    const start = points[index]
    const steps = Math.max(1, Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / 0.5))
    const at = (step: number): Vec2 => [
      start[0] + ((end[0] - start[0]) * step) / steps,
      start[1] + ((end[1] - start[1]) * step) / steps,
    ]
    for (let step = index ? 1 : 0; step <= steps; step += 1) {
      const point = at(step)
      if (covered(point)) close()
      // Only the mapped corners are kept, and the two points where a road enters or leaves.
      else if (step === 0 || step === steps || !run.length || covered(at(step + 1))) run.push(point)
    }
  })
  close()
  return runs
}

/** The mapped roads and paths, each as what it really is; also what the maps show. */
export function roadStretches(campus: CampusData): RoadStretch[] {
  const halves = campus.areas.filter((area) => area.kind === 'park').flatMap((area) => area.polygons.map((polygon) => polygon[0]))
  const betweenHalves = (a: Vec2, b: Vec2) =>
    halves.length > 1 && halves.every((ring) => ringDistance([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ring) < 10)

  return campus.roads.flatMap((road): RoadStretch[] => {
    if (REPLACED_PATHS.has(road.id)) return []
    if (road.kind !== 'service') return [{ surface: 'footway', points: road.points }]
    const surface: RoadSurface = SANDY.has(road.id) ? 'sand' : 'concrete'
    if (road.id !== PLAZA_CROSSING) return [{ surface, points: road.points }]
    return road.points.slice(1).map((end, i): RoadStretch => {
      const start = road.points[i]
      return { surface: betweenHalves(start, end) ? 'walk' : surface, points: [start, end] }
    })
  })
}

/** The plaza paving carried across the walk between its two halves; hidden under them elsewhere. */
export function walkPaving([a, b]: Vec2[]): Vec2[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * 7, ((b[0] - a[0]) / length) * 7]
  return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]
}

/**
 * A four-cornered piece of ground pushed out a little on every side, so that it overlaps its
 * neighbours of the same colour and nothing shows between them.
 */
export function grown(ring: Vec2[], by: number): Vec2[] {
  const centre: Vec2 = [ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]
  return ring.map((corner, i) => {
    let [x, z] = corner
    // Both edges that meet at this corner move outwards along their normals.
    for (const other of [ring[(i + 1) % ring.length], ring[(i + ring.length - 1) % ring.length]]) {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1
      let [nx, nz] = [-(other[1] - corner[1]) / length, (other[0] - corner[0]) / length]
      if (nx * (corner[0] - centre[0]) + nz * (corner[1] - centre[1]) < 0) [nx, nz] = [-nx, -nz]
      x += nx * by
      z += nz * by
    }
    return [x, z]
  })
}

/** The video's open ground around the plaza is paved right up to the buildings. */
export function plazaApron(campus: CampusData): Vec2[][] {
  const parks = campus.areas.filter((area) => area.kind === 'park').flatMap((area) => area.polygons.map((polygon) => polygon[0]))
  // Out to the middle of the roads beside it, which run a little off its edges.
  return clearings.filter((clearing) => parks.some((park) => inside(park[0], clearing))).map((clearing) => grown(clearing, 1))
}

/** The part of a ring inside a convex window (Sutherland-Hodgman). */
function clipTo(ring: Vec2[], window: Vec2[]): Vec2[] {
  const centre: Vec2 = [window.reduce((sum, p) => sum + p[0], 0) / window.length, window.reduce((sum, p) => sum + p[1], 0) / window.length]
  return window.reduce((subject, a, i) => {
    const b = window[(i + 1) % window.length]
    const sideOf = ([x, z]: Vec2) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])
    const sign = Math.sign(sideOf(centre))
    return subject.flatMap((p, j): Vec2[] => {
      const q = subject[(j + 1) % subject.length]
      const [sp, sq] = [sideOf(p) * sign, sideOf(q) * sign]
      const kept: Vec2[] = sp >= 0 ? [p] : []
      if (sp >= 0 !== sq >= 0) kept.push([p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)])
      return kept
    })
  }, ring)
}

/** The open concrete round the main gate, as far as the campus boundary. */
export function forecourtRing(campus: CampusData): Vec2[] {
  const gate = landmarks.structures.find((item) => item.kind === 'gate')
  return gate ? clipTo(campus.boundary, forecourtCorners(gate)) : []
}
