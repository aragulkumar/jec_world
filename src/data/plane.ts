/**
 * Points, lines and outlines on the ground plane. Planting, furniture and paving ask these some
 * hundred thousand times at the start, so nothing here makes lists on the way, and roots stand in
 * for Math.hypot, which takes about ten times as long.
 */
import type { Vec2 } from './campus'

/** Whether a point lies inside an outline. */
export function inRing(x: number, z: number, ring: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const zi = ring[i][1]
    const zj = ring[j][1]
    if (zi > z !== zj > z && x < ((ring[j][0] - ring[i][0]) * (z - zi)) / (zj - zi) + ring[i][0]) inside = !inside
  }
  return inside
}

/** Metres from a point to the line between two others. */
export function segmentDistance(x: number, z: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  const offX = x - a[0] - dx * t
  const offZ = z - a[1] - dz * t
  return Math.sqrt(offX * offX + offZ * offZ)
}

/** Metres from a point to an outline, whether inside or outside it. */
export function ringDistance(x: number, z: number, ring: readonly Vec2[]): number {
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) best = Math.min(best, segmentDistance(x, z, ring[j], ring[i]))
  return best
}

/** Whether a point lies within `reach` metres of a line, or of an outline if it is `closed`. */
export function nearLine(x: number, z: number, points: readonly Vec2[], reach: number, closed = false): boolean {
  for (let i = 1; i < points.length; i += 1) if (segmentDistance(x, z, points[i - 1], points[i]) < reach) return true
  return closed && points.length > 1 && segmentDistance(x, z, points[points.length - 1], points[0]) < reach
}
