import assert from 'node:assert/strict'
import test from 'node:test'
import { SUBSTEP_S, VEHICLE_SPECS, createVehicle, exitPosition, stepVehicle, vehicleCircles, vehicleFits } from '../src/sim/vehicle.ts'

const square = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const world = (extra = {}) => ({ boundary: square(-500, -500, 500, 500), polygons: [], circles: [], ...extra })
const GO = { steer: 0, throttle: 1, handbrake: false }
const EAST = Math.PI / 2
const run = (state, input, seconds, frame, w) => {
  for (let i = 0; i < Math.round(seconds / frame); i += 1) stepVehicle(state, input, frame, w)
  return state
}
/** Furthest point of the oriented box along +x. */
const frontX = (v) => {
  const { lengthM, widthM } = VEHICLE_SPECS[v.kind]
  return v.x + Math.abs(Math.sin(v.heading)) * (lengthM / 2) + Math.abs(Math.cos(v.heading)) * (widthM / 2)
}

test('no vehicle penetrates a wall, a thin wall or the boundary at top speed and 5 fps', () => {
  for (const [kind, spec] of Object.entries(VEHICLE_SPECS)) {
    for (const polygon of [[square(40, -50, 80, 50)], [square(40, -50, 40.1, 50)]]) {
      for (const heading of [EAST, EAST - 0.5, EAST + 0.9]) {
        const w = world({ polygons: [polygon] })
        const car = createVehicle(kind, { x: 0, z: 0, heading })
        car.speed = spec.topSpeed
        for (let i = 0; i < 100; i += 1) {
          stepVehicle(car, GO, 0.2, w)
          assert.ok(frontX(car) <= 40.001 || Math.abs(car.z) > 50 - VEHICLE_SPECS[kind].lengthM, `${kind} ${frontX(car)} at ${car.z}`)
          assert.ok(vehicleFits(w, kind, car), `${kind} overlaps`)
        }
      }
    }
    const small = world({ boundary: square(-30, -30, 30, 30) })
    const car = createVehicle(kind, { x: 0, z: 0, heading: 0.3 })
    car.speed = spec.topSpeed
    for (let i = 0; i < 100; i += 1) {
      stepVehicle(car, { steer: 0.3, throttle: 1, handbrake: i % 20 > 15 }, 0.2, small)
      assert.ok(vehicleFits(small, kind, car))
    }
  }
})

test('obstacle circles stop the whole length of the vehicle', () => {
  const w = world({ circles: [{ x: 20, z: 0.8, r: 0.3 }] })
  const bus = run(createVehicle('bus', { x: 0, z: 0, heading: EAST }), GO, 10, 0.05, w)
  assert.ok(vehicleFits(w, 'bus', bus))
})

test('the result does not depend on the frame rate', () => {
  const inputs = { steer: 0.6, throttle: 1, handbrake: false }
  const poses = [1 / 120, 1 / 60, 1 / 30, 0.2].map((frame) => run(createVehicle('car', { x: 0, z: 0, heading: 0 }), inputs, 6, frame, world()))
  for (const pose of poses) {
    assert.ok(Math.hypot(pose.x - poses[0].x, pose.z - poses[0].z) < 0.3, `${pose.x},${pose.z}`)
    assert.ok(Math.abs(pose.speed - poses[0].speed) < 0.1)
  }
})

test('top speed, braking distance and reverse', () => {
  const w = world({ boundary: [] })
  for (const [kind, spec] of Object.entries(VEHICLE_SPECS)) {
    const v = run(createVehicle(kind, { x: 0, z: 0, heading: EAST }), GO, 20, 0.05, w)
    assert.ok(Math.abs(v.speed - spec.topSpeed) < 0.01, `${kind} ${v.speed}`)
    const from = v.x
    while (v.speed > 0.05) stepVehicle(v, { steer: 0, throttle: -1, handbrake: false }, SUBSTEP_S, w)
    const expected = spec.topSpeed ** 2 / (2 * spec.brake)
    assert.ok(Math.abs(v.x - from - expected) < expected * 0.05 + 0.1, `${kind} ${v.x - from} vs ${expected}`)
    run(v, { steer: 0, throttle: -1, handbrake: false }, 10, 0.05, w)
    assert.ok(Math.abs(v.speed + spec.reverseSpeed) < 0.01)
  }
})

test('steering turns east for positive input, less sharply at speed; handbrake slides', () => {
  const w = world({ boundary: [] })
  const turnOver = (speed, handbrake = false) => {
    const v = createVehicle('car', { x: 0, z: 0, heading: 0 })
    v.speed = speed
    v.steer = 0.6
    run(v, { steer: 1, throttle: 0, handbrake }, 0.5, 1 / 60, w)
    return v
  }
  assert.ok(turnOver(5).heading > 0 && turnOver(5).x > 0)
  const radius = (speed) => speed / turnOver(speed).heading
  assert.ok(radius(20) > radius(5) * 2)
  assert.ok(Math.abs(turnOver(15, true).lateral) > Math.abs(turnOver(15).lateral) * 3)
})

test('exit position is clear, on the right first and never through a wall', () => {
  const car = createVehicle('car', { x: 0, z: 0, heading: 0 })
  assert.ok(exitPosition(car, world())[0] > 0.8)
  const walled = world({ polygons: [[square(1, -20, 30, 20)]] })
  assert.ok(exitPosition(car, walled)[0] < -0.8)
  const boxed = world({ polygons: [[square(1, -20, 1.05, 20)]], circles: [{ x: -1.5, z: 0, r: 0.8 }] })
  assert.ok(exitPosition(car, boxed)[0] < 1)
})

test('vehicle circles cover the length', () => {
  const circles = vehicleCircles({ kind: 'bus', x: 0, z: 0, heading: 0 })
  assert.ok(Math.abs(Math.min(...circles.map((c) => c.z - c.r)) + 5.25) < 1e-9)
  assert.ok(Math.abs(Math.max(...circles.map((c) => c.z + c.r)) - 5.25) < 1e-9)
})
