/**
 * Points, lines and outlines on the ground plane. Planting, furniture and paving ask these some
 * hundred thousand times at the start, so nothing here makes lists on the way, and roots stand in
 * for Math.hypot, which takes about ten times as long and wraps every number it is given.
 */
import type { Vec2 } from './campus'

/** How long a way of `dx` and `dz` is. */
export const lengthOf = (dx: number, dz: number): number => Math.sqrt(dx * dx + dz * dz)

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

/** An outline with each corner moved inwards, by the same distance from both of its sides. */
export function inset(ring: readonly Vec2[], by: number): Vec2[] {
  const turning = ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)
  const sign = turning >= 0 ? 1 : -1
  const inward = (a: Vec2, b: Vec2): Vec2 => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(-(b[1] - a[1]) / length) * sign, ((b[0] - a[0]) / length) * sign]
  }
  return ring.map((corner, i) => {
    const [p, q] = [inward(ring[(i + ring.length - 1) % ring.length], corner), inward(corner, ring[(i + 1) % ring.length])]
    const reach = by / Math.max(0.35, 1 + p[0] * q[0] + p[1] * q[1])
    return [corner[0] + (p[0] + q[0]) * reach, corner[1] + (p[1] + q[1]) * reach]
  })
}
