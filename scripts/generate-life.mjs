#!/usr/bin/env node
/**
 * Road graph from the mapped roads, plus ESTIMATED parking spots and gatherings.
 * Walks, groups and the places where vehicles stand follow the owner's campus video
 * (data/landmarks.json); nothing about parked vehicles or people is surveyed.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { landmarkSolids } from '../src/data/landmarks.ts'
import { vehicleCircles, vehicleFits, VEHICLE_SPECS } from '../src/sim/vehicle.ts'
import { inForecourt, inMultiPolygon, pointInRing, porchAreas, porticoForecourts, ringDistance, segmentDistance, footprints } from './site-geometry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_PATH = resolve(ROOT, 'data/generated/life.json')
const SEED = 20261226
const NEARBY_M = 150
const MERGE_M = 0.8
const SNAP_M = 1.2
const STUB_M = 6
/** Matches the ribbons the viewer draws. */
const CAMPUS_WIDTH = { service: 4.6, footway: 1.8 }
const OUTSIDE_WIDTH = { primary: 11, primary_link: 7, tertiary: 8, residential: 5.5, living_street: 5, service: 3.5, footway: 1.8 }
/** Scattered beside campus roads, away from the plaza; the rest is listed in landmarks.json. */
const PARKING = { rickshaw: 3, bicycle: 8 }
/** Half a bus: a road that passes nearer than this to something solid cannot be driven. */
const DRIVE_CLEAR_M = 1.3

const round = (value) => Math.round(value * 100) / 100
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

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

/** Distance from a point to the nearest solid landmark; 0 inside one. */
function solidDistance(point, solids) {
  let best = Infinity
  for (const rings of solids.polygons) {
    if (inMultiPolygon(point, [rings])) return 0
    for (const ring of rings) best = Math.min(best, ringDistance(point, ring))
  }
  for (const circle of solids.circles) best = Math.min(best, Math.hypot(point[0] - circle.x, point[1] - circle.z) - circle.r)
  return best
}

