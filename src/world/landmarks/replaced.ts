/** Mapped ground that a landmark draws itself, so the map layers leave it out. */
import type { CampusData, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { carriageways } from './avenue'

const inside = ([x, z]: Vec2, ring: Vec2[]) => {
  let found = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) found = !found
  }
  return found
}

/** Cricket grounds replace the lawns and paths mapped there. */
const CRICKET = landmarks.surfaces.filter((surface) => surface.kind === 'cricket').map((surface) => surface.polygon)
/** The avenue's concrete replaces the asphalt ribbons of the roads running along it. */
const PAVED = carriageways()

/** Within `reach` metres of a ring's outline. */
const beside = ([x, z]: Vec2, ring: Vec2[], reach: number) =>
  ring.some(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < reach
  })

export const isCricketGround = (point: Vec2) => CRICKET.some((ring) => inside(point, ring))

/** The stretches of a road that are still drawn as a road, to within half a metre. */
export function remaining(points: Vec2[]): Vec2[][] {
  // A path mapped along the edge of a cricket ground goes with it.
  const covered = (point: Vec2) =>
    CRICKET.some((ring) => inside(point, ring) || beside(point, ring, 1.5)) || PAVED.some((ring) => inside(point, ring))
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

/** The mapped roads without the replaced stretches, for kerbs and markings. */
export function drawnRoads(campus: CampusData): CampusData {
  return {
    ...campus,
    roads: campus.roads.flatMap((road) => remaining(road.points).map((points, i) => ({ ...road, id: i ? `${road.id}:${i}` : road.id, points }))),
  }
}
