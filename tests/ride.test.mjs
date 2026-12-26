import './ts-resolve.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

const { createRide, stepRide, TWO_WHEELED } = await import('../src/sim/ride.ts')

const KINDS = Object.keys(TWO_WHEELED)
const input = (extra = {}) => ({ speed: 0, along: 0, aside: 0, ground: [0, 0, 0, 0], wheelbaseM: 2.5, trackM: 1.5, rest: 0, ridden: true, ...extra })
/** Rides for some seconds and gives every value met on the way. */
const run = (kind, extra, seconds, frame = 1 / 60, ride = createRide([0, 0, 0, 0], kind, true)) => {
  const seen = []
  for (let t = 0; t < seconds; t += frame) {
    stepRide(ride, kind, input(extra), frame)
    seen.push({ y: ride.y, pitch: ride.pitch, roll: ride.roll })
  }
  return { ride, seen }
}

test('a vehicle on level ground without any force stays as it is', () => {
  for (const kind of KINDS) {
    const { ride } = run(kind, { rest: 1 }, 5)
    assert.ok(Math.abs(ride.y) < 1e-6 && Math.abs(ride.pitch) < 1e-6)
    if (!TWO_WHEELED[kind]) assert.ok(Math.abs(ride.roll) < 1e-6)
  }
})

test('the nose dives when braking and rises when pulling away, then settles', () => {
  for (const kind of KINDS) {
    const braking = run(kind, { speed: 5, along: -5 }, 3)
    assert.ok(braking.ride.pitch > 0.002 && braking.ride.pitch < 0.1, `${kind} ${braking.ride.pitch}`)
    assert.ok(run(kind, { speed: 5, along: 3 }, 3).ride.pitch < 0)
    // After the stop it rocks on, and is still again a few seconds later.
    const after = run(kind, {}, 4, 1 / 60, braking.ride)
    assert.ok(Math.min(...after.seen.map((s) => s.pitch)) < 0, `${kind} never rocks back`)
    assert.ok(Math.abs(after.ride.pitch) < 5e-4, `${kind} still rocking ${after.ride.pitch}`)
  }
})

test('cars and buses roll out of a bend, two-wheelers lean into it as far as they must', () => {
  for (const kind of KINDS) {
    const { ride } = run(kind, { speed: 8, aside: 4 }, 3)
    if (TWO_WHEELED[kind]) assert.ok(Math.abs(ride.roll - Math.atan(4 / 9.81)) < 0.01, `${kind} ${ride.roll}`)
    else assert.ok(ride.roll < -0.01 && ride.roll > -0.12, `${kind} ${ride.roll}`)
  }
})

test('a parked two-wheeler rests on its stand, one with a rider on a foot', () => {
  for (const kind of ['motorbike', 'bicycle']) {
    const parked = run(kind, { rest: 1, ridden: false }, 3).ride.roll
    const held = run(kind, { rest: 1, ridden: true }, 3).ride.roll
    assert.ok(parked < held && held < 0)
  }
})

test('wheels and body come up on a step of the ground without a jump', () => {
  const ground = [0.15, 0.15, 0, 0]
  const { seen, ride } = run('car', { speed: 6, ground }, 3)
  for (let i = 1; i < seen.length; i += 1) assert.ok(Math.abs(seen[i].y - seen[i - 1].y) < 0.02)
  assert.ok(Math.abs(ride.y - 0.075) < 2e-3)
  assert.ok(Math.abs(ride.pitch + 0.15 / 2.5) < 2e-3, `${ride.pitch}`)
  assert.ok(ride.wheels.every((y, i) => Math.abs(y - ground[i]) < 1e-3))
})

test('the frame rate does not matter', () => {
  const poses = [1 / 120, 1 / 60, 1 / 30, 0.1].map((frame) => run('bus', { speed: 6, along: -3, aside: 2 }, 1.2, frame).ride)
  for (const ride of poses) assert.ok(Math.abs(ride.pitch - poses[0].pitch) < 2e-3 && Math.abs(ride.roll - poses[0].roll) < 3e-3)
})