function buildGraph(campus, surroundings, marks, obstacles) {
  const inside = (point) => pointInRing(point, campus.boundary)
  const nearby = (point) => inside(point) || ringDistance(point, campus.boundary) <= NEARBY_M
  const solids = [...footprints(campus).flatMap((building) => building.polygons), ...surroundings.buildings]
  // Footways the video shows are gone (the courtyard is a cricket ground now).
  const replaced = new Set(marks.life.replacedFootways)

  const points = []
  const vertex = (point) => {
    const found = points.findIndex((other) => dist(other, point) <= MERGE_M)
    if (found >= 0) return found
    points.push([round(point[0]), round(point[1])])
    return points.length - 1
  }

  let segments = []
  const ends = new Set()
  const addLine = (line, kind, area) => {
    const use = kind === 'footway' ? 'foot' : 'vehicle'
    const widthM = (area === 'campus' ? CAMPUS_WIDTH : OUTSIDE_WIDTH)[kind]
    const ids = line.map(vertex)
    ends.add(ids[0]).add(ids.at(-1))
    for (let i = 1; i < ids.length; i += 1) {
      if (ids[i] !== ids[i - 1]) segments.push({ a: ids[i - 1], b: ids[i], use, widthM, area })
    }
  }
  for (const road of campus.roads) if (!replaced.has(road.id)) addLine(road.points, road.kind, 'campus')
  for (const walk of marks.life.walks) addLine(walk, 'footway', 'campus')
  for (const road of surroundings.roads) {
    let run = []
    for (const point of [...road.points, null]) {
      if (point && nearby(point)) run.push(point)
      else {
        if (run.length > 1) addLine(run, road.kind, 'outside')
        run = []
      }
    }
  }

  // Split segments where another road ends on them or crosses them.
  const cuts = segments.map(() => [])
  segments.forEach((segment, index) => {
    const a = points[segment.a]
    const b = points[segment.b]
    const length = dist(a, b)
    const along = (p) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / length ** 2
    for (const id of ends) {
      if (id === segment.a || id === segment.b) continue
      const t = along(points[id])
      if (t > 0 && t < 1 && segmentDistance(points[id], a, b) <= SNAP_M) cuts[index].push({ t, id })
    }
    for (let other = 0; other < index; other += 1) {
      const s = segments[other]
      if ([s.a, s.b].some((id) => id === segment.a || id === segment.b)) continue
      const c = points[s.a]
      const d = points[s.b]
      const denominator = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
      if (Math.abs(denominator) < 1e-9) continue
      const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / denominator
      const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / denominator
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
      const id = vertex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      if (id === segment.a || id === segment.b || id === s.a || id === s.b) continue
      cuts[index].push({ t, id })
      cuts[other].push({ t: u, id })
    }
  })
  const unique = new Map()
  segments.forEach((segment, index) => {
    const chain = [segment.a, ...cuts[index].sort((x, y) => x.t - y.t).map((cut) => cut.id), segment.b]
    for (let i = 1; i < chain.length; i += 1) {
      if (chain[i] === chain[i - 1]) continue
      const key = [chain[i - 1], chain[i]].sort((x, y) => x - y).join('-')
      if (!unique.has(key)) unique.set(key, { ...segment, a: chain[i - 1], b: chain[i] })
    }
  })
  // A road drawn through a footprint or a landmark (the obelisk) cannot be driven.
  const blocked = ({ a, b, area }) => {
    const length = dist(points[a], points[b])
    for (let s = 0; s <= length; s += 0.5) {
      const t = length === 0 ? 0 : s / length
      const p = [points[a][0] + (points[b][0] - points[a][0]) * t, points[a][1] + (points[b][1] - points[a][1]) * t]
      if (inMultiPolygon(p, solids) || solids.some((rings) => rings.some((ring) => ringDistance(p, ring) < 1))) return true
      if (area === 'campus' && solidDistance(p, obstacles) < DRIVE_CLEAR_M) return true
    }
    return false
  }
  segments = [...unique.values()].filter((segment) => segment.use === 'foot' || !blocked(segment))

  // Join segments into edges that run from junction to junction.
  const chainEdges = () => {
    const at = new Map()
    segments.forEach((segment, index) => {
      for (const id of [segment.a, segment.b]) at.set(id, [...(at.get(id) ?? []), index])
    })
    const same = (x, y) => x.use === y.use && x.area === y.area && x.widthM === y.widthM
    const junction = (id) => at.get(id).length !== 2 || !same(segments[at.get(id)[0]], segments[at.get(id)[1]])
    const used = new Set()
    const edges = []
    const walk = (start, first) => {
      const ids = [start]
      let index = first
      let from = start
      while (index !== undefined && !used.has(index)) {
        used.add(index)
        from = segments[index].a === from ? segments[index].b : segments[index].a
        ids.push(from)
        if (from === start || junction(from)) break
        index = at.get(from).find((other) => !used.has(other))
      }
      const lengthM = ids.slice(1).reduce((sum, id, i) => sum + dist(points[ids[i]], points[id]), 0)
      const { use, area, widthM } = segments[first]
      edges.push({ a: start, b: ids.at(-1), ids, lengthM, widthM, use, area })
    }
    for (const [id, list] of at) if (junction(id)) for (const index of list) if (!used.has(index)) walk(id, index)
    segments.forEach((segment, index) => used.has(index) || walk(segment.a, index))
    return { edges, at }
  }

  // Drop short dead-end stubs left by clipping and snapping.
  let { edges, at } = chainEdges()
  const stubs = edges.filter((edge) => edge.lengthM < STUB_M && [edge.a, edge.b].some((id) => at.get(id).length === 1))
  if (stubs.length) {
    const gone = new Set(stubs.flatMap((edge) => edge.ids.slice(1).map((id, i) => [edge.ids[i], id].sort((x, y) => x - y).join('-'))))
    segments = segments.filter((segment) => !gone.has([segment.a, segment.b].sort((x, y) => x - y).join('-')))
    edges = chainEdges().edges
  }

  // Keep the one vehicle network that serves the campus.
  const parent = points.map((_, i) => i)
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  for (const edge of edges) if (edge.use === 'vehicle') parent[root(edge.a)] = root(edge.b)
  const campusLength = new Map()
  for (const edge of edges) {
    if (edge.use === 'vehicle' && edge.area === 'campus') campusLength.set(root(edge.a), (campusLength.get(root(edge.a)) ?? 0) + edge.lengthM)
  }
  const main = [...campusLength].sort((x, y) => y[1] - x[1])[0][0]
  edges = edges.filter((edge) => edge.use === 'foot' || root(edge.a) === main)

  const nodeIds = new Map()
  const nodes = []
  const node = (id) => {
    if (!nodeIds.has(id)) {
      nodeIds.set(id, nodes.length)
      nodes.push({ x: points[id][0], z: points[id][1], edges: [] })
    }
    return nodeIds.get(id)
  }
  const out = edges.map((edge, index) => {
    const a = node(edge.a)
    const b = node(edge.b)
    nodes[a].edges.push(index)
    if (b !== a) nodes[b].edges.push(index)
    return { a, b, points: edge.ids.map((id) => points[id]), lengthM: round(edge.lengthM), widthM: edge.widthM, use: edge.use, area: edge.area }
  })
  return { nodes, edges: out }
}

