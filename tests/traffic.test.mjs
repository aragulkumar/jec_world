import './ts-resolve.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { segmentDistance, inMultiPolygon } from '../scripts/site-geometry.mjs'

const { createTraffic } = await import('../src/sim/traffic.ts')
const { VEHICLE_SPECS, vehicleCircles } = await import('../src/sim/vehicle.ts')

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const life = read('data/generated/life.json')

/** Busier than the campus ever is, to try the rules hard. */
const BUSY = ['car', 'rickshaw', 'rickshaw', 'car', 'car', 'bus']

const overlaps = (vehicles) => {
  const found = []
  for (let i = 0; i < vehicles.length; i += 1) {
    for (let j = i + 1; j < vehicles.length; j += 1) {
      for (const a of vehicleCircles(vehicles[i])) {
        for (const b of vehicleCircles(vehicles[j])) {
          if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r - 0.05) found.push(`${vehicles[i].id}/${vehicles[j].id}`)
        }
      }
    }
  }
  return found
}
/** A single straight road running north, long enough not to turn round during a test. */
const straight = {
  nodes: [{ x: 0, z: 200, edges: [0] }, { x: 0, z: -200, edges: [0] }],
  edges: [{ a: 0, b: 1, points: [[0, 200], [0, -200]], lengthM: 400, widthM: 4.6, use: 'vehicle', area: 'campus' }],
}

test('ten simulated minutes: no overlaps, everyone keeps moving, nobody enters a building', () => {
  for (const seed of [1, 2, 3]) {
    const traffic = createTraffic(life, { seed, kinds: BUSY })
    assert.equal(traffic.vehicles.length, 6)
    const travelled = traffic.vehicles.map(() => 0)
    const still = traffic.vehicles.map(() => 0)
    let longest = 0
    for (let step = 0; step < 600 * 30; step += 1) {
      const before = traffic.vehicles.map((v) => [v.x, v.z])
      traffic.step(1 / 30)
      traffic.vehicles.forEach((v, i) => {
        const moved = Math.hypot(v.x - before[i][0], v.z - before[i][1])
        if (moved < 2) travelled[i] += moved
        still[i] = moved < 1e-4 ? still[i] + 1 / 30 : 0
        longest = Math.max(longest, still[i])
      })
      if (step % 15 === 0) {
        assert.deepEqual(overlaps(traffic.vehicles), [], `seed ${seed} step ${step}`)
        for (const v of traffic.vehicles) {
          assert.ok(![...campus.buildings, ...campus.unnumberedBuildings].some((b) => inMultiPolygon([v.x, v.z], b.polygons)), `${v.id} in a building`)
        }
      }
    }
    travelled.forEach((distance, i) => assert.ok(distance > 1000, `seed ${seed} ${traffic.vehicles[i].kind} only ${distance}`))
    assert.ok(longest < 25, `seed ${seed} stood still ${longest}s`)
    assert.ok(traffic.relocations < 20, `seed ${seed} relocated ${traffic.relocations}`)
  }
})

test('same seed, same result; frame rate does not matter', () => {
  const run = (frame) => {
    const traffic = createTraffic(life, { seed: 7, kinds: BUSY })
    for (let i = 0; i < Math.round(30 / frame); i += 1) traffic.step(frame)
    return traffic.vehicles.map((v) => [Math.round(v.x), Math.round(v.z)])
  }
  assert.deepEqual(run(1 / 30), run(1 / 30))
  run(1 / 5).forEach(([x, z], i) => assert.ok(Math.hypot(x - run(1 / 60)[i][0], z - run(1 / 60)[i][1]) < 2))
})

test('vehicles keep to the left of the centreline', () => {
  const traffic = createTraffic(straight, { seed: 4, kinds: ['car'] })
  const car = traffic.vehicles[0]
  for (let i = 0; i < 90; i += 1) {
    traffic.step(1 / 30)
    const northbound = Math.cos(car.heading) > 0
    assert.ok(northbound ? car.x < -1 : car.x > 1, `${car.x} heading ${car.heading}`)
  }
})

