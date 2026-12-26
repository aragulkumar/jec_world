/**
 * Plain OpenStreetMap context outside the campus: unnamed, unlabelled and not selectable.
 * Building heights are not mapped, so every one gets the same low display height.
 */
import { useMemo } from 'react'
import type { Quality } from '../contracts'
import type { Vec2 } from '../data/campus'
import { surroundings, type SurroundingRoadClass } from '../data/surroundings'
import { OUTSIDE_LEVEL_M, ROAD_LAYER_Y } from './config'
import { noise } from './foliage'
import { buildBanks } from './ground/edges'
import { groundMaterial, HORIZON_M } from './ground/groundShader'
import { openEdges } from './ground/outline'
import { roadPieces } from './ground/roads'
import { buildShore } from './ground/shore'
import { GROUND_ORDER } from './GroundLayers'
import { Mesher, type Flat } from './landmarks/mesher'
import { ringDistance } from './landmarks/replaced'
import type { Finish } from './materials/kinds'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable } from './resources'

const BUILDING_HEIGHT_M = 5
const PARAPET_M = { high: 0.55, thick: 0.24 }

/** Layers lie well apart: phones view them from kilometres away, where small steps flicker. */
const Y = { green: -0.54, water: -0.5, road: -0.42, rail: -0.3 }
/** From here to the boundary a road climbs to the level of the campus. */
const CLIMB_M = 16

/** Narrow roads end under wider ones. */
const ROADS: Record<SurroundingRoadClass, { wide: number; over: number }> = {
  primary: { wide: 11, over: 0.06 },
  primary_link: { wide: 7, over: 0.05 },
  tertiary: { wide: 8, over: 0.04 },
  residential: { wide: 5.5, over: 0.03 },
  living_street: { wide: 5, over: 0.02 },
  service: { wide: 3.5, over: 0.01 },
  footway: { wide: 1.8, over: 0 },
}

const LAND: Finish = { color: '#ffffff', surface: 'open' }
const ASPHALT: Finish = { color: '#5c5a55', surface: 'asphalt' }
const PATH: Finish = { color: '#8f8368', surface: 'asphalt' }
const RAIL: Finish = { color: '#7a7066', surface: 'gravel' }
const FIELD: Finish = { color: '#5f6340', surface: 'land' }

/** Everything flat outside the campus, highest first so that what lies below it is not drawn for nothing. */
function outsideGround(boundary: Vec2[]) {
  const mesh = new Mesher({ laid: true })
  const { green, water, roads, railways, meta } = surroundings
  const climb = (point: Vec2) => Math.max(0, 1 - ringDistance(point, boundary) / CLIMB_M)

  for (const { points } of railways) for (const { ring } of roadPieces([{ surface: 'concrete', points }], 6)) mesh.flat(ring, Y.rail, RAIL)
  for (const [kind, { wide, over }] of Object.entries(ROADS)) {
    const lines = roads.filter((road) => road.kind === kind).map(({ points }) => ({ surface: 'concrete' as const, points }))
    const look = kind === 'footway' ? PATH : ASPHALT
    mesh.lay({ along: [1, 0], from: [0, 0], bay: [0, wide] }, () => {
      for (const { ring, laid } of roadPieces(lines, wide)) {
        const heights = ring.map((corner) => Y.road + over + (ROAD_LAYER_Y.service - Y.road - over) * climb(corner))
        mesh.sheet(ring.map(([x, z], i) => [x, heights[i], z]), look, laid ?? ring.map((): Flat => [0, wide / 2]))
      }
    })
  }
  for (const { kind, rings } of water) buildShore(mesh, rings[0], Y.water, kind === 'water' ? 'water' : 'marsh')
  for (const { rings } of green) mesh.flat(rings[0], Y.green, FIELD)
  // The campus lies a little higher than the land around it.
  buildBanks(mesh, openEdges([{ ring: boundary, y: 0 }]), () => [[0, 0], [0.9, -0.05], [3.6, OUTSIDE_LEVEL_M - 0.03]])
  const [x, z] = [(meta.extent.minX + meta.extent.maxX) / 2, (meta.extent.minZ + meta.extent.maxZ) / 2]
  const [west, east, north, south] = [x - HORIZON_M, x + HORIZON_M, z - HORIZON_M, z + HORIZON_M]
  mesh.flat([[west, north], [east, north], [east, south], [west, south]], OUTSIDE_LEVEL_M, LAND)
  return mesh.geometry()
}

const WALLS = ['#cfc8b8', '#d8d1c3', '#c4bcab', '#d3c6ae', '#c9c9c2']
const ROOFS = ['#a39e95', '#8f8a80', '#b0a99c']

/** Each corner moved inwards by the same distance from both of its walls. */
function inset(ring: Vec2[], by: number): Vec2[] {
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

function massing(detail: boolean) {
  const mesh = new Mesher()
  surroundings.buildings.forEach(([ring], index) => {
    const wall: Finish = { color: WALLS[Math.floor(noise(index, 1, 91) * WALLS.length)], wear: 0.45 + 0.4 * noise(index, 2, 91) }
    const roof: Finish = { color: ROOFS[Math.floor(noise(index, 3, 91) * ROOFS.length)], surface: 'roof', wear: 0.6 }
    const [foot, top] = [OUTSIDE_LEVEL_M, OUTSIDE_LEVEL_M + BUILDING_HEIGHT_M]
    if (!detail) {
      mesh.prism(ring, foot, top, wall, roof)
      return
    }
    mesh.walls(ring, foot, top + PARAPET_M.high, wall)
    const inner = inset(ring, PARAPET_M.thick)
    ring.forEach((a, i) => {
      const next = (i + 1) % ring.length
      const [b, c, d] = [ring[next], inner[next], inner[i]]
      const rim = top + PARAPET_M.high
      mesh.face([a[0], rim, a[1]], [b[0], rim, b[1]], [c[0], rim, c[1]], [d[0], rim, d[1]], [0, 1, 0], wall, [1, 0, 1, 0])
      mesh.face([d[0], top, d[1]], [c[0], top, c[1]], [c[0], rim, c[1]], [d[0], rim, d[1]], [d[0] - a[0], 0, d[1] - a[1]], wall, [-1, 0, 1, 0])
    })
    mesh.flat(inner, top, roof)
  })
  return mesh.geometry()
}

export function Surroundings({ boundary, quality }: { boundary: Vec2[]; quality: Quality }) {
  const resources = useDisposable(
    useMemo(
      () => ({
        ground: outsideGround(boundary),
        groundMaterial: groundMaterial(),
        massing: massing(quality === 'high'),
        massingMaterial: surfaceMaterial({ vertexColors: true }, { panel: true }),
      }),
      [boundary, quality],
    ),
  )

  return (
    <group name="surroundings">
      <mesh name="context-ground" geometry={resources.ground} material={resources.groundMaterial} receiveShadow renderOrder={GROUND_ORDER + 100} dispose={null} />
      <mesh name="context-buildings" geometry={resources.massing} material={resources.massingMaterial} dispose={null} />
    </group>
  )
}
