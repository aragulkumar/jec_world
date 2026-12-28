// The short list of walls and posts that walking and driving use must never make a difference.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { buildBuildingViews, campus, unnumberedStructures } = await import('../src/data/campus.ts')
const { moveCircle } = await import('../src/data/collision.ts')
const { createLifeStore } = await import('../src/world/life/store.ts')
const { createVehicle, stepVehicle, VEHICLE_SPECS } = await import('../src/sim/vehicle.ts')
const { REACH_M } = await import('../src/sim/nearby.ts')

/** Two stores that go through the same: one is asked for the whole world, the other for what is near. */
const [whole, near] = [0, 1].map(() => createLifeStore(campus, [...buildBuildingViews(), ...unnumberedStructures]))
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

test('the list reaches as far as anything gets within one picture', () => {
  for (const { topSpeed, lengthM } of Object.values(VEHICLE_SPECS)) assert.ok(topSpeed + lengthM / 2 + 3 < REACH_M, `${topSpeed} m/s, ${lengthM} m`)
})

test('a drive comes out the same with what is near as with the whole campus', () => {
  const random = dice(5)
  for (const kind of ['car', 'bus', 'motorbike']) {
    const id = `own-${kind}`
    const from = [random() * 300 - 150, random() * 300 - 150]
    const [a, b] = [whole, near].map((store) => createVehicle(kind, store.summon(kind, from)))
    const own = [whole, near].map((store) => store.find(id))
    let input
    for (let t = 0; t < 25; ) {
      // Pictures of every length, up to the longest there is.
      const dt = random() < 0.1 ? 1 : 0.016 + random() * 0.1
      if (!input || random() < 0.2) input = { steer: random() * 2 - 1, throttle: random() < 0.8 ? 1 : -1, handbrake: random() < 0.05 }
      t += dt
      for (let left = dt; left > 1e-6; left -= 0.1) stepVehicle(a, input, Math.min(0.1, left), whole.worldWithVehicles(id))
      const world = near.worldAround([b.x, b.z], id)
      for (let left = dt; left > 1e-6; left -= 0.1) stepVehicle(b, input, Math.min(0.1, left), world)
      assert.deepEqual([b.x, b.z, b.heading, b.speed], [a.x, a.z, a.heading, a.speed], `${kind} after ${t.toFixed(1)} s`)
      own.forEach((vehicle, index) => Object.assign(vehicle, { x: [a, b][index].x, z: [a, b][index].z, heading: a.heading }))
      for (const store of [whole, near]) store.step(Math.min(0.1, dt))
    }
    assert.ok(Math.hypot(a.x - from[0], a.z - from[1]) > 1)
  }
})

test('a walk comes out the same with what is near as with the whole campus', () => {
  const random = dice(11)
  let [at, farthest] = [[20, 30], 0]
  const start = at
  let way = 0
  for (let step = 0; step < 400; step += 1) {
    if (random() < 0.1) way = random() * Math.PI * 2
    const by = [Math.sin(way) * 0.3, -Math.cos(way) * 0.3]
    const next = moveCircle(near.worldAround(at), at, by, 0.4)
    assert.deepEqual(next, moveCircle(whole.worldWithVehicles(), at, by, 0.4), `${step} steps on`)
    at = next
    farthest = Math.max(farthest, Math.hypot(at[0] - start[0], at[1] - start[1]))
  }
  assert.ok(farthest > 15, `${farthest}`)
})