/** Corners, side and end midpoints and centre of a parked footprint. */
function footprint({ x, z, heading, kind }) {
  const { lengthM, widthM } = VEHICLE_SPECS[kind]
  const fx = Math.sin(heading)
  const fz = -Math.cos(heading)
  return [-0.5, -0.25, 0, 0.25, 0.5].flatMap((along) =>
    [-0.5, 0, 0.5].map((across) => [
      x + fx * along * lengthM - fz * across * widthM,
      z + fz * along * lengthM + fx * across * widthM,
    ]),
  )
}

export function buildLife() {
  const read = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'))
  const campus = read('data/generated/campus.json')
  const surroundings = read('data/generated/surroundings.json')
  const details = read('data/generated/site-details.json')
  const appearance = read('data/appearance.json')
  const marks = read('data/landmarks.json')
  const obstacles = landmarkSolids()
  const { nodes, edges } = buildGraph(campus, surroundings, marks, obstacles)
  const next = random(SEED)

  const forecourts = porticoForecourts(campus, appearance)
  const porches = porchAreas(campus, appearance)
  const inPorch = (spot) => footprint(spot).some((p) => porches.some((porch) => inForecourt(p, porch)))
  const openAreas = [...campus.areas.filter((area) => area.kind === 'track'), ...details.wetlands]
  const world = {
    boundary: campus.boundary,
    polygons: [
      ...footprints(campus).flatMap((building) => building.polygons),
      ...openAreas.flatMap((area) => area.polygons),
      ...obstacles.polygons,
    ],
    circles: [
      ...details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale + 0.2 })),
      ...details.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.35 })),
      ...details.shrubs.map((shrub) => ({ x: shrub.x, z: shrub.z, r: 0.6 * shrub.scale })),
      ...obstacles.circles,
    ],
  }
  const lines = [...campus.roads, ...campus.trackLines]
  const lineWidth = (line) => CAMPUS_WIDTH[line.kind] ?? 3
  const nearBuilding = (point, margin) =>
    footprints(campus).some((building) => building.polygons.some((rings) => rings.some((ring) => ringDistance(point, ring) < margin)))
  const offRoads = (point, margin) =>
    lines.every((line) =>
      line.points.slice(1).every((b, i) => segmentDistance(point, line.points[i], b) >= lineWidth(line) / 2 + margin),
    )

  const candidates = []
  for (const edge of edges) {
    if (edge.use !== 'vehicle' || edge.area !== 'campus') continue
    for (let i = 1; i < edge.points.length; i += 1) {
      const a = edge.points[i - 1]
      const b = edge.points[i]
      const length = dist(a, b)
      const dx = (b[0] - a[0]) / length
      const dz = (b[1] - a[1]) / length
      for (let s = 4; s < length - 4; s += 3) {
        for (const side of [1, -1]) {
          // Parked facing the way the traffic beside it flows (left-hand).
          const heading = Math.atan2(side * dx, -side * dz)
          candidates.push({ x: a[0] + dx * s, z: a[1] + dz * s, nx: side * dz, nz: -side * dx, heading, half: edge.widthM / 2, order: next() })
        }
      }
    }
  }
  candidates.sort((a, b) => a.order - b.order)

  const parking = []
  const numbers = {}
  const crowded = (spot) =>
    parking.some(
      (other) =>
        Math.hypot(other.x - spot.x, other.z - spot.z) < (VEHICLE_SPECS[other.kind].lengthM + VEHICLE_SPECS[spot.kind].lengthM) / 2 + 1,
    )
  const park = (spot) => {
    numbers[spot.kind] = (numbers[spot.kind] ?? 0) + 1
    parking.push({ id: `parked-${spot.kind}-${numbers[spot.kind]}`, ...spot })
  }
  // Where the video shows vehicles standing. Rows are close, so only real overlaps count.
  for (const spot of marks.life.parking) {
    const others = parking.flatMap(vehicleCircles)
    const clear = vehicleFits({ ...world, circles: [...world.circles, ...others] }, spot.kind, spot)
    if (!clear || inPorch(spot) || !footprint(spot).every((p) => offRoads(p, 0.15))) {
      throw new Error(`The listed ${spot.kind} at ${spot.x}, ${spot.z} does not fit there`)
    }
    park(spot)
  }
  // The paved plaza and the landmarks' ground stay free of scattered parking.
  const reserved = [...marks.clearings, ...marks.surfaces.map((surface) => surface.polygon)]
  for (const [kind, wanted] of Object.entries(PARKING)) {
    const spec = VEHICLE_SPECS[kind]
    let found = 0
    for (const candidate of candidates) {
      if (found === wanted) break
      for (let extra = 0.25; extra <= 1.75; extra += 0.5) {
        const offset = candidate.half + spec.widthM / 2 + extra
        const spot = { kind, x: round(candidate.x + candidate.nx * offset), z: round(candidate.z + candidate.nz * offset), heading: Math.round(candidate.heading * 1000) / 1000 }
        const samples = footprint(spot)
        // Stays near the road: scenery the viewer adds itself starts 6 m out.
        if (offset + spec.widthM / 2 > 5.8) break
        if (inPorch(spot)) continue
        if (!samples.every((p) => offRoads(p, 0.15) && !nearBuilding(p, 1) && !forecourts.some((court) => inForecourt(p, court)))) continue
        if (samples.some((p) => reserved.some((ring) => pointInRing(p, ring)))) continue
        if (details.gates.some((gate) => Math.hypot(gate.x - spot.x, gate.z - spot.z) < 8 + spec.lengthM / 2)) continue
        if (Math.hypot(details.spawn.x - spot.x, details.spawn.z - spot.z) < 8) continue
        if (!vehicleFits(world, kind, spot) || crowded(spot)) continue
        park(spot)
        found += 1
        break
      }
    }
    if (found < wanted) throw new Error(`Only ${found} of ${wanted} ${kind} parking spots are clear`)
  }

  const parked = parking.flatMap(vehicleCircles)
  // Groups as the video shows them: round the obelisk, on the plaza and along the avenue.
  const driven = edges.filter((edge) => edge.use === 'vehicle')
  const inRoad = (point) =>
    driven.some((edge) => edge.points.slice(1).some((b, i) => segmentDistance(point, edge.points[i], b) < edge.widthM / 2 + 1.2))
  const gatherings = marks.life.gatherings.map((group) => {
    const members = [...Array(8).keys()].map((i) => [
      group.x + Math.sin((i * Math.PI) / 4) * 0.9,
      group.z - Math.cos((i * Math.PI) / 4) * 0.9,
    ])
    const blocked =
      inRoad([group.x, group.z]) ||
      members.some(
        (p) =>
          !pointInRing(p, campus.boundary) ||
          inMultiPolygon(p, world.polygons) ||
          [...world.circles, ...parked].some((c) => Math.hypot(c.x - p[0], c.z - p[1]) < c.r + 0.35),
      )
    if (blocked) throw new Error(`No room for the group at ${group.x}, ${group.z}`)
    return group
  })

  return { nodes, edges, parking, gatherings }
}

function main() {
  const data = buildLife()
  const output = `${JSON.stringify(data)}\n`
  const name = relative(ROOT, OUT_PATH)
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT_PATH) || readFileSync(OUT_PATH, 'utf8') !== output) {
      console.error(`${name} is stale; run pnpm data:build`)
      process.exit(1)
    }
    console.log(`Life data is current (${name})`)
    return
  }
  writeFileSync(OUT_PATH, output)
  const count = (use, area) => data.edges.filter((edge) => edge.use === use && edge.area === area).length
  console.log(
    `Wrote ${name}: ${data.nodes.length} nodes; vehicle edges ${count('vehicle', 'campus')} campus + ${count('vehicle', 'outside')} outside; ` +
      `${count('foot', 'campus') + count('foot', 'outside')} foot; ${data.parking.length} parking spots and ${data.gatherings.length} gatherings (estimated); ` +
      `${(output.length / 1024).toFixed(1)} KiB`,
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
