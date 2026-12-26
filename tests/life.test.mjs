import assert from 'node:assert/strict'
import './ts-resolve.mjs'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildLife } from '../scripts/generate-life.mjs'
import { inMultiPolygon, pointInRing, segmentDistance } from '../scripts/site-geometry.mjs'
import { outsideGate } from '../scripts/validate-landmarks.mjs'
import { nearestRoadPose, vehicleCircles, vehicleFits } from '../src/sim/vehicle.ts'

const { landmarks, landmarkSolids } = await import('../src/data/landmarks.ts')

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const details = read('data/generated/site-details.json')
const life = read('data/generated/life.json')
const solids = landmarkSolids()
const world = {
  boundary: campus.boundary,
  polygons: [...[...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons), ...solids.polygons],
  circles: [
    ...details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
    ...details.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
    ...solids.circles,
  ],
}
const driven = life.edges.filter((edge) => edge.use === 'vehicle')
const nearEdge = (point, edge) => Math.min(...edge.points.slice(1).map((b, i) => segmentDistance(point, edge.points[i], b)))
const structure = (id) => landmarks.structures.find((item) => item.id === id)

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

test('one-way roads run as they are mapped: into the campus on the south side of the avenue, out on the north', () => {
  const mapped = campus.roads.filter((road) => road.oneway === 'yes')
  assert.ok(mapped.length > 3)
  const oneway = life.edges.filter((edge) => edge.oneway)
  for (const edge of oneway) {
    edge.points.slice(1).forEach((b, i) => {
      const a = edge.points[i]
      const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const along = mapped.some((road) =>
        road.points.slice(1).some((d, k) => {
          const c = road.points[k]
          return segmentDistance(middle, c, d) < 1 && (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0
        }),
      )
      assert.ok(along, `${a} to ${b}`)
    })
  }
  const half = (west) => oneway.filter((edge) => edge.lengthM > 100 && (edge.points.at(-1)[0] < edge.points[0][0]) === west)
  const northing = (edges) => edges.reduce((sum, edge) => sum + edge.points[0][1] + edge.points.at(-1)[1], 0) / edges.length
  assert.ok(half(true).length > 0 && half(false).length > 0)
  assert.ok(northing(half(true)) > northing(half(false)))
})

test('only the college buses and two cars are parked inside, and eight student bikes outside the gate', () => {
  // The owner's rule goes before the video: no motorbike, bicycle or auto-rickshaw is parked inside.
  const gate = structure('main-gate')
  for (const parking of [landmarks.life.parking, life.parking]) {
    assert.deepEqual([...new Set(parking.map((spot) => spot.kind))].sort(), ['bus', 'car', 'motorbike'])
    const outside = parking.filter((spot) => outsideGate(spot, gate))
    assert.equal(outside.length, 8)
    assert.ok(outside.every((spot) => spot.kind === 'motorbike'))
    assert.equal(parking.filter((spot) => spot.kind === 'motorbike').length, 8)
    assert.equal(parking.filter((spot) => spot.kind === 'bus').length, 8)
    assert.equal(parking.filter((spot) => spot.kind === 'car').length, 2)
  }
  // Every spot is a listed one; the generator adds none of its own.
  assert.deepEqual(life.parking.map(({ id, ...spot }) => spot), landmarks.life.parking)
  assert.equal(new Set(life.parking.map((spot) => spot.id)).size, life.parking.length)
})

test('parked vehicles are clear of buildings, scenery, roads and each other', () => {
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

test('the obelisk stretch is for people on foot', () => {
  const obelisk = structure('globe-obelisk')
  const at = [obelisk.x, obelisk.z]
  assert.ok(driven.every((edge) => nearEdge(at, edge) > 4), 'a road still runs into the obelisk')
  assert.ok(life.edges.some((edge) => edge.use === 'foot' && nearEdge(at, edge) < 6), 'no walk past the obelisk')
})

test('traffic can use both gate openings as part of a loop', () => {
  for (const opening of structure('main-gate').openings) {
    const through = driven.filter((edge) => nearEdge(opening, edge) < 2)
    assert.ok(through.length > 0, `no road through the opening at ${opening}`)
    // Still joined the long way round, so nothing has to turn back at the gate.
    const rest = driven.filter((edge) => !through.includes(edge))
    const seen = new Set([through[0].a])
    for (let grew = true; grew; ) {
      grew = false
      for (const edge of rest) {
        if (seen.has(edge.a) !== seen.has(edge.b)) {
          seen.add(edge.a).add(edge.b)
          grew = true
        }
      }
    }
    assert.ok(seen.has(through.at(-1).b), `the road at ${opening} is a dead end`)
  }
})

test('campus traffic lanes are clear of the landmarks, even for a bus', () => {
  const obstacles = { boundary: [], ...solids }
  for (const edge of driven.filter((item) => item.area === 'campus')) {
    const offset = Math.min(edge.widthM / 4, 2.75)
    for (let i = 1; i < edge.points.length; i += 1) {
      const [ax, az] = edge.points[i - 1]
      const [bx, bz] = edge.points[i]
      const length = Math.hypot(bx - ax, bz - az)
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
      for (let s = 0; s <= length; s += 2) {
        for (const side of [1, -1]) {
          const x = ax + dx * s + side * dz * offset
          const z = az + dz * s - side * dx * offset
          const heading = Math.atan2(side * dx, -side * dz)
          assert.ok(vehicleFits(obstacles, 'bus', { x, z, heading }), `bus at ${x.toFixed(1)}, ${z.toFixed(1)}`)
        }
      }
    }
  }
})

test('vehicles stand where the video shows them', () => {
  const of = (kind) => life.parking.filter((spot) => spot.kind === kind)
  const wall = landmarks.lines.find((line) => line.id === 'avenue-north-wall-east').points
  const wallZ = (x) => wall[0][1] + ((x - wall[0][0]) / (wall[1][0] - wall[0][0])) * (wall[1][1] - wall[0][1])
  const onGround = of('bus').filter((spot) => spot.x > 220 && spot.x < 310 && spot.z > -25 && spot.z < wallZ(spot.x))
  assert.equal(onGround.length, 8)
  const flag = structure('blue-flag-2')
  assert.equal(of('car').filter((spot) => Math.hypot(spot.x - flag.x, spot.z - flag.z) < 30).length, 1)
  const gate = structure('main-gate')
  const inside = life.parking.filter((spot) => spot.kind !== 'motorbike')
  assert.ok(inside.every((spot) => Math.hypot(spot.x - gate.x, spot.z - gate.z) > 25), 'a vehicle stands by the gate')
})

test('groups gather round the obelisk and along the avenue; the courtyard paths are gone', () => {
  const obelisk = structure('globe-obelisk')
  const near = life.gatherings.filter((group) => Math.hypot(group.x - obelisk.x, group.z - obelisk.z) < 20)
  assert.ok(near.length >= 3)
  const avenue = landmarks.lines.find((line) => line.id === 'avenue-median').points
  assert.ok(life.gatherings.filter((group) => segmentDistance([group.x, group.z], ...avenue) < 20).length >= 2)
  const university = campus.buildings.find((building) => building.id === 'relation/14231039')
  const courtyard = university.polygons.flatMap((rings) => rings.slice(1))
  for (const edge of life.edges.filter((item) => item.use === 'foot')) {
    assert.ok(!edge.points.some((point) => courtyard.some((ring) => pointInRing(point, ring))), 'a path in the courtyard')
  }
})

test('every vehicle kind can be brought to a clear left-hand pose on a campus road', () => {
  for (const kind of ['car', 'rickshaw', 'bus']) {
    for (const building of [...campus.buildings, ...campus.unnumberedBuildings]) {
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
