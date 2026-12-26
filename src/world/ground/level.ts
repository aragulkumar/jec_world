/** Height of what is underfoot. Roads, paving and turf are drawn a little above the open ground, each at its own level. */
import { buildBuildingViews, campus, unnumberedStructures, type Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { AREA_LAYER_Y, ROAD_LAYER_Y, ROAD_WIDTH_M } from '../config'
import { inRing } from '../furniture'
import { forecourtRing, isUnderCricket, PAVED, plazaApron, roadStretches, walkPaving } from '../landmarks/replaced'
import { surfaceLevel } from '../landmarks/sports'
import { FORECOURT_Y, forecourtTiles } from './forecourt'

/** Concrete roads, and the sandy tracks just under them, count as road; everything lower does not. */
export const ROAD_Y = ROAD_LAYER_Y.service - 0.008
/** How far forecourt and avenue lie above the roads that run into them. */
export const FORECOURT_ROAD_Y = ROAD_LAYER_Y.service + 0.002
export const AVENUE_Y = ROAD_LAYER_Y.service + 0.004
export const APRON_Y = AREA_LAYER_Y.park - 0.02

interface Layer {
  y: number
  holds: (x: number, z: number) => boolean
  box: [minX: number, maxX: number, minZ: number, maxZ: number]
}

const CELL_M = 8
const keyOf = (x: number, z: number) => Math.floor(x / CELL_M) * 4096 + Math.floor(z / CELL_M)

const boxOf = (points: Vec2[], more: number): Layer['box'] => {
  const xs = points.map((point) => point[0])
  const zs = points.map((point) => point[1])
  return [Math.min(...xs) - more, Math.max(...xs) + more, Math.min(...zs) - more, Math.max(...zs) + more]
}

const area = (ring: Vec2[], y: number): Layer => ({ y, holds: (x, z) => inRing(x, z, ring), box: boxOf(ring, 0) })

const strip = ([ax, az]: Vec2, [bx, bz]: Vec2, width: number, y: number): Layer => {
  const [dx, dz] = [bx - ax, bz - az]
  const long2 = dx * dx + dz * dz || 1
  return {
    y,
    holds: (x, z) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / long2))
      return Math.hypot(x - ax - dx * t, z - az - dz * t) <= width / 2
    },
    box: boxOf([[ax, az], [bx, bz]], width / 2),
  }
}

/** Everything flat that is drawn, sorted into squares of ground with the highest first. */
function lay(): Map<number, Layer[]> {
  const stretches = roadStretches(campus)
  const roads = { concrete: ROAD_LAYER_Y.service, sand: ROAD_Y, footway: ROAD_LAYER_Y.footway }
  const layers = [
    ...campus.areas.flatMap(({ kind, polygons }) => polygons.filter(([ring]) => !isUnderCricket(ring)).map(([ring]) => area(ring, AREA_LAYER_Y[kind]))),
    ...stretches.flatMap(({ surface, points }) =>
      surface === 'walk'
        ? [area(walkPaving(points), AREA_LAYER_Y.park)]
        : points.slice(1).map((end, i) => strip(points[i], end, surface === 'footway' ? ROAD_WIDTH_M.footway : ROAD_WIDTH_M.service, roads[surface])),
    ),
    ...plazaApron(campus).map((ring) => area(ring, APRON_Y)),
    area(forecourtRing(campus), FORECOURT_ROAD_Y),
    ...PAVED.map((ring) => area(ring, AVENUE_Y)),
    ...landmarks.surfaces.map((surface) => area(surface.polygon, surfaceLevel(surface))),
    ...forecourtTiles(campus, [...buildBuildingViews(), ...unnumberedStructures]).map((ring) => area(ring, FORECOURT_Y)),
  ]
  const cells = new Map<number, Layer[]>()
  for (const layer of layers.sort((a, b) => b.y - a.y)) {
    const [minX, maxX, minZ, maxZ] = layer.box
    for (let x = Math.floor(minX / CELL_M); x <= Math.floor(maxX / CELL_M); x += 1) {
      for (let z = Math.floor(minZ / CELL_M); z <= Math.floor(maxZ / CELL_M); z += 1) {
        const key = keyOf(x * CELL_M, z * CELL_M)
        const cell = cells.get(key)
        if (cell) cell.push(layer)
        else cells.set(key, [layer])
      }
    }
  }
  return cells
}

let cells: Map<number, Layer[]> | null = null

/** Height of the ground, road or paving at a place on the campus, metres. */
export function groundLevel(x: number, z: number): number {
  cells ??= lay()
  for (const layer of cells.get(keyOf(x, z)) ?? []) if (layer.holds(x, z)) return layer.y
  return 0
}
