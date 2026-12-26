#!/usr/bin/env node
/** Checks data/landmarks.json against the OSM campus before anything is drawn from it. */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { footprint } from '../src/data/landmarks.ts'
import { inMultiPolygon, pointInRing, ringDistance, segmentDistance, signedArea, footprints } from './site-geometry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'))

const SURFACE_KINDS = new Set(['turf', 'path', 'concrete', 'clay', 'gravel', 'earth', 'cricket', 'sports-turf'])
const STRUCTURE_KINDS = new Set(['gate', 'letters', 'platform', 'flagpole', 'obelisk', 'pavilion', 'channel', 'shed', 'net', 'goal', 'board', 'post', 'shelter'])
const LINE_KINDS = new Set(['net-fence', 'mesh-fence', 'white-wall', 'post-wall', 'palm-median', 'green-wall', 'bar-fence', 'kerb'])
/** What may be parked, by the owner's rule of 2026-12-26: cars and buses inside the gate, students' bikes outside it. */
const PARKED_INSIDE = new Set(['car', 'bus'])
/** How far from the gate still counts as the ground in front of it. */
const GATE_FRONT_M = 36
/** How far from the middle of the gate its guards may stand. */
const GUARD_M = 14

export function outsideGate({ x, z }, gate) {
  const [dx, dz] = [x - gate.x, z - gate.z]
  return dx * Math.sin(gate.heading) - dz * Math.cos(gate.heading) > gate.depthM / 2 && Math.hypot(dx, dz) < GATE_FRONT_M
}
/** The hand-drawn OSM boundary and the video agree only to a few metres. */
export const BOUNDARY_SLACK_M = 4
/** Width of a campus service road, as the life generator drives it. */
const ROAD_M = 4.6

const within = (value, low, high) => Number.isFinite(value) && value >= low && value <= high
const isPoint = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)

/** Points every metre or so along a path. */
function samples(points, closed) {
  const out = []
  const count = closed ? points.length : points.length - 1
  for (let i = 0; i < count; i += 1) {
    const [ax, az] = points[i]
    const [bx, bz] = points[(i + 1) % points.length]
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)))
    for (let step = 0; step < steps; step += 1) out.push([ax + ((bx - ax) * step) / steps, az + ((bz - az) * step) / steps])
  }
  if (!closed) out.push(points[points.length - 1])
  return out
}

function checkGate(gate, campus, errors) {
  const { openings, openingM, clearM, widthM, heightM, heading } = gate
  if (!Array.isArray(openings) || openings.length !== 2 || !openings.every(isPoint)) {
    errors.push(`${gate.id}: needs two opening centres`)
    return
  }
  if (!within(openingM, 4, 15)) errors.push(`${gate.id}: openingM must be 4 to 15 m`)
  if (!within(clearM, 3.4, heightM - 0.2)) errors.push(`${gate.id}: clearM must let a bus through and fit under the beam`)
  const across = [Math.cos(heading), Math.sin(heading)]
  const forward = [Math.sin(heading), -Math.cos(heading)]
  const offsets = openings.map(([x, z]) => (x - gate.x) * across[0] + (z - gate.z) * across[1])
  if (offsets.some((offset) => Math.abs(offset) + openingM / 2 > widthM / 2)) errors.push(`${gate.id}: an opening is wider than the gate`)
  if (Math.abs(offsets[0] - offsets[1]) < openingM + 0.5) errors.push(`${gate.id}: the openings overlap`)
  openings.forEach((centre, index) => {
    const slack = (openingM - ROAD_M) / 2
    const road = campus.roads.some(
      (item) =>
        item.kind === 'service' &&
        item.points.slice(1).some((point, i) => {
          const [ax, az] = item.points[i]
          const length = Math.hypot(point[0] - ax, point[1] - az) || 1
          const along = ((point[0] - ax) * forward[0] + (point[1] - az) * forward[1]) / length
          return Math.abs(along) > 0.9 && segmentDistance(centre, [ax, az], point) <= slack
        }),
    )
    if (!road) errors.push(`${gate.id}: opening ${index + 1} is not on a mapped entry road`)
  })
}

/** The walks, parked vehicles and groups read from the video, used by the life generator. */
function checkLife(life, gate, campus, checkGround, errors) {
  const footways = new Set(campus.roads.filter((road) => road.kind === 'footway').map((road) => road.id))
  for (const id of life.replacedFootways) if (!footways.has(id)) errors.push(`${id}: not a mapped campus footway`)
  life.walks.forEach((walk, index) => {
    if (walk.length < 2 || !walk.every(isPoint)) errors.push(`walk ${index}: needs at least two points`)
    else checkGround(`walk ${index}`, samples(walk, false), 0)
  })
  life.parking.forEach((spot, index) => {
    const allowed = PARKED_INSIDE.has(spot.kind) || (spot.kind === 'motorbike' && gate && outsideGate(spot, gate))
    if (!allowed || ![spot.x, spot.z, spot.heading].every(Number.isFinite)) {
      errors.push(`parking ${index}: only a car or a bus may be parked inside, motorbikes outside the gate, with x, z and heading`)
    } else checkGround(`parking ${index}`, [[spot.x, spot.z]], 0)
  })
  life.gatherings.forEach((group, index) => {
    if (!within(group.count, 2, 5) || !['stand', 'sit'].includes(group.pose)) errors.push(`gathering ${index}: 2 to 5 people, standing or sitting`)
    else checkGround(`gathering ${index}`, [[group.x, group.z]], 0)
  })
  // The owner wants two of them, in front of the gate.
  if (life.guards?.length !== 2) errors.push('guards: two of them watch the gate')
  life.guards?.forEach((guard, index) => {
    const there = [guard.x, guard.z, guard.heading].every(Number.isFinite) && gate && outsideGate(guard, gate)
    if (!there || Math.hypot(guard.x - gate.x, guard.z - gate.z) > GUARD_M) errors.push(`guard ${index}: stands in front of the gate, with x, z and heading`)
  })
}