test('traffic stops short of a person, the player on foot and the player vehicle, then goes on', () => {
  for (const kind of ['car', 'bus', 'bicycle']) {
    for (const what of ['person', 'player', 'vehicle']) {
      const traffic = createTraffic(straight, { seed: 4, kinds: [kind] })
      const car = traffic.vehicles[0]
      traffic.step(0.2)
      for (let i = 0; i < 90; i += 1) traffic.step(1 / 30)
      const ahead = Math.cos(car.heading) > 0 ? -1 : 1
      const spot = { x: car.x, z: car.z + ahead * 25 }
      const actors =
        what === 'person' ? { people: [spot] }
        : what === 'player' ? { player: [spot.x, spot.z] }
        : { vehicles: [{ ...spot, kind: 'car', heading: car.heading, speed: 0 }] }
      for (let i = 0; i < 15 * 30; i += 1) traffic.step(1 / 30, actors)
      const clear = Math.abs(car.z - spot.z) - VEHICLE_SPECS[kind].lengthM / 2
      assert.ok(car.speed === 0 && clear > 0.5 && clear < 7, `${kind} ${what} ${clear} at ${car.speed}`)
      for (let i = 0; i < 5 * 30; i += 1) traffic.step(1 / 30)
      assert.ok(car.speed > 2)
    }
  }
})

test('a road blocked for good does not hold traffic for ever', () => {
  const traffic = createTraffic(life, { seed: 1, kinds: ['car'] })
  const car = traffic.vehicles[0]
  const block = { people: [{ x: car.x + Math.sin(car.heading) * 6, z: car.z - Math.cos(car.heading) * 6 }] }
  for (let i = 0; i < 45 * 30; i += 1) traffic.step(1 / 30, block)
  assert.equal(traffic.relocations, 1)
  assert.ok(!campus.roads.every((road) => road.points.every((p, i) => i === 0 || segmentDistance([car.x, car.z], road.points[i - 1], p) > 3)))
})

/** One car held for 90 s by a person just ahead of it. */
const heldCar = (canRelocate) => {
  const traffic = createTraffic(life, { seed: 1, kinds: ['car'], canRelocate })
  const car = traffic.vehicles[0]
  const start = { x: car.x, z: car.z }
  const block = { people: [{ x: car.x + Math.sin(car.heading) * 6, z: car.z - Math.cos(car.heading) * 6 }] }
  const run = (seconds) => {
    for (let i = 0; i < seconds * 30; i += 1) traffic.step(1 / 30, block)
  }
  return { traffic, car, start, run }
}

test('canRelocate is not asked at start-up and can turn spots down one by one', () => {
  const asked = []
  const { traffic, car, run } = heldCar((from, to) => {
    asked.push({ from, to })
    return asked.length > 3
  })
  assert.equal(asked.length, 0)
  run(45)
  assert.equal(asked.length, 4)
  assert.equal(traffic.relocations, 1)
  assert.ok(Math.hypot(asked[0].from.x - asked[3].to.x, asked[0].from.z - asked[3].to.z) > 1)
  assert.ok(Math.hypot(car.x - asked[3].to.x, car.z - asked[3].to.z) < 30)
})

test('when every spot is refused the car stays, asks again later and can still be moved', () => {
  let allow = false
  let calls = 0
  const { traffic, car, start, run } = heldCar(() => {
    calls += 1
    return allow
  })
  run(45)
  assert.ok(calls > 0)
  const first = calls
  const held = { x: car.x, z: car.z }
  run(1)
  assert.ok(calls - first <= 60, 'not asked again every step')
  run(30)
  assert.equal(traffic.relocations, 0)
  assert.deepEqual({ x: car.x, z: car.z }, held)
  assert.ok(Math.hypot(held.x - start.x, held.z - start.z) < 7)
  // At most one round of 60 attempts per retry interval.
  assert.ok(calls <= first + 60 * 12, `${calls}`)
  allow = true
  run(5)
  assert.equal(traffic.relocations, 1)
})

