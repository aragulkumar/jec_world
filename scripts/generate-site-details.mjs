#!/usr/bin/env node
/**
 * Deterministic site dressing. Every tree, shrub, lamp and the walk spawn is an
 * ESTIMATED placement; only the gate nodes and the wetland outline are mapped.
 * Planters, groves, hedges and open paving follow the owner's campus video
 * (data/landmarks.json); nothing grows on anything else seen there.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { XMLParser } from 'fast-xml-parser'
import polygonClipping from 'polygon-clipping'
import proj4 from 'proj4'
import { DEFAULT_ROAD_WIDTH_M, ROAD_WIDTH_M, TRACK_LINE_WIDTH_M } from '../src/world/config.ts'
import { footprint } from '../src/data/landmarks.ts'
import { CLEARANCE, inForecourt, lineDistance, obstruction, pointInRing, porchAreas, porticoForecourts, ringDistance, signedArea } from './site-geometry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_PATH = resolve(ROOT, 'data/generated/site-details.json')
const SEED = 20261225
const GATE_NODES = ['11292921402', '13347580765']
const WETLAND_WAY = '1131919642'
const UNIVERSITY = 'relation/14231039'
const CSE = 'way/1067904814'
/** How far trunks, bushes and posts stay from a landmark's surface, footprint or line. */
const APART = { tree: 1.8, shrub: 0.8, lamp: 1, spawn: 1 }
/** The open apron before and behind the gate. */
const GATE_APRON_M = 12
const MAX_TREES = 900
const PORCH_MARGIN = { tree: 2, shrub: 0.8, lamp: 1 }

export const roadWidth = (kind) => (kind === 'track' ? TRACK_LINE_WIDTH_M : (ROAD_WIDTH_M[kind] ?? DEFAULT_ROAD_WIDTH_M))

function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const round = (value) => Math.round(value * 100) / 100

function readMapped(campus) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    isArray: (name) => ['node', 'way', 'nd', 'tag'].includes(name),
  })
  const osm = parser.parse(readFileSync(resolve(ROOT, 'data/source/map.osm'), 'utf8')).osm
  const { proj, origin } = campus.meta.projection
  const nodes = new Map(osm.node.map((node) => [String(node.id), node]))
  const local = (id) => {
    const node = nodes.get(String(id))
    if (!node) throw new Error(`Missing OSM node ${id}`)
    const [easting, northing] = proj4(proj, [Number(node.lon), Number(node.lat)])
    return [round(easting - origin.easting), round(origin.northing - northing)]
  }

  const gates = GATE_NODES.map((id) => {
    const tags = nodes.get(id)?.tag ?? []
    if (!tags.some((tag) => tag.k === 'barrier' && tag.v === 'gate')) throw new Error(`node/${id} is not a gate`)
    const [x, z] = local(id)
    return { x, z, id: `node/${id}` }
  })

  const way = osm.way.find((item) => String(item.id) === WETLAND_WAY)
  if (!way) throw new Error(`Missing wetland way/${WETLAND_WAY}`)
  const clipped = polygonClipping.intersection([way.nd.map((nd) => local(nd.ref))], [[...campus.boundary, campus.boundary[0]]])
  const polygons = clipped.map((rings) =>
    rings.map((ring) => ring.slice(0, -1).map(([x, z]) => [round(x), round(z)])),
  )
  return { gates, wetlands: [{ id: `way/${WETLAND_WAY}`, polygons }] }
}

/** Points every `spacing` metres along a polyline, shifted sideways by `offset`. */
function* along(points, spacing, offset, start = spacing / 2) {
  let next = start
  let travelled = 0
  for (let i = 1; i < points.length; i += 1) {
    const [ax, az] = points[i - 1]
    const [bx, bz] = points[i]
    const length = Math.hypot(bx - ax, bz - az)
    if (length === 0) continue
    const ux = (bx - ax) / length
    const uz = (bz - az) / length
    while (next <= travelled + length) {
      const t = next - travelled
      yield [ax + ux * t - uz * offset, az + uz * t + ux * offset]
      next += spacing
    }
    travelled += length
  }
}

