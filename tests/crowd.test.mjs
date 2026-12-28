import './ts-resolve.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { inMultiPolygon, pointInRing } from '../scripts/site-geometry.mjs'

const { createCrowd } = await import('../src/sim/crowd.ts')
const { createObstacles } = await import('../src/sim/obstacles.ts')
const { landmarkSolids } = await import('../src/data/landmarks.ts')
const { createTraffic } = await import('../src/sim/traffic.ts')
const { VEHICLE_SPECS, vehicleCircles } = await import('../src/sim/vehicle.ts')

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const details = read('data/generated/site-details.json')
const life = read('data/generated/life.json')
const solids = landmarkSolids()
const world = {
  boundary: campus.boundary,
  polygons: [...[...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons), ...solids.polygons],
  circles: [
    ...solids.circles,
    ...details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
    ...details.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
    ...life.parking.flatMap(vehicleCircles),
  ],
}
const obstacles = createObstacles(world)
const offBuildings = (p) => pointInRing([p.x, p.z], campus.boundary) && !inMultiPolygon([p.x, p.z], world.polygons)
const closest = (people) => {
  let best = Infinity
  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) best = Math.min(best, Math.hypot(people[i].x - people[j].x, people[i].z - people[j].z))
  }
  return best
}

test('the obstacle grid finds the same free places as looking at every trunk and post', () => {
  let free = 0
  for (let i = 0; i < 20000; i += 1) {
    const [x, z] = [((i * 0.754877666) % 1) * 860 - 430, ((i * 0.569840291) % 1) * 740 - 370]
    const radius = 0.2 + ((i * 0.31) % 1) * 5
    const expected = !world.circles.some((post) => Math.hypot(post.x - x, post.z - z) < post.r + radius)
    assert.equal(obstacles.clear(x, z, radius), expected, `${x}, ${z} with ${radius}`)
    if (expected) free += 1
  }
  assert.ok(free > 2000 && free < 19800, `${free} places are free`)
})

test('the obstacle grid pushes people off walls just as going through every single wall does', () => {
  const walls = [world.boundary, ...world.polygons.flat()].flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]))
  const grid = createObstacles({ ...world, circles: [] })
  let seed = 7
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let pushed = 0
  for (let i = 0; i < 30000; i += 1) {
    const [from, to] = walls[Math.floor(chance() * walls.length)]
    const along = chance()
    const start = { x: from[0] + (to[0] - from[0]) * along + (chance() - 0.5) * 1.6, z: from[1] + (to[1] - from[1]) * along + (chance() - 0.5) * 1.6 }
    const radius = 0.15 + chance() * 0.45
    const expected = { ...start }
    for (const [a, b] of walls) {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((expected.x - a[0]) * dx + (expected.z - a[1]) * dz) / (dx * dx + dz * dz)))
      const [ox, oz] = [expected.x - a[0] - t * dx, expected.z - a[1] - t * dz]
      const distance = Math.sqrt(ox * ox + oz * oz)
      if (distance >= radius || distance < 1e-9) continue
      expected.x += (ox * (radius - distance)) / distance
      expected.z += (oz * (radius - distance)) / distance
    }
    const point = { ...start }
    grid.resolve(point, radius)
    assert.ok(Math.hypot(point.x - expected.x, point.z - expected.z) < 1e-9, `${start.x}, ${start.z} with ${radius}`)
    if (point.x !== start.x) pushed += 1
  }
  assert.ok(pushed > 10000, `${pushed} were pushed`)
})

test('ten simulated minutes with traffic: nobody in a building, in a vehicle or on top of another', () => {
  const crowd = createCrowd(life, obstacles, { seed: 2 })
  const traffic = createTraffic(life, { seed: 2 })
  const walkers = crowd.people.slice(0, 40)
  assert.equal(walkers.filter((p) => p.pose === 'walk').length, 40)
  assert.ok(crowd.people.length > 55)
  const travelled = walkers.map(() => 0)
  let overlapsNow = 0
  for (let step = 0; step < 600 * 30; step += 1) {
    const before = walkers.map((p) => [p.x, p.z])
    traffic.step(1 / 30, { people: crowd.people })
    crowd.step(1 / 30, { vehicles: traffic.vehicles })
    walkers.forEach((p, i) => (travelled[i] += Math.hypot(p.x - before[i][0], p.z - before[i][1])))
    if (step % 30) continue
    assert.ok(crowd.people.every(offBuildings), `step ${step}`)
    assert.ok(closest(crowd.people) > 0.35, `step ${step}: ${closest(crowd.people)}`)
    for (const vehicle of traffic.vehicles) {
      for (const circle of vehicleCircles(vehicle)) {
        for (const p of crowd.people) if (Math.hypot(p.x - circle.x, p.z - circle.z) < circle.r - 0.05) overlapsNow += 1
      }
    }
  }
  assert.equal(overlapsNow, 0)
  const stuck = travelled.filter((distance) => distance < 300).length
  assert.ok(stuck <= 2, `${stuck} walkers covered under 300 m`)
  assert.ok(traffic.relocations < 30, `${traffic.relocations}`)
  assert.ok(traffic.vehicles.every((v) => VEHICLE_SPECS[v.kind]))
})

