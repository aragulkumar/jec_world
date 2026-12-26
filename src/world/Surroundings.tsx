/**
 * Plain OpenStreetMap context outside the campus: unnamed, unlabelled and not selectable. Heights, roofs
 * and windows of its buildings are not mapped and made up here. So is everything beyond the edge of the
 * map, see ground/country.ts.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import type { Vec2 } from '../data/campus'
import { surroundings, type SurroundingRoadClass } from '../data/surroundings'
import { OUTSIDE_LEVEL_M, ROAD_LAYER_Y } from './config'
import { noise } from './noise'
import { countryHouses, ledOn, type House } from './ground/country'
import { buildBanks } from './ground/edges'
import { groundMaterial, HORIZON_M } from './ground/groundShader'
import { openEdges, pointInRing } from './ground/outline'
import { roadPieces } from './ground/roads'
import { buildShore } from './ground/shore'
import { GROUND_ORDER } from './GroundLayers'
import { Highway } from './Highway'
import { Instances } from './Instances'
import { Mesher, type Flat } from './landmarks/mesher'
import { ringDistance } from './landmarks/replaced'
import type { Finish } from './materials/kinds'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'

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

/** The mapped roads and railways, led on beyond the edge of the map. */
const roads = surroundings.roads.map(({ kind, points }) => ({ kind, points: ledOn(points, ROADS[kind].wide > 6.5) }))
const railways = surroundings.railways.map(({ points }) => ({ points: ledOn(points, true) }))

/** Everything flat outside the campus, highest first so that what lies below it is not drawn for nothing. */
function outsideGround(boundary: Vec2[]) {
  const mesh = new Mesher({ laid: true })
  const { green, water, meta } = surroundings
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
  for (const { kind, rings } of water) buildShore(mesh, rings[0], Y.water, Y.green, kind === 'water' ? 'water' : 'marsh')
  for (const { rings } of green) mesh.flat(rings[0], Y.green, FIELD)
  // The campus lies a little higher than the land around it.
  buildBanks(mesh, openEdges([{ ring: boundary, y: 0 }]), () => [[0, 0], [0.9, -0.05], [3.6, OUTSIDE_LEVEL_M - 0.03]])
  const [x, z] = [(meta.extent.minX + meta.extent.maxX) / 2, (meta.extent.minZ + meta.extent.maxZ) / 2]
  const [west, east, north, south] = [x - HORIZON_M, x + HORIZON_M, z - HORIZON_M, z + HORIZON_M]
  mesh.flat([[west, north], [east, north], [east, south], [west, south]], OUTSIDE_LEVEL_M, LAND)
  return mesh.geometry()
}

/** Lime wash, paint and bare cement as they weather. */
const WALLS = ['#d6cfbf', '#c9b99c', '#b9b4a9', '#d8c39a', '#b6bfc0', '#c9a892', '#a9b39c', '#ddd8cc', '#bfa98a']
const ROOFS = ['#a39e95', '#837d72', '#b9b2a4', '#6f6c68', '#94806c']
/** Coated sheet on halls. */
const SHEETS = ['#8d989c', '#a9aca8', '#7b8d92', '#98897a']

const areaOf = (ring: Vec2[]) => Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2
const pickOf = <T,>(list: readonly T[], value: number) => list[Math.floor(value * list.length)]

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

const middleOf = (ring: Vec2[]) => ring.reduce<Vec2>(([sx, sz], [x, z]) => [sx + x / ring.length, sz + z / ring.length], [0, 0])

/** Height, walls and roof of a mapped building: made up from the size of its footprint. */
function lookOf(ring: Vec2[], index: number) {
  const pick = (salt: number) => noise(index, salt, 91)
  const hall = areaOf(ring) > 5200
  const floors = hall ? 2 : 1 + Math.floor(pick(4) * 4)
  // One that the map shows on top of another is its upper part.
  const [x, z] = middleOf(ring)
  const lifted = surroundings.buildings.some(([other]) => other !== ring && areaOf(other) > areaOf(ring) && pointInRing(x, z, other))
  return {
    top: OUTSIDE_LEVEL_M + (lifted ? 3 : floors) * 3.2 + (hall ? 1.6 : 0.4) + (lifted ? 1.6 : 0),
    wall: { color: pickOf(WALLS, pick(1)), surface: 'windows', wear: 0.35 + 0.5 * pick(2) } as Finish,
    roof: hall && pick(5) < 0.6 ? ({ color: pickOf(SHEETS, pick(3)), surface: 'metal', wear: 0.7 } as Finish) : ({ color: pickOf(ROOFS, pick(3)), surface: 'roof', wear: 0.6 } as Finish),
    pick,
  }
}

