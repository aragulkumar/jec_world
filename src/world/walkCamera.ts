import type { BuildingView } from '../data/campus'

export interface Wall {
  ax: number
  az: number
  bx: number
  bz: number
  height: number
}

export function wallSegments(buildings: BuildingView[]): Wall[] {
  return buildings.flatMap((building) =>
    building.geometry.polygons.flatMap((polygon) =>
      polygon.flatMap((ring) =>
        ring.map(([ax, az], index) => {
          const [bx, bz] = ring[(index + 1) % ring.length]
          return { ax, az, bx, bz, height: building.heightM }
        }),
      ),
    ),
  )
}

/**
 * Fraction (0..1] of the camera boom that is clear of walls. The boom runs from the character's
 * head to the wanted camera position; walls lower than the boom at the crossing are ignored.
 */
export function clearFraction(
  walls: Wall[],
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
): number {
  const dx = to.x - from.x
  const dz = to.z - from.z
  let clear = 1
  for (const wall of walls) {
    const ex = wall.bx - wall.ax
    const ez = wall.bz - wall.az
    const denominator = dx * ez - dz * ex
    if (Math.abs(denominator) < 1e-9) continue
    const t = ((wall.ax - from.x) * ez - (wall.az - from.z) * ex) / denominator
    const s = ((wall.ax - from.x) * dz - (wall.az - from.z) * dx) / denominator
    if (t > 0 && t < clear && s >= 0 && s <= 1 && from.y + (to.y - from.y) * t < wall.height + 0.5) clear = t
  }
  return clear
}