export function validateLandmarks(file, campus) {
  const errors = []
  const { surfaces, structures, lines } = file ?? {}
  if (!Array.isArray(surfaces) || !Array.isArray(structures) || !Array.isArray(lines)) {
    return ['landmarks: needs surfaces, structures and lines']
  }
  const ids = new Set()
  for (const item of [...surfaces, ...structures, ...lines]) {
    if (typeof item.id !== 'string' || !item.id) errors.push('landmarks: every item needs an id')
    else if (ids.has(item.id)) errors.push(`${item.id}: duplicate id`)
    ids.add(item.id)
  }

  // A point traced along a wall (the courtyard) may fall a few centimetres inside it.
  const inBuilding = (point) =>
    footprints(campus).find(
      (building) =>
        inMultiPolygon(point, building.polygons) &&
        building.polygons.every((rings) => rings.every((ring) => ringDistance(point, ring) > 0.2)),
    )
  const inBoundary = (point, slack) => pointInRing(point, campus.boundary) || ringDistance(point, campus.boundary) <= slack
  const checkGround = (id, points, slack) => {
    if (points.some((point) => !inBoundary(point, slack))) errors.push(`${id}: outside the campus boundary`)
    const building = points.map(inBuilding).find(Boolean)
    if (building) errors.push(`${id}: overlaps building ${building.id}`)
  }

  for (const item of surfaces) {
    if (!SURFACE_KINDS.has(item.kind)) errors.push(`${item.id}: unknown surface kind ${item.kind}`)
    if (!Array.isArray(item.polygon) || item.polygon.length < 3 || !item.polygon.every(isPoint)) {
      errors.push(`${item.id}: needs a polygon of at least three points`)
      continue
    }
    if (!within(Math.abs(signedArea(item.polygon)), 5, 20000)) errors.push(`${item.id}: area must be 5 to 20000 m²`)
    checkGround(item.id, samples(item.polygon, true), 0)
    const covered = footprints(campus).find((building) =>
      building.polygons.some((rings) => rings[0].some((point) => pointInRing(point, item.polygon))),
    )
    if (covered) errors.push(`${item.id}: covers building ${covered.id}`)
  }

  for (const item of structures) {
    if (!STRUCTURE_KINDS.has(item.kind)) errors.push(`${item.id}: unknown structure kind ${item.kind}`)
    if (![item.x, item.z, item.heading].every(Number.isFinite)) {
      errors.push(`${item.id}: needs x, z and heading`)
      continue
    }
    if (!within(item.widthM, 0.1, 60) || !within(item.depthM, 0.1, 60) || !within(item.heightM, 0.1, 30)) {
      errors.push(`${item.id}: width and depth must be 0.1 to 60 m, height 0.1 to 30 m`)
      continue
    }
    if (!pointInRing([item.x, item.z], campus.boundary)) errors.push(`${item.id}: outside the campus boundary`)
    else checkGround(item.id, samples(footprint(item), true), BOUNDARY_SLACK_M)
    if (item.kind === 'gate') checkGate(item, campus, errors)
  }

  for (const item of lines) {
    if (!LINE_KINDS.has(item.kind)) errors.push(`${item.id}: unknown line kind ${item.kind}`)
    if (!Array.isArray(item.points) || item.points.length < 2 || !item.points.every(isPoint)) {
      errors.push(`${item.id}: needs at least two points`)
      continue
    }
    if (!within(item.heightM, 0.05, 12)) errors.push(`${item.id}: height must be 0.05 to 12 m`)
    if (item.widthM !== undefined && !within(item.widthM, 0.1, 10)) errors.push(`${item.id}: width must be 0.1 to 10 m`)
    if (item.kind === 'palm-median' && !within(item.spacingM, 3, 20)) errors.push(`${item.id}: palm spacing must be 3 to 20 m`)
    checkGround(item.id, samples(item.points, false), 0)
  }
  if (file.life) checkLife(file.life, structures.find((item) => item.kind === 'gate'), campus, checkGround, errors)
  return errors
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = validateLandmarks(read('data/landmarks.json'), read('data/generated/campus.json'))
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  console.log('Landmarks are valid')
}
