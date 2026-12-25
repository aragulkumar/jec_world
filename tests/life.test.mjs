import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildLife } from '../scripts/generate-life.mjs'
import { inMultiPolygon, pointInRing, segmentDistance } from '../scripts/site-geometry.mjs'
import { nearestRoadPose, vehicleCircles, vehicleFits } from '../src/sim/vehicle.ts'

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const details = read('data/generated/site-details.json')
const life = read('data/generated/life.json')
const world = {
  boundary: campus.boundary,
  polygons: campus.buildings.flatMap((building) => building.polygons),
  circles: [
    ...details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
    ...details.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
  ],
}

test('life data is current', () => assert.deepEqual(buildLife(), life))

test('the vehicle road graph is one connected network that crosses the boundary', () => {
  const vehicle = life.edges.filter((edge) => edge.use === 'vehicle')
  const seen = new Set([vehicle[0].a])
  for (let grew = true; grew; ) {
    grew = false
    for (const edge of vehicle) {
      if (seen.has(edge.a) !== seen.has(edge.b)) {
        seen.add(edge.a).add(edge.b)
        grew = true
      }
    }
  }
  assert.ok(vehicle.every((edge) => seen.has(edge.a) && seen.has(edge.b)))
  assert.ok(vehicle.some((edge) => edge.area === 'outside') && vehicle.some((edge) => edge.area === 'campus'))
  const length = vehicle.filter((edge) => edge.area === 'campus').reduce((sum, edge) => sum + edge.lengthM, 0)
  assert.ok(length > 4000, `${length}`)
  life.edges.forEach((edge, index) => {
    for (const [id, point] of [[edge.a, edge.points[0]], [edge.b, edge.points.at(-1)]]) {
      assert.ok(life.nodes[id].edges.includes(index))
      assert.deepEqual([life.nodes[id].x, life.nodes[id].z], point)
    }
  })
  assert.ok(life.edges.some((edge) => edge.use === 'foot'))
})

test('parking covers all five kinds, clear of buildings, scenery, roads and each other', () => {
  assert.deepEqual([...new Set(life.parking.map((spot) => spot.kind))].sort(), ['bicycle', 'bus', 'car', 'motorbike', 'rickshaw'])
  for (const spot of life.parking) {
    const others = life.parking.filter((other) => other !== spot).flatMap(vehicleCircles)
    assert.ok(vehicleFits({ ...world, circles: [...world.circles, ...others] }, spot.kind, spot), spot.id)
    for (const circle of vehicleCircles(spot)) {
      for (const road of campus.roads) {
        const half = road.kind === 'service' ? 2.3 : 0.9
        for (let i = 1; i < road.points.length; i += 1) {
          assert.ok(segmentDistance([circle.x, circle.z], road.points[i - 1], road.points[i]) >= half + circle.r - 0.01, `${spot.id} on a road`)
        }
      }
    }
  }
})

test('gatherings are on open campus ground', () => {
  assert.ok(life.gatherings.length >= 6)
  for (const { x, z, count } of life.gatherings) {
    assert.ok(count >= 2 && count <= 5)
    assert.ok(pointInRing([x, z], campus.boundary))
    assert.ok(!inMultiPolygon([x, z], world.polygons))
  }
})

test('every vehicle kind can be brought to a clear left-hand pose on a campus road', () => {
  for (const kind of ['car', 'bicycle', 'motorbike', 'rickshaw', 'bus']) {
    for (const building of campus.buildings) {
      const pose = nearestRoadPose(life, building.anchor, 'campus', (candidate) => vehicleFits(world, kind, candidate))
      assert.ok(pose && vehicleFits(world, kind, pose), `${kind} near ${building.id}`)
    }
  }
  // Left of travel: on a road running north, the west side.
  const road = { edges: [{ use: 'vehicle', area: 'campus', widthM: 4, points: [[0, 100], [0, -100]] }] }
  const west = nearestRoadPose(road, [-3, 0])
  assert.ok(west.x < 0 && Math.abs(west.heading) < 1e-9)
  const east = nearestRoadPose(road, [3, 0])
  assert.ok(east.x > 0 && Math.abs(Math.abs(east.heading) - Math.PI) < 1e-9)
})
