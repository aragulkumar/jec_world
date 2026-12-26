/**
 * Every flat piece of made ground on the campus: roads, paving, sports surfaces. One list for what is
 * drawn, for the height of the ground under feet and wheels, for the edges that need a side and a
 * bank of soil, and for the plan picture that the wear of the ground is read from.
 */
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { life } from '../../data/life'
import { inRing } from '../../data/plane'
import { VEHICLE_SPECS } from '../../sim/vehicle'
import { AREA_LAYER_Y, COLORS, ROAD_LAYER_Y, ROAD_WIDTH_M, TRACK_LINE_LAYER_Y, TRACK_LINE_WIDTH_M } from '../config'
import { avenueDrain, avenueMouth } from '../landmarks/avenue'
import { forecourt, isUnderCricket, PAVED, plazaApron, roadStretches, walkPaving } from '../landmarks/replaced'
import { surfaceLevel } from '../landmarks/sports'
import type { Finish } from '../materials/kinds'
import { FORECOURT_SLAB_M, forecourtRows } from './forecourt'
import { openEdges, type Edge, type Piece } from './outline'
import { roadPieces, type RoadLine } from './roads'

/** How slabs lie on a piece: the way their rows run, a corner where four meet, and their length and width in metres. */
export interface Slabs {
  along: Vec2
  from: Vec2
  bay: Vec2
}

export interface Pad extends Piece {
  look: Finish
  slabs?: Slabs
  /** place of each corner in the pattern, for pieces that do not lie on one even grid */
  laid?: Vec2[]
  /** traffic counts whatever stands here as on the road */
  road?: boolean
  /** drawn along with the landmarks, or with the paving it is part of */
  elsewhere?: boolean
}

export interface Ground {
  pads: Pad[]
  /** sandy tracks and yards, part of the open ground: only their outline is known */
  sandy: Vec2[][]
  /** sandy pieces that count as road */
  tracks: Vec2[][]
  /** where made ground ends above something lower */
  edges: Edge[]
  /** where sandy ground ends */
  sandyEdges: Edge[]
}

/** The apron round the plaza lies just under the roads that run up to it, wide paving just above those that run into it. */
const ROAD_Y = ROAD_LAYER_Y.service
export const TOP = { apron: ROAD_Y - 0.014, road: ROAD_Y, mouth: ROAD_Y + 0.005, forecourt: ROAD_Y + 0.01, avenue: ROAD_Y + 0.014, drain: ROAD_Y + 0.02 }

const CONCRETE: Finish = { color: COLORS.concrete, surface: 'concrete', wear: 0.5 }
const PAVING: Finish = { color: COLORS.park, surface: 'paving', wear: 0.4 }
const DRAIN: Finish = { color: COLORS.concrete, surface: 'drain', wear: 0.6 }
const GRAVEL: Finish = { color: COLORS.stoneDust, surface: 'gravel' }

/** Length of a bay of concrete between two joints, and of a slab of the plaza. */
const BAY_M = 4.5
const PAVING_M = 1.2

/** Where a car or a bus is always parked, its wheels have worn the ground bare: this far round it, and before and behind it. */
const WORN_M = { beside: 0.8, ends: 3 }

const towards = (a: Vec2, b: Vec2): Vec2 => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
}
/** The way a structure in data/landmarks.json faces. */
const facing = (heading: number): Vec2 => [Math.sin(heading), -Math.cos(heading)]

const parkingPlaces = (): Vec2[][] =>
  life.parking.flatMap(({ kind, x, z, heading }) => {
    if (kind !== 'car' && kind !== 'bus') return []
    const { lengthM, widthM } = VEHICLE_SPECS[kind]
    const [[ax, az], long, wide] = [facing(heading), lengthM / 2 + WORN_M.ends, widthM / 2 + WORN_M.beside]
    const corner = (s: number, t: number): Vec2 => [x + ax * long * s - az * wide * t, z + az * long * s + ax * wide * t]
    return [[corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]]
  })
interface Laid {
  ring: Vec2[]
  laid: Vec2[] | null
}

