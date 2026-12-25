/** Ground already taken by a landmark, so that scattered planting and furniture stay off it. */
import { clearings, landmarks } from '../../data/landmarks'
import type { Vec2 } from '../../data/campus'
import type { LandmarkStructure } from '../../contracts'
import { localX } from './layout'

/** The concrete apron kept open in front of the main gate. */
const FORECOURT_M = 14

function inside(x: number, z: number, ring: Vec2[]): boolean {
  let found = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) found = !found
  }
  return found
}

function near(x: number, z: number, [ax, az]: Vec2, [bx, bz]: Vec2, reach: number): boolean {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < reach
}

function beside(structure: LandmarkStructure, x: number, z: number, margin: number): boolean {
  const across = localX(structure, [x, z])
  const ahead = (x - structure.x) * Math.sin(structure.heading) - (z - structure.z) * Math.cos(structure.heading)
  const front = structure.kind === 'gate' ? Math.max(margin, FORECOURT_M) : margin
  return (
    Math.abs(across) < structure.widthM / 2 + margin &&
    ahead > -(structure.depthM / 2 + margin) &&
    ahead < structure.depthM / 2 + front
  )
}

/** Open paving and bare ground seen in the video, where nothing is to be scattered. */
export const inClearing = (x: number, z: number) => clearings.some((ring) => inside(x, z, ring))

/** True on a landmark surface, structure or line, or within `margin` metres of one. */
export function onLandmark(x: number, z: number, margin: number): boolean {
  return (
    landmarks.structures.some((structure) => beside(structure, x, z, margin)) ||
    landmarks.surfaces.some(
      ({ polygon }) =>
        inside(x, z, polygon) || polygon.some((point, i) => near(x, z, point, polygon[(i + 1) % polygon.length], margin)),
    ) ||
    landmarks.lines.some(({ points, widthM = 0 }) =>
      points.slice(1).some((point, i) => near(x, z, points[i], point, margin + widthM / 2)),
    )
  )
}
