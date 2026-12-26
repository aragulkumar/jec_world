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
/** Lines along which a hedge grows. */
export const hedges = raw.planting.hedges as unknown as Vec2[][]

export type LandmarkSolids = Pick<CollisionWorld, 'polygons' | 'circles'>

/** Thickness of the line kinds that cannot be walked or driven through. */
const WALL_M: Partial<Record<LandmarkLine['kind'], number>> = {
  'net-fence': 0.2,
  'mesh-fence': 0.2,
  'white-wall': 0.35,
  'post-wall': 0.35,
  'green-wall': 0.4,
  'bar-fence': 0.25,
}
const PALM_TRUNK_M = 0.3
/** The hedge screen and its kerb south of the avenue (avenue.ts draws them round planting.hedges). */
const HEDGE_M = 1.9
const MAST_M = 0.25
const DEGREE = Math.PI / 180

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

/** One iron leaf of the main gate. */
export interface GateLeaf {
  hinge: Vec2
  /** unit vectors from the hinge to the free edge while the leaf is shut, and towards the campus */
  shut: Vec2
  inward: Vec2
  lengthM: number
  /** radians from shut, inwards positive: as the leaf stands most of the time, and for whoever comes */
  rest: number
  open: number
  /** the middle of its opening */
  opening: Vec2
}

/** The way from the hinge of a leaf to its free edge when it is turned this far. */
export const leafWay = ({ shut, inward }: GateLeaf, turn: number): Vec2 => [
  shut[0] * Math.cos(turn) + inward[0] * Math.sin(turn),
  shut[1] * Math.cos(turn) + inward[1] * Math.sin(turn),
]

/** Middles of the gate's openings, measured across its front from north to south. */
const gateOpenings = (gate: LandmarkStructure) =>
  (gate.openings ?? [])
    .map(([x, z]) => (x - gate.x) * Math.cos(gate.heading) + (z - gate.z) * Math.sin(gate.heading))
    .sort((a, b) => a - b)

/**
 * The leaves as the street pictures show them: three shut, and the northernmost standing open towards
 * the road. For a vehicle or somebody on foot the shut ones swing in, far enough for a bus.
 */
export function gateLeaves(gate: LandmarkStructure): GateLeaf[] {
  const opening = gate.openingM ?? gate.widthM / 4
  const inward: Vec2 = [-Math.sin(gate.heading), Math.cos(gate.heading)]
  return gateOpenings(gate).flatMap((centre, index) =>
    [1, -1].map((side): GateLeaf => {
      const ajar = index === 0 && side === 1
      return {
        hinge: at(gate, centre - side * (opening / 2 - 0.14), gate.depthM / 2 - 0.45),
        shut: [side * Math.cos(gate.heading), side * Math.sin(gate.heading)],
        inward,
        lengthM: opening / 2 - 0.18,
        rest: ajar ? -62 * DEGREE : 0,
        open: (ajar ? -88 : 75) * DEGREE,
        opening: at(gate, centre, 0),
      }
    }),
  )
}

function gatePiers(gate: LandmarkStructure): Vec2[][][] {
  const half = gate.widthM / 2
  const front = gate.depthM / 2
  const opening = gate.openingM ?? half / 2
  const edges = [-half, ...gateOpenings(gate).flatMap((centre) => [centre - opening / 2, centre + opening / 2]), half]
  const piers: Vec2[][][] = []
  for (let i = 0; i < edges.length; i += 2) piers.push(box(gate, edges[i], edges[i + 1], -front, front))
  return piers
}

/** The gate's pillars, and its leaves as they stand for whoever comes: both openings stay free. */
function gateSolids(gate: LandmarkStructure): Vec2[][][] {
  const polygons = gatePiers(gate)
  for (const leaf of gateLeaves(gate)) {
    const [dx, dz] = leafWay(leaf, leaf.open)
    polygons.push(thick(leaf.hinge, [leaf.hinge[0] + dx * leaf.lengthM, leaf.hinge[1] + dz * leaf.lengthM], 0.24))
  }
  return polygons
}

/** Bays of the vaulted shelter, front to back, and where the tubes of its arches stand. */
export const SHELTER_BAYS = 4
export const shelterFeet = (item: LandmarkStructure): Vec2[] =>
  Array.from({ length: SHELTER_BAYS + 1 }, (_, index) => item.depthM * (0.5 - index / SHELTER_BAYS)).flatMap((along) =>
    [-1, 1].map((side) => at(item, (side * item.widthM) / 2, along)),
  )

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
 * The practice lanes in the south-west corner of the courtyard ground and the floodlight mast near
 * each of its corners, where courtyard.ts draws them: the same frame as `plot` in ground-frame.ts.
 */