test('a convoy of college buses comes in from the gate and keeps together round the campus', () => {
  const marks = read('data/landmarks.json')
  const place = (id) => {
    const { x, z } = marks.structures.find((item) => item.id === id)
    return [x, z]
  }
  const gate = place('main-gate')
  const options = { convoy: { count: 3, from: gate, via: place('globe-obelisk') }, kinds: ['car'] }
  const traffic = createTraffic(life, { seed: 11, ...options })
  const buses = traffic.vehicles.slice(-3)
  assert.deepEqual(buses.map((bus) => bus.kind), ['bus', 'bus', 'bus'])
  // Nose to tail through the gate and along the avenue, heading west.
  buses.forEach((bus, i) => {
    assert.ok((i === 2 || Math.sin(bus.heading) < -0.9) && bus.x < gate[0] + 25 && bus.x > gate[0] - 90, `bus ${i} at ${bus.x}, ${bus.z}`)
    if (i) assert.ok(bus.x > buses[i - 1].x + 12, 'behind the one in front')
  })
  const travelled = buses.map(() => 0)
  let together = 0
  let samples = 0
  let west = Infinity
  for (let step = 0; step < 600 * 30; step += 1) {
    const before = buses.map((bus) => [bus.x, bus.z])
    traffic.step(1 / 30)
    buses.forEach((bus, i) => {
      const moved = Math.hypot(bus.x - before[i][0], bus.z - before[i][1])
      if (moved < 2) travelled[i] += moved
      west = Math.min(west, bus.x)
    })
    if (step % 15) continue
    assert.deepEqual(overlaps(traffic.vehicles), [], `step ${step}`)
    samples += 1
    if (buses.every((bus, i) => !i || Math.hypot(bus.x - buses[i - 1].x, bus.z - buses[i - 1].z) < 50)) together += 1
  }
  travelled.forEach((distance, i) => assert.ok(distance > 1000, `bus ${i} only ${distance}`))
  assert.ok(together / samples > 0.6, `together ${(together / samples).toFixed(2)} of the time`)
  assert.ok(west < 130, `never left the avenue: ${west}`)
})

test('the one moving car goes all round the campus and is never held up for good by the convoy', () => {
  const marks = read('data/landmarks.json')
  const place = (id) => {
    const { x, z } = marks.structures.find((item) => item.id === id)
    return [x, z]
  }
  for (let seed = 1; seed <= 12; seed += 1) {
    const traffic = createTraffic(life, { seed, kinds: ['car'], convoy: { count: 3, from: place('main-gate'), via: place('globe-obelisk') } })
    assert.deepEqual(traffic.vehicles.map((v) => v.kind), ['car', 'bus', 'bus', 'bus'])
    assert.deepEqual(overlaps(traffic.vehicles), [], `seed ${seed} at the start`)
    const car = traffic.vehicles[0]
    const squares = new Set()
    let [travelled, still, longest] = [0, 0, 0]
    for (let step = 0; step < 600 * 30; step += 1) {
      const [x, z] = [car.x, car.z]
      traffic.step(1 / 30)
      const moved = Math.hypot(car.x - x, car.z - z)
      if (moved < 2) travelled += moved
      still = moved < 1e-4 ? still + 1 / 30 : 0
      longest = Math.max(longest, still)
      if (step % 15) continue
      squares.add(`${Math.floor(car.x / 50)},${Math.floor(car.z / 50)}`)
      assert.deepEqual(overlaps(traffic.vehicles), [], `seed ${seed} step ${step}`)
      // The road along the east wall meets no other inside, so a car there would never come in.
      assert.ok(car.x < 355 || car.z > 45, `seed ${seed} on the east road`)
    }
    assert.ok(travelled > 2500, `seed ${seed} only ${travelled}`)
    assert.ok(longest < 25, `seed ${seed} stood still ${longest}s`)
    assert.ok(traffic.relocations < 4, `seed ${seed} relocated ${traffic.relocations}`)
    assert.ok(squares.size > 15, `seed ${seed} only saw ${squares.size} squares of 50 m`)
  }
})

const marks = read('data/landmarks.json')
const structure = (id) => {
  const { x, z } = marks.structures.find((item) => item.id === id)
  return [x, z]
}
const asOnCampus = (seed) =>
  createTraffic(life, { seed, kinds: ['car'], convoy: { count: 3, from: structure('main-gate'), via: structure('globe-obelisk') } })
const between = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