/** A convex piece cut in two along the line through a and b: what lies to its left, and to its right. */
function cut({ ring, laid }: Laid, a: Vec2, b: Vec2): [Laid, Laid] {
  const sideOf = ([x, z]: Vec2) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])
  const halves: [Laid, Laid] = [{ ring: [], laid: laid && [] }, { ring: [], laid: laid && [] }]
  ring.forEach((p, i) => {
    const next = (i + 1) % ring.length
    const [here, there] = [sideOf(p), sideOf(ring[next])]
    const own = halves[here < 0 ? 0 : 1]
    own.ring.push(p)
    if (laid) own.laid?.push(laid[i])
    if (here < 0 === there < 0) return
    const t = here / (here - there)
    const between = (from: Vec2, to: Vec2): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
    for (const half of halves) {
      half.ring.push(between(p, ring[next]))
      if (laid) half.laid?.push(between(laid[i], laid[next]))
    }
  })
  return halves
}

const areaOf = (ring: Vec2[]) => Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2

/** The part of a convex piece on a convex window, and what is left of it around that. */
function partsOn(piece: Laid, window: Vec2[]): { on: Vec2[]; beside: Laid[] } {
  const [ax, az] = window[0]
  const turn = window.reduce((sum, [x, z], i) => sum + (x - ax) * (window[(i + 1) % window.length][1] - az) - (window[(i + 1) % window.length][0] - ax) * (z - az), 0) > 0 ? 1 : 0
  const beside: Laid[] = []
  let rest = piece
  window.forEach((a, i) => {
    const halves = cut(rest, a, window[(i + 1) % window.length])
    beside.push(halves[1 - turn])
    rest = halves[turn]
  })
  return { on: areaOf(rest.ring) > 0.01 ? rest.ring : [], beside: beside.filter(({ ring }) => ring.length > 2 && areaOf(ring) > 0.01) }
}

const headingOf = (id: string) => landmarks.structures.find((item) => item.id === id)?.heading ?? Math.PI / 2