/** The mapped buildings; close to, with parapets, stair heads and tanks on their roofs. */
function massing(detail: boolean) {
  const mesh = new Mesher()
  surroundings.buildings.forEach(([ring], index) => {
    const { top, wall, roof, pick } = lookOf(ring, index)
    if (!detail) {
      mesh.prism(ring, OUTSIDE_LEVEL_M, top, wall, roof)
      return
    }
    mesh.walls(ring, OUTSIDE_LEVEL_M, top + PARAPET_M.high, wall)
    const cap: Finish = { ...wall, surface: 'plaster' }
    const inner = inset(ring, PARAPET_M.thick)
    ring.forEach((a, i) => {
      const next = (i + 1) % ring.length
      const [b, c, d] = [ring[next], inner[next], inner[i]]
      const rim = top + PARAPET_M.high
      mesh.face([a[0], rim, a[1]], [b[0], rim, b[1]], [c[0], rim, c[1]], [d[0], rim, d[1]], [0, 1, 0], cap, [1, 0, 1, 0])
      mesh.face([d[0], top, d[1]], [c[0], top, c[1]], [c[0], rim, c[1]], [d[0], rim, d[1]], [d[0] - a[0], 0, d[1] - a[1]], cap, [-1, 0, 1, 0])
    })
    mesh.flat(inner, top, roof)
    const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)]
    const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    // Laid out like the longest wall.
    const [a, b] = ring.map((corner, i): [Vec2, Vec2] => [corner, ring[(i + 1) % ring.length]]).sort(([p, q], [r, s]) => Math.hypot(s[0] - r[0], s[1] - r[1]) - Math.hypot(q[0] - p[0], q[1] - p[1]))[0]
    const heading = Math.PI - Math.atan2(a[1] - b[1], b[0] - a[0])
    const wanted = Math.min(9, 1 + Math.round(areaOf(ring) / 700))
    for (let tried = 0, found = 0; tried < wanted * 3 && found < wanted; tried += 1) {
      const [x, z] = [west + (east - west) * pick(20 + tried * 2), north + (south - north) * pick(21 + tried * 2)]
      const [wide, deep] = found % 3 === 0 ? [2.6, 2] : [1.2 + pick(60 + tried), 1 + 0.8 * pick(70 + tried)]
      if (!pointInRing(x, z, ring) || ringDistance([x, z], ring) < Math.hypot(wide, deep) + 0.8) continue
      found += 1
      const tank: Finish = found % 3 === 2 ? { color: '#2c2d2f', surface: 'metal' } : cap
      mesh.at(x, z, heading, () => mesh.box(-wide, wide, top, top + (found % 3 === 1 ? 2.7 : 1.3), -deep, deep, tank))
    }
  })
  return mesh.geometry()
}

/** A house one metre in every direction, with a stair head that rises `head` above its roof. */
function houseShape(head: number, detail: boolean) {
  const mesh = new Mesher()
  mesh.prism([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 0, 1, { color: '#ffffff', surface: 'windows', wear: 0.6 }, { color: '#b9b2a6', surface: 'roof', wear: 0.6 })
  if (detail) mesh.box(-0.42, -0.04, 1, 1 + head, -0.38, -0.02, { color: '#d9d3c8', wear: 0.6 })
  return mesh.geometry()
}

const setupOf = ({ x, z, yaw, wide, deep, high }: House): InstanceSetup => ({
  position: [x, OUTSIDE_LEVEL_M, z],
  yaw,
  scale: [wide, high, deep],
  color: pickOf(WALLS, noise(x, z, 92)),
})

/** In this many directions round the campus; those behind the viewer are not drawn. */
const SECTORS = 6
/** On phones the far houses rise as the camera does between these heights: from the ground the campus hides them. */
const SEEN_FROM_M = [16, 34]

/** The houses beyond the map, by the direction they lie in. */
function countryside(quality: Quality) {
  const { houses, blocks } = countryHouses([...roads, ...railways])
  const shown = quality === 'high' ? houses : houses.filter(({ x, z }) => noise(x, z, 93) < 0.3)
  const sectors = Array.from({ length: SECTORS }, (_, sector) => shown.filter(({ x, z }) => Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * SECTORS) % SECTORS === sector))
  return { sectors: sectors.map((list) => list.map(setupOf)), blocks: blocks.map(setupOf) }
}

export function Surroundings({ boundary, quality }: { boundary: Vec2[]; quality: Quality }) {
  const fine = quality === 'high'
  const resources = useDisposable(
    useMemo(
      () => ({
        ground: outsideGround(boundary),
        groundMaterial: groundMaterial(),
        massing: massing(fine),
        house: houseShape(0.34, fine),
        block: houseShape(0.12, fine),
        massingMaterial: surfaceMaterial(),
      }),
      [boundary, fine],
    ),
  )
  const { sectors, blocks } = useMemo(() => countryside(quality), [quality])
  const far = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    if (fine || !far.current) return
    const up = THREE.MathUtils.smoothstep(camera.position.y, SEEN_FROM_M[0], SEEN_FROM_M[1])
    far.current.visible = up > 0
    far.current.scale.y = Math.max(up, 0.01)
  })

  return (
    <group name="surroundings">
      <mesh name="context-ground" geometry={resources.ground} material={resources.groundMaterial} receiveShadow renderOrder={GROUND_ORDER + 100} dispose={null} />
      <Instances name="context-buildings" geometry={resources.massing} material={resources.massingMaterial} />
      <Highway quality={quality} />
      <group name="country" ref={far}>
        {sectors.map((items, index) => (
          <Instances key={index} name={`country-houses-${index}`} items={items} geometry={resources.house} material={resources.massingMaterial} />
        ))}
        <Instances name="country-blocks" items={blocks} geometry={resources.block} material={resources.massingMaterial} />
      </group>
    </group>
  )
}