test('drivers brake and pull away gently, and the wheels never slide sideways', () => {
  const traffic = asOnCampus(3)
  let hard = 0
  let samples = 0
  for (let step = 0; step < 240 * 30; step += 1) {
    const before = traffic.vehicles.map(({ x, z, heading, along }) => ({ x, z, heading, along }))
    traffic.step(1 / 30)
    traffic.vehicles.forEach((v, i) => {
      const was = before[i]
      if (Math.hypot(v.x - was.x, v.z - was.z) > 2) return
      samples += 1
      if (v.along < -3.5 || v.along > 2.6 || Math.abs(v.along - was.along) > 1) hard += 1
      const { rearM } = VEHICLE_SPECS[v.kind]
      const rear = (p) => [p.x - Math.sin(p.heading) * rearM, p.z + Math.cos(p.heading) * rearM]
      const [a, b] = [rear(was), rear(v)]
      const middle = was.heading + between(was.heading, v.heading) / 2
      const aside = Math.abs((b[0] - a[0]) * Math.cos(middle) + (b[1] - a[1]) * Math.sin(middle))
      assert.ok(aside < 0.004, `${v.id} slid ${aside} m aside`)
      assert.ok(Math.abs(between(was.heading, v.heading)) * 30 < 0.9, `${v.id} whipped round`)
    })
  }
  assert.ok(hard / samples < 0.002, `${hard} of ${samples}`)
})

test('indicators show the side before a turn begins, and go out after it', () => {
  const traffic = asOnCampus(5)
  const past = traffic.vehicles.map(() => [])
  let turns = 0
  let lit = 0
  for (let step = 0; step < 300 * 30; step += 1) {
    traffic.step(1 / 30)
    traffic.vehicles.forEach((v, i) => {
      past[i].push({ heading: v.heading, signal: v.signal, x: v.x, z: v.z })
      if (v.signal) lit += 1
      const then = past[i][past[i].length - 1 - 90]
      if (!then || step % 90) return
      const turned = between(then.heading, v.heading)
      if (Math.abs(turned) < 1 || Math.hypot(v.x - then.x, v.z - then.z) > 40) return
      turns += 1
      assert.equal(then.signal || past[i][past[i].length - 60].signal, Math.sign(turned), `${v.id} at ${v.x.toFixed(0)}, ${v.z.toFixed(0)}`)
    })
  }
  assert.ok(turns > 10, `${turns}`)
  assert.ok(lit < 300 * 30 * traffic.vehicles.length * 0.5, 'indicators on for most of the time')
})

test('nobody drives against a one-way road', () => {
  const oneway = life.edges.filter((edge) => edge.oneway && edge.lengthM > 50)
  const traffic = asOnCampus(2)
  let along = 0
  for (let step = 0; step < 300 * 30; step += 1) {
    traffic.step(1 / 30)
    if (step % 10) continue
    for (const v of traffic.vehicles) {
      for (const edge of oneway) {
        edge.points.slice(1).forEach((b, i) => {
          const a = edge.points[i]
          const long = Math.hypot(b[0] - a[0], b[1] - a[1])
          if (long < 20 || segmentDistance([v.x, v.z], a, b) > 1.3) return
          // Away from the junctions at both ends.
          const at = ((v.x - a[0]) * (b[0] - a[0]) + (v.z - a[1]) * (b[1] - a[1])) / long
          if (at < 9 || at > long - 9) return
          along += 1
          assert.ok(Math.cos(between(Math.atan2(b[0] - a[0], a[1] - b[1]), v.heading)) > 0.9, `${v.id} at ${v.x.toFixed(0)}, ${v.z.toFixed(0)}`)
        })
      }
    }
  }
  assert.ok(along > 100, `${along}`)
})

test('drivers slow down for someone who stands beside the lane, without stopping', () => {
  const traffic = createTraffic(straight, { seed: 4, kinds: ['car'] })
  const car = traffic.vehicles[0]
  for (let i = 0; i < 60; i += 1) traffic.step(1 / 30)
  const ahead = Math.cos(car.heading) > 0 ? -1 : 1
  const people = [{ x: car.x + 1.75, z: car.z + ahead * 40 }]
  let passing = Infinity
  for (let i = 0; i < 15 * 30; i += 1) {
    traffic.step(1 / 30, { people })
    if (Math.abs(car.z - people[0].z) < 2) passing = Math.min(passing, car.speed)
    assert.ok(car.speed > 0 || i < 5)
  }
  assert.ok(passing < 3.6 && passing > 2, `${passing}`)
  assert.ok(car.speed > 5)
})
