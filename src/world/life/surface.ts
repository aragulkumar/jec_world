/** Height of what is underfoot: roads and footways sit a little above the ground around them. */
import { life } from '../../data/life'
import { ROAD_LAYER_Y } from '../config'

const GROUND_Y = 0.07

const strips = life.edges.flatMap((edge) =>
  edge.points.slice(1).map(([bx, bz], index) => {
    const [ax, az] = edge.points[index]
    return {
      ax,
      az,
      dx: bx - ax,
      dz: bz - az,
      half: edge.widthM / 2,
      y: edge.use === 'vehicle' ? ROAD_LAYER_Y.service : ROAD_LAYER_Y.footway,
    }
  }),
)

export function surfaceY(x: number, z: number): number {
  for (const { ax, az, dx, dz, half, y } of strips) {
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const gapX = x - ax - dx * t
    const gapZ = z - az - dz * t
    if (gapX * gapX + gapZ * gapZ <= half * half) return y
  }
  return GROUND_Y
}