function lay(campus: CampusData, buildings: Structure[]): Ground {
  const stretches = roadStretches(campus)
  const mouth = avenueMouth(campus)
  const { gravel, concrete } = forecourt(campus)
  const lines = stretches.flatMap(({ surface, points }): RoadLine[] => (surface === 'concrete' || surface === 'sand' ? [{ surface, points }] : []))
  // Where the avenue and the space before the gate are paved, the roads mapped there are not seen.
  const covered = [...PAVED, ...mouth, ...gravel, ...concrete]
  const roads = roadPieces(lines, ROAD_WIDTH_M.service).filter(({ ring }) => !covered.some((wide) => ring.every(([x, z]) => inRing(x, z, wide))))
  const paths = roadPieces(stretches.filter(({ surface }) => surface === 'footway').map(({ points }) => ({ surface: 'concrete', points })), ROAD_WIDTH_M.footway)
  const plaza: Slabs = { along: facing(headingOf('plaza-letters')), from: [66, 27], bay: [PAVING_M, PAVING_M] }
  const cast: Slabs = { ...plaza, bay: [BAY_M, BAY_M] }

  const [apron] = plazaApron(campus)

  const pads: Pad[] = [
    { ring: apron, y: TOP.apron, look: CONCRETE, slabs: cast },
    ...roads.flatMap(({ surface, ...piece }): Pad[] => {
      if (surface === 'sand') return []
      // Round the plaza a road is part of the paving: the same slabs, at the same height.
      const { on, beside } = partsOn(piece, apron)
      const slabs: Slabs = { ...cast, bay: [BAY_M, ROAD_WIDTH_M.service] }
      return [
        ...(on.length ? [{ ring: on, y: TOP.apron, look: CONCRETE, road: true, elsewhere: true }] : []),
        ...beside.map(({ ring, laid }): Pad => (laid ? { ring, y: TOP.road, look: CONCRETE, slabs, laid, road: true } : { ring, y: TOP.road - 0.002, look: CONCRETE, slabs: { ...cast, bay: [0, 0] }, road: true })),
      ]
    }),
    ...paths.map(({ ring, laid }): Pad => ({ ring, y: ROAD_LAYER_Y.footway, look: CONCRETE, slabs: { ...cast, bay: laid ? [ROAD_WIDTH_M.footway, ROAD_WIDTH_M.footway] : [0, 0] }, laid: laid ?? undefined })),
    ...mouth.map((ring): Pad => ({ ring, y: TOP.mouth, look: CONCRETE, slabs: { along: towards(ring[0], ring[1]), from: ring[0], bay: [BAY_M, BAY_M] }, road: true })),
    ...gravel.map((ring): Pad => ({ ring, y: TOP.forecourt, look: GRAVEL, road: true })),
    ...concrete.map((ring): Pad => ({ ring, y: TOP.forecourt, look: CONCRETE, slabs: { along: facing(headingOf('main-gate')), from: ring[0], bay: [BAY_M, BAY_M] }, road: true })),
    // Each side of the avenue is cast in rows about as wide as a lane.
    ...PAVED.map((ring): Pad => {
      const [inner, outer] = [ring[ring.length - 1], ring[0]]
      const along = towards(ring[ring.length - 1], ring[ring.length - 2])
      const across = Math.abs((outer[0] - inner[0]) * -along[1] + (outer[1] - inner[1]) * along[0])
      return { ring, y: TOP.avenue, look: CONCRETE, slabs: { along, from: inner, bay: [BAY_M, across / Math.round(across / 3.5)] }, road: true }
    }),
    ...avenueDrain().map(({ ring, laid }): Pad => ({ ring, y: TOP.drain, look: DRAIN, slabs: { ...cast, bay: [0.9, 0.62] }, laid, road: true })),
    ...forecourtRows(campus, buildings).map((ring): Pad => ({ ring, y: ROAD_LAYER_Y.service - 0.004, look: CONCRETE, slabs: { along: towards(ring[0], ring[1]), from: ring[0], bay: [FORECOURT_SLAB_M, FORECOURT_SLAB_M] } })),
    ...campus.areas.flatMap(({ kind, polygons }) =>
      polygons
        .filter(([ring]) => !isUnderCricket(ring))
        .map(([ring]): Pad => {
          if (kind === 'park') return { ring, y: AREA_LAYER_Y.park, look: PAVING, slabs: plaza }
          return { ring, y: AREA_LAYER_Y[kind], look: kind === 'track' ? { color: COLORS.track, surface: 'clay', wear: 0.7 } : { color: COLORS.grass, surface: 'lawn' } }
        }),
    ),
    ...stretches.flatMap(({ surface, points }): Pad[] => (surface === 'walk' ? [{ ring: walkPaving(points), y: AREA_LAYER_Y.park - 0.004, look: PAVING, slabs: plaza }] : [])),
    ...campus.trackLines.flatMap(({ points }) =>
      roadPieces([{ surface: 'concrete', points }], TRACK_LINE_WIDTH_M).map(({ ring }): Pad => ({ ring, y: TRACK_LINE_LAYER_Y, look: { color: COLORS.trackLine, surface: 'clay', wear: 0.3 } })),
    ),
    // Bare yards and cricket grounds are open ground.
    ...landmarks.surfaces.flatMap((surface): Pad[] => (surface.kind === 'earth' || surface.kind === 'cricket' ? [] : [{ ring: surface.polygon, y: surfaceLevel(surface), look: CONCRETE, elsewhere: true }])),
  ]
  const tracks = roads.filter(({ surface }) => surface === 'sand').map(({ ring }) => ring)
  const sandy = [...tracks, ...parkingPlaces(), ...landmarks.surfaces.filter(({ kind }) => kind === 'earth').map(({ polygon }) => polygon)]
  const footprints = buildings.flatMap(({ geometry }) => geometry.polygons.map(([ring]) => ring))
  return {
    pads,
    sandy,
    tracks,
    edges: openEdges(pads, footprints),
    sandyEdges: openEdges(sandy.map((ring) => ({ ring, y: 0 }))),
  }
}

const laid = new WeakMap<CampusData, Ground>()

/** The made ground of the campus, worked out once. */
export function groundOf(campus: CampusData, buildings: Structure[]): Ground {
  let ground = laid.get(campus)
  if (!ground) laid.set(campus, (ground = lay(campus, buildings)))
  return ground
}
