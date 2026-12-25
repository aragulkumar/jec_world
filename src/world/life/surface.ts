/** Height of what is underfoot: roads, footways and paving sit a little above the ground. */
import { landmarks } from '../../data/landmarks'
import { life } from '../../data/life'
import { ROAD_LAYER_Y } from '../config'

const GROUND_Y = 0.07
/** the landmark surfaces (paving, gravel, turf) as src/world/landmarks lays them */
const PAVING_Y = 0.133

const paved = landmarks.surfaces.map(({ polygon }) => ({
  polygon,
  minX: Math.min(...polygon.map((point) => point[0])),
  maxX: Math.max(...polygon.map((point) => point[0])),
  minZ: Math.min(...polygon.map((point) => point[1])),
  maxZ: Math.max(...polygon.map((point) => point[1])),
}))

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
  for (const { polygon, minX, maxX, minZ, maxZ } of paved) {
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue
    let inside = false
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const [ax, az] = polygon[i]
      const [bx, bz] = polygon[j]
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    if (inside) return PAVING_Y
  }
  return GROUND_Y
}
