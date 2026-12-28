/** What the cameras behind the walker and the vehicle have to get round. */
import type { CampusData, Structure, Vec2 } from '../data/campus'
import { landmarkScreens } from '../data/landmarks'
import { inRing } from '../data/plane'
import { COMPOUND_WALL_M, wallRuns } from './furniture'

export interface Wall {
  ax: number
  az: number
  bx: number
  bz: number
  height: number
}

interface Place {
  x: number
  y: number
  z: number
}

/** Room between the boom and the top or the underside of what it passes. */
const ROOM_M = 0.5
/** The same over a wall behind somebody on foot, so that shoulders are seen as well as the head. */
const ABOVE_M = 0.3
/** The steepest look down to see over a wall. Any steeper, and there would be nothing but ground in the picture. */
const STEEPEST = 0.65

const around = (ring: readonly Vec2[], height: number): Wall[] =>
  ring.map(([ax, az], index) => {
    const [bx, bz] = ring[(index + 1) % ring.length]
    return { ax, az, bx, bz, height }
  })

const screens = landmarkScreens()
/** Roofs that are passed under: the canopy of the main gate. */
const roofs = screens.filter(({ footM }) => footM > 0)

/** Buildings and all landmarks that nobody can be seen through. */
export function wallSegments(buildings: Structure[]): Wall[] {
  return [
    ...buildings.flatMap(({ geometry, heightM }) => geometry.polygons.flat().flatMap((ring) => around(ring, heightM))),
    ...screens.flatMap(({ ring, footM, heightM }) => (footM > 0 ? [] : around(ring, heightM))),
  ]
}

export const compoundWall = (campus: CampusData): Wall[] =>
  wallRuns(campus).flatMap(({ a, b, gate }) => (gate ? [] : [{ ax: a[0], az: a[1], bx: b[0], bz: b[1], height: COMPOUND_WALL_M }]))

/** Where a straight way over the ground meets a wall, as a share of the way: Infinity if it does not. */
function meeting(wall: Wall, { x, z }: Place, dx: number, dz: number): number {
  const ex = wall.bx - wall.ax
  const ez = wall.bz - wall.az
  const denominator = dx * ez - dz * ex
  if (Math.abs(denominator) < 1e-9) return Infinity
  const t = ((wall.ax - x) * ez - (wall.az - z) * ex) / denominator
  const s = ((wall.ax - x) * dz - (wall.az - z) * dx) / denominator
  return t > 0 && s >= 0 && s <= 1 ? t : Infinity
}

/**
 * Fraction (0..1] of the camera boom that is clear of walls. The boom runs from the character's
 * head to the wanted camera position; walls lower than the boom at the crossing are ignored.
 */
export function clearFraction(walls: readonly Wall[], from: Place, to: Place): number {
  let clear = 1
  for (const wall of walls) {
    const t = meeting(wall, from, to.x - from.x, to.z - from.z)
    if (t < clear && from.y + (to.y - from.y) * t < wall.height + ROOM_M) clear = t
  }
  return clear
}

/** The pitch that is wanted, or a higher one where a wall behind somebody would hide them: then they are seen over it. */
export function pitchOver(wanted: number, walls: Wall[], from: Place, yaw: number, boomM: number): number {
  let pitch = wanted
  for (const wall of walls) {
    const t = meeting(wall, from, -Math.sin(yaw) * boomM, Math.cos(yaw) * boomM)
    if (t < 1) pitch = Math.max(pitch, Math.min(STEEPEST, Math.atan2(wall.height + ABOVE_M - from.y, t * boomM)))
  }
  return pitch
}

/** The pitch that is wanted, or a lower one where the boom would come up through a roof: then it passes under it. */
export function pitchUnder(wanted: number, from: Place, yaw: number, boomM: number): number {
  const [flat, rise] = [Math.cos(wanted) * boomM, Math.sin(wanted) * boomM]
  let pitch = wanted
  for (const { ring, footM, heightM } of roofs) {
    const ways = around(ring, heightM).map((wall) => meeting(wall, from, -Math.sin(yaw) * flat, Math.cos(yaw) * flat)).filter((t) => t < 1)
    const below = inRing(from.x, from.z, ring)
    if (!below && !ways.length) continue
    const enter = below ? 0 : Math.min(...ways)
    // The far side of the roof, or the end of the boom if that is still under it.
    const leave = ways.length > (below ? 0 : 1) ? Math.max(...ways) : 1
    if (from.y + rise * leave < footM - ROOM_M || from.y + rise * enter > heightM + ROOM_M) continue
    pitch = Math.min(pitch, Math.asin((footM - ROOM_M - from.y) / boomM))
  }
  return pitch
}