export function buildSiteDetails() {
  const campus = JSON.parse(readFileSync(resolve(ROOT, 'data/generated/campus.json'), 'utf8'))
  const appearance = JSON.parse(readFileSync(resolve(ROOT, 'data/appearance.json'), 'utf8'))
  const { gates, wetlands } = readMapped(campus)
  const next = random(SEED)
  const jitter = (amount) => (next() - 0.5) * 2 * amount

  const trees = []
  const shrubs = []
  const lamps = []

  // Forecourts stay empty; a narrower approach continues further out to keep the entrance in view.
  const porticos = porticoForecourts(campus, appearance)
  const inApproach = (point) =>
    porticos.some((item) => inForecourt(point, item) || inForecourt(point, { ...item, width: 18, depth: 60 }))

  // Nothing grows where the video shows people walking, standing in groups or parking.
  const marks = JSON.parse(readFileSync(resolve(ROOT, 'data/landmarks.json'), 'utf8'))
  const { life, planting } = marks
  const nearRing = (point, ring, margin) => pointInRing(point, ring) || ringDistance(point, ring) < margin
  const footprints = marks.structures.map((item) =>
    footprint(item.kind === 'gate' ? { ...item, depthM: item.depthM + 2 * GATE_APRON_M } : item),
  )
  const onLandmark = (point, margin) =>
    footprints.some((ring) => nearRing(point, ring, margin)) ||
    marks.surfaces.some((surface) => nearRing(point, surface.polygon, margin)) ||
    marks.lines.some((line) => lineDistance(point, line.points) < margin + (line.widthM ?? 0) / 2)
  const openPaving = (point) => marks.clearings.some((ring) => pointInRing(point, ring))
  const inUse = (point) =>
    life.parking.some((spot) => Math.hypot(point[0] - spot.x, point[1] - spot.z) < (spot.kind === 'bus' ? 6.5 : 3)) ||
    life.gatherings.some((group) => Math.hypot(point[0] - group.x, point[1] - group.z) < 2.6) ||
    life.walks.some((walk) => lineDistance(point, walk) < 1.6)

  // A porch is a floor under a roof: nothing is planted or lit there, nor close enough to reach into it.
  const porches = porchAreas(campus, appearance)
  const inPorch = (point, margin) =>
    porches.some((porch) => inForecourt(point, { ...porch, width: porch.width + 2 * margin, depth: porch.depth + margin }))

  const clear = (point, kind) =>
    !inPorch(point, PORCH_MARGIN[kind]) &&
    obstruction(campus, roadWidth, wetlands, point, CLEARANCE[kind]) === null &&
    !inApproach(point) &&
    !inUse(point) &&
    !onLandmark(point, APART[kind]) &&
    (kind === 'lamp' || !openPaving(point)) &&
    !gates.some((gate) => Math.hypot(point[0] - gate.x, point[1] - gate.z) < 8)
  const spaced = (list, [x, z], gap) => list.every((item) => Math.hypot(item.x - x, item.z - z) >= gap)

  const tree = (point, kind, scale = 0.85 + next() * 0.35) => {
    if (trees.length >= MAX_TREES || !clear(point, 'tree') || !spaced(trees, point, 5) || !spaced(lamps, point, 2.5)) return
    trees.push({ x: round(point[0]), z: round(point[1]), kind, scale: round(scale) })
  }
  const shrub = (point, scale = 0.7 + next() * 0.5) => {
    if (!clear(point, 'shrub') || !spaced(shrubs, point, 1.8) || !spaced(trees, point, 2) || !spaced(lamps, point, 1.2)) return
    shrubs.push({ x: round(point[0]), z: round(point[1]), scale: round(scale) })
  }

  // The trees in planters come first: everything else makes room for them.
  const approach = porticos.map((item) => ({ ...item, width: 18, depth: 60 }))
  for (const point of planting.planters) {
    if (
      obstruction(campus, roadWidth, wetlands, point, CLEARANCE.tree) !== null ||
      approach.some((item) => inForecourt(point, item)) ||
      inPorch(point, PORCH_MARGIN.tree) ||
      onLandmark(point, APART.shrub)
    ) {
      throw new Error(`No room for the planter at ${point}`)
    }
    trees.push({ x: point[0], z: point[1], kind: 'broadleaf', scale: round(0.68 + next() * 0.14) })
  }

  // Lamps next: one side of each service road.
  for (const road of campus.roads.filter((item) => item.kind === 'service')) {
    for (const point of along(road.points, 32, roadWidth('service') / 2 + 1, 8)) {
      if (clear(point, 'lamp') && spaced(lamps, point, 18) && spaced(trees, point, 2)) {
        lamps.push({ x: round(point[0]), z: round(point[1]) })
      }
    }
  }

  // Wild green: a loose, uneven scatter of trees and bushes, a few palms among them.
  const fill = (ring, step, plant) => {
    const xs = ring.map((point) => point[0])
    const zs = ring.map((point) => point[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += step) {
        const point = [x + jitter(step * 0.55), z + jitter(step * 0.55)]
        if (next() < 0.85 && pointInRing(point, ring)) plant(point)
      }
    }
  }
  for (const ring of planting.groves) {
    fill(ring, 6.5, (point) => tree(point, next() < 0.15 ? 'palm' : 'broadleaf', 0.65 + next() * 0.65))
    fill(ring, 4, (point) => shrub(point, 0.8 + next() * 0.9))
  }
  for (const hedge of planting.hedges) {
    for (const point of along(hedge, 1.6, 0)) {
      if (clear(point, 'shrub')) shrubs.push({ x: round(point[0]), z: round(point[1]), scale: round(0.9 + next() * 0.3) })
    }
  }

  // Avenues on both sides of service roads; palms on the longest approaches.
  for (const [index, road] of campus.roads.filter((item) => item.kind === 'service').entries()) {
    const kind = index % 3 === 0 ? 'palm' : 'broadleaf'
    for (const side of [1, -1]) {
      for (const [x, z] of along(road.points, 13, side * (roadWidth('service') / 2 + 2.6))) {
        tree([x + jitter(0.6), z + jitter(0.6)], kind)
      }
    }
  }

  // Borders just inside parks (trees) and lawns (shrubs).
  for (const area of campus.areas.filter((item) => item.kind !== 'track')) {
    for (const rings of area.polygons) {
      const ring = rings[0]
      const inward = signedArea(ring) > 0 ? 1 : -1
      const closed = [...ring, ring[0]]
      if (area.kind === 'park') for (const point of along(closed, 11, inward * 3)) tree(point, 'broadleaf')
      for (const point of along(closed, area.kind === 'park' ? 5 : 3.2, inward * 1)) {
        if (pointInRing(point, ring)) shrub(point)
      }
    }
  }

  // Boundary planting, set in from the edge.
  const edge = signedArea(campus.boundary) > 0 ? 1 : -1
  for (const [x, z] of along([...campus.boundary, campus.boundary[0]], 15, edge * 4)) {
    tree([x + jitter(1.5), z + jitter(1.5)], 'broadleaf')
  }

  // Sparse scatter over remaining open ground.
  const { minX, maxX, minZ, maxZ } = campus.meta.extent
  const scatterTarget = Math.min(MAX_TREES, trees.length + 120)
  for (let attempt = 0; attempt < 4000 && trees.length < scatterTarget; attempt += 1) {
    const point = [minX + next() * (maxX - minX), minZ + next() * (maxZ - minZ)]
    if (!campus.areas.some((area) => area.polygons.some((rings) => pointInRing(point, rings[0])))) {
      if (spaced(trees, point, 14)) tree(point, 'broadleaf')
    }
  }

  // Walk start: 40 m out from the CSE portico, looking back at it.
  const cse = porticos.find((item) => item.id === CSE)
  if (!cse) throw new Error('The CSE portico is needed to place the walk spawn')
  const spawnPoint = [cse.mid[0] + cse.normal[0] * 40, cse.mid[1] + cse.normal[1] * 40]
  const blocked = obstruction(campus, roadWidth, wetlands, spawnPoint, CLEARANCE.spawn)
  if (blocked) throw new Error(`Walk spawn blocked by ${blocked}`)
  const heading = Math.atan2(-cse.normal[0], cse.normal[1])
  const spawn = { x: round(spawnPoint[0]), z: round(spawnPoint[1]), heading: Math.round(heading * 1000) / 1000 }

  return { seed: SEED, trees, lamps, shrubs, gates, wetlands, spawn }
}

function main() {
  const details = buildSiteDetails()
  const output = `${JSON.stringify(details)}\n`
  const name = relative(ROOT, OUT_PATH)
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT_PATH) || readFileSync(OUT_PATH, 'utf8') !== output) {
      console.error(`${name} is stale; run pnpm data:build`)
      process.exit(1)
    }
    console.log(`Site details are current (${name})`)
    return
  }
  writeFileSync(OUT_PATH, output)
  console.log(
    `Wrote ${name}: ${details.trees.length} trees, ${details.shrubs.length} shrubs, ${details.lamps.length} lamps, ` +
      `${details.gates.length} gates (all placements estimated except gates and wetland outline)`,
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