export function courtyardFittings(file: LandmarkFile = landmarks): { nets: [Vec2, Vec2][]; masts: Vec2[] } {
  const ring = file.surfaces.find((surface) => surface.id === 'courtyard-cricket')?.polygon
  if (!ring || ring.length !== 4) return { nets: [], masts: [] }
  const centre: Vec2 = [ring.reduce((sum, p) => sum + p[0], 0) / 4, ring.reduce((sum, p) => sum + p[1], 0) / 4]
  const side = (a: number, b: number): Vec2 => [ring[b][0] - ring[a][0], ring[b][1] - ring[a][1]]
  const [first, second] = [
    [side(0, 1), side(3, 2)],
    [side(1, 2), side(0, 3)],
  ].map(([p, q]) => ({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2 }))
  const firstRunsEast = Math.abs(first.x) * Math.hypot(second.x, second.z) > Math.abs(second.x) * Math.hypot(first.x, first.z)
  const [along, across] = firstRunsEast ? [first, second] : [second, first]
  const wide = Math.hypot(along.x, along.z)
  const tall = Math.hypot(across.x, across.z)
  const flip = along.x < 0 ? -1 : 1
  const [ux, uz] = [(along.x / wide) * flip, (along.z / wide) * flip]
  const spot = (east: number, north: number): Vec2 => [centre[0] + ux * east + uz * north, centre[1] + uz * east - ux * north]

  const [west, south, width, length] = [-wide / 2 + 3.5, -tall / 2 + 3.5, 3.4, 17]
  const nets = [0, 1, 2, 3, 4].map((lane): [Vec2, Vec2] => [spot(west + lane * width, south), spot(west + lane * width, south + length)])
  nets.push([spot(west, south), spot(west + width * 4, south)])
  const masts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([ex, ny]) => spot(ex * (wide / 2 - 2.5), ny * (tall / 2 - 2.5)))
  return { nets, masts }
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
    else if (item.kind === 'shelter') circles.push(...shelterFeet(item).map(([x, z]) => ({ x, z, r: 0.12 })))
    else if (item.kind === 'post') circles.push({ x: item.x, z: item.z, r: item.widthM / 2 })
    else if (item.kind === 'flagpole') circles.push({ x: item.x, z: item.z, r: item.widthM / 2 + 0.1 })
    else polygons.push([footprint(item)])
  }
  for (const line of file.lines) {
    if (line.kind === 'palm-median') circles.push(...medianPalms(line).map(([x, z]) => ({ x, z, r: PALM_TRUNK_M })))
    const width = WALL_M[line.kind]
    if (width) for (let i = 1; i < line.points.length; i += 1) polygons.push(thick(line.points[i - 1], line.points[i], width))
  }
  const hedges = (file as unknown as { planting?: { hedges?: Vec2[][] } }).planting?.hedges ?? []
  for (const hedge of hedges) for (let i = 1; i < hedge.length; i += 1) polygons.push(thick(hedge[i - 1], hedge[i], HEDGE_M))
  const { nets, masts } = courtyardFittings(file)
  for (const [a, b] of nets) polygons.push(thick(a, b, WALL_M['mesh-fence'] as number))
  circles.push(...masts.map(([x, z]) => ({ x, z, r: MAST_M })))
  return { polygons, circles }
}

/** Something that hides whoever is behind it: its outline, and from what height to what height it does. */
export interface Screen {
  ring: Vec2[]
  footM: number
  heightM: number
}

/** All screens among the landmarks. Nets, bars, columns and low things are none. */
export function landmarkScreens(file: LandmarkFile = landmarks): Screen[] {
  const screens: Screen[] = []
  for (const item of file.structures) {
    const { kind, heightM, widthM, depthM, clearM = heightM } = item
    const add = (ring: Vec2[], footM = 0) => screens.push({ ring, footM, heightM })
    if (kind === 'gate') {
      for (const [ring] of gatePiers(item)) add(ring)
      // The canopy, which reaches out on all sides.
      add(box(item, -widthM / 2 - 1.6, widthM / 2 + 1.6, -depthM / 2 - 0.7, depthM / 2 + 0.7)[0], clearM)
    } else if (kind === 'shelter') {
      // Its roof comes down on both sides, to a head's height a little inside of its feet. The ends are open.
      for (const side of [-0.42, 0.42]) add([at(item, side * widthM, -depthM / 2), at(item, side * widthM, depthM / 2)])
    } else if (kind === 'board' || kind === 'obelisk' || kind === 'shed') add(footprint(item))
  }
  for (const { kind, points, heightM } of file.lines) {
    if (kind !== 'white-wall' && kind !== 'green-wall') continue
    for (let i = 1; i < points.length; i += 1) screens.push({ ring: thick(points[i - 1], points[i], WALL_M[kind] as number)[0], footM: 0, heightM })
  }
  return screens
}