test('people step aside for the player and a vehicle, and gatherings re-form', () => {
  const crowd = createCrowd(life, obstacles, { walkers: 0 })
  const person = crowd.people[0]
  const home = { x: person.x, z: person.z, pose: person.pose }
  const player = [person.x + 0.3, person.z]
  for (let i = 0; i < 60; i += 1) crowd.step(1 / 30, { player })
  assert.ok(Math.hypot(person.x - player[0], person.z - player[1]) > 1)
  const car = { kind: 'car', x: home.x, z: home.z, heading: 0, speed: 0 }
  crowd.step(1 / 30, { vehicles: [car] })
  assert.ok(Math.abs(person.x - car.x) >= 1.1 || Math.abs(person.z - car.z) > 2.25)
  for (let i = 0; i < 20 * 30; i += 1) crowd.step(1 / 30)
  assert.ok(Math.hypot(person.x - home.x, person.z - home.z) < 0.4)
  assert.equal(person.pose, home.pose)
})

test('same seed, same crowd, at any frame rate', () => {
  const run = (frame) => {
    const crowd = createCrowd(life, obstacles, { seed: 5 })
    for (let i = 0; i < Math.round(20 / frame); i += 1) crowd.step(frame)
    return crowd.people.map((p) => [p.x, p.z])
  }
  assert.deepEqual(run(1 / 30), run(1 / 30))
  const slow = run(1 / 5)
  run(1 / 60).forEach(([x, z], i) => assert.ok(Math.hypot(x - slow[i][0], z - slow[i][1]) < 1))
})

test('those who walk together stay together, and nobody moves in jerks', () => {
  const crowd = createCrowd(life, obstacles, { seed: 3, gatherings: false })
  const { people } = crowd
  // The first walkers go in threes and twos; who starts close to someone is in company.
  const company = people.map((a, i) => people.findIndex((b, j) => j !== i && Math.hypot(a.x - b.x, a.z - b.z) < 1.3))
  const pairs = company.map((j, i) => [i, j]).filter(([, j]) => j >= 0)
  assert.ok(pairs.length >= 24, `${pairs.length}`)
  let apart = 0
  let jerks = 0
  let samples = 0
  let before = people.map((p) => ({ x: p.x, z: p.z, vx: 0, vz: 0 }))
  for (let step = 0; step < 120 * 30; step += 1) {
    crowd.step(1 / 30)
    const now = people.map((p, i) => ({ x: p.x, z: p.z, vx: (p.x - before[i].x) * 30, vz: (p.z - before[i].z) * 30 }))
    if (step > 30) {
      now.forEach((p, i) => (jerks += Math.hypot(p.vx - before[i].vx, p.vz - before[i].vz) * 30 > 8 ? 1 : 0))
      samples += now.length
      for (const [i, j] of pairs) apart += Math.hypot(people[i].x - people[j].x, people[i].z - people[j].z) > 3 ? 1 : 0
    }
    before = now
  }
  assert.ok(apart / (pairs.length * 120 * 30) < 0.02, `${apart}`)
  assert.ok(jerks / samples < 0.002, `${jerks} of ${samples}`)
})

test('whoever sits on a bench stays on it', () => {
  const crowd = createCrowd(life, obstacles, { walkers: 0, gatherings: false, seats: [{ x: 170, z: 25, heading: 1, heightM: 0.47, bench: 0 }, { x: 170.6, z: 25.3, heading: 1, heightM: 0.47, bench: 0 }] })
  for (let i = 0; i < 300; i += 1) crowd.step(1 / 30, { player: [170, 26] })
  const seated = crowd.people.filter(({ guard }) => guard === undefined)
  assert.deepEqual(seated.map(({ x, z, pose, seatM }) => [x, z, pose, seatM]), [[170, 25, 'sit', 0.47], [170.6, 25.3, 'sit', 0.47]])
  assert.ok(seated.every((p) => p.busy !== null || p.look !== undefined))
})
