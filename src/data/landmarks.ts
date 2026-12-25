/**
 * Landmarks measured from the owner's campus video (docs/VIDEO-SURVEY.md), and the
 * ground they block. Apart from the data itself the imports are type-only, so tests
 * and Node scripts can load this module directly.
 */
import raw from '../../data/landmarks.json' with { type: 'json' }
import type { CollisionWorld, LandmarkFile, LandmarkLine, LandmarkStructure } from '../contracts'
import type { Vec2 } from './campus'

export const landmarks = raw as unknown as LandmarkFile
/** Open paving and bare ground seen in the video: scatter no trees or bushes there. */
export const clearings = raw.clearings as unknown as Vec2[][]
/** The trees in square planters along the plaza (they are also in site-details.json). */
export const planters = raw.planting.planters as unknown as Vec2[]

export type LandmarkSolids = Pick<CollisionWorld, 'polygons' | 'circles'>

/** Thickness of the line kinds that cannot be walked or driven through. */
const WALL_M: Partial<Record<LandmarkLine['kind'], number>> = {
  'net-fence': 0.2,
  'mesh-fence': 0.2,
  'white-wall': 0.35,
  'post-wall': 0.35,
}
const PALM_TRUNK_M = 0.3
/** How far the gate leaves stand open; matches src/world/landmarks/layout.ts. */
const LEAF_OPEN = (75 * Math.PI) / 180

/** World position in a structure's frame: `across` its front, `forward` along its heading. */
function at({ x, z, heading }: LandmarkStructure, across: number, forward: number): Vec2 {
  return [
    x + across * Math.cos(heading) + forward * Math.sin(heading),
    z + across * Math.sin(heading) - forward * Math.cos(heading),
  ]
}

function box(item: LandmarkStructure, a0: number, a1: number, f0: number, f1: number): Vec2[][] {
  return [[at(item, a0, f0), at(item, a1, f0), at(item, a1, f1), at(item, a0, f1)]]
}

/** The corners of a structure's rectangle on the ground. */
export function footprint(item: LandmarkStructure): Vec2[] {
  return box(item, -item.widthM / 2, item.widthM / 2, -item.depthM / 2, item.depthM / 2)[0]
}

/** A wall segment as a thin rectangle, a little long at both ends so that corners close. */
function thick([ax, az]: Vec2, [bx, bz]: Vec2, width: number): Vec2[][] {
  const length = Math.hypot(bx - ax, bz - az) || 1
  const ux = ((bx - ax) / length) * (width / 2)
  const uz = ((bz - az) / length) * (width / 2)
  return [
    [
      [ax - ux - uz, az - uz + ux],
      [bx + ux - uz, bz + uz + ux],
      [bx + ux + uz, bz + uz - ux],
      [ax - ux + uz, az - uz - ux],
    ],
  ]
}

/** The gate's pillars and its open iron leaves; both drive-through openings stay free. */
function gateSolids(gate: LandmarkStructure): Vec2[][][] {
  const half = gate.widthM / 2
  const front = gate.depthM / 2
  const opening = gate.openingM ?? half / 2
  const centres = (gate.openings ?? [])
    .map(([x, z]) => (x - gate.x) * Math.cos(gate.heading) + (z - gate.z) * Math.sin(gate.heading))
    .sort((a, b) => a - b)
  const edges = [-half, ...centres.flatMap((centre) => [centre - opening / 2, centre + opening / 2]), half]
  const polygons: Vec2[][][] = []
  for (let i = 0; i < edges.length; i += 2) polygons.push(box(gate, edges[i], edges[i + 1], -front, front))
  const length = opening / 2 - 0.18
  for (const centre of centres) {
    for (const side of [1, -1]) {
      const across = centre - side * (opening / 2 - 0.14)
      const hinge = at(gate, across, front - 0.45)
      const tip = at(gate, across + side * Math.cos(LEAF_OPEN) * length, front - 0.45 - Math.sin(LEAF_OPEN) * length)
      polygons.push(thick(hinge, tip, 0.24))
    }
  }
  return polygons
}

/** Palm positions down a median, evenly spaced and centred, so drawing and collision can share them. */
export function medianPalms({ points, spacingM = 6 }: Pick<LandmarkLine, 'points' | 'spacingM'>): Vec2[] {
  const lengths = points.slice(1).map((point, i) => Math.hypot(point[0] - points[i][0], point[1] - points[i][1]))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const count = Math.max(1, Math.floor(total / spacingM))
  const first = (total - (count - 1) * spacingM) / 2
  return Array.from({ length: count }, (_, index) => {
    let along = first + index * spacingM
    let i = 0
    while (i < lengths.length - 1 && along > lengths[i]) along -= lengths[i++]
    const t = lengths[i] > 0 ? along / lengths[i] : 0
    const [ax, az] = points[i]
    const [bx, bz] = points[i + 1]
    return [ax + (bx - ax) * t, az + (bz - az) * t]
  })
}

/**
 * Everything among the landmarks that a CollisionWorld must stop at: gate pillars and
 * leaves, buildings-like structures, flag poles, fences, walls and median palms.
 * Turf, paths and other surfaces stay open.
 */
export function landmarkSolids(file: LandmarkFile = landmarks): LandmarkSolids {
  const polygons: Vec2[][][] = []
  const circles: LandmarkSolids['circles'] = []
  for (const item of file.structures) {
    if (item.kind === 'gate') polygons.push(...gateSolids(item))
    else if (item.kind === 'flagpole') circles.push({ x: item.x, z: item.z, r: item.widthM / 2 + 0.1 })
    else polygons.push([footprint(item)])
  }
  for (const line of file.lines) {
    if (line.kind === 'palm-median') circles.push(...medianPalms(line).map(([x, z]) => ({ x, z, r: PALM_TRUNK_M })))
    const width = WALL_M[line.kind]
    if (width) for (let i = 1; i < line.points.length; i += 1) polygons.push(thick(line.points[i - 1], line.points[i], width))
  }
  return { polygons, circles }
}
