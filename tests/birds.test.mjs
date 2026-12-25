import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'
import { pointInRing } from '../scripts/site-geometry.mjs'

const { pigeonFlock, CYCLE_S, GROUND_Y } = await import('../src/sim/birds.ts')
const { landmarks, footprint } = await import('../src/data/landmarks.ts')

const flock = pigeonFlock(landmarks)
const find = (id) => landmarks.structures.find((item) => item.id === id)
const obelisk = find('globe-obelisk')
const dome = find('dome-pavilion')
const [east, south] = [Math.sin(obelisk.heading), -Math.cos(obelisk.heading)]
/** plaza coordinates: u east along the plaza, v south across it */
const plaza = ({ x, z }) => [(x - obelisk.x) * east + (z - obelisk.z) * south, -(x - obelisk.x) * south + (z - obelisk.z) * east]
const poses = (seconds) => Array.from({ length: flock.count }, (_, i) => flock.pose(i, seconds))
const times = (step) => Array.from({ length: Math.ceil((CYCLE_S * 2) / step) }, (_, i) => i * step)

test('a small flock, the same on every visit, starting in the air', () => {
  assert.ok(flock.count >= 12 && flock.count <= 30)
  assert.deepEqual(pigeonFlock(landmarks).pose(3, 12.5), flock.pose(3, 12.5))
  assert.ok(poses(0).every((bird) => bird.y > 8 && bird.spread === 1))
})

test('they settle on the ground beside the dome, clear of the structures', () => {
  const settled = times(1).map(poses).find((birds) => birds.every((bird) => bird.y === GROUND_Y))
  assert.ok(settled, 'the whole flock is down at some point')
  const structures = landmarks.structures.map(footprint)
  for (const bird of settled) {
    assert.ok(Math.hypot(bird.x - dome.x, bird.z - dome.z) < 24, 'beside the dome')
    assert.ok(Math.abs(plaza(bird)[1]) < 30, 'on the plaza')
    assert.ok(!structures.some((ring) => pointInRing([bird.x, bird.z], ring)), 'not inside a structure')
    assert.ok(bird.spread < 0.2 && bird.lift === 0, 'wings folded')
  }
})

test('in the air they circle the plaza, above the dome and clear of the obelisk and flagpole', () => {
  const masts = [obelisk, find('plaza-flag')]
  const quarters = new Set()
  for (const birds of times(0.5).map(poses)) {
    for (const bird of birds) {
      const [u, v] = plaza(bird)
      assert.ok(Math.abs(v) < 30 && u > -90 && u < 70, `over the plaza: ${u.toFixed(0)}, ${v.toFixed(0)}`)
      assert.ok(bird.y >= GROUND_Y && bird.y < 25)
      for (const mast of masts) assert.ok(Math.hypot(bird.x - mast.x, bird.z - mast.z) > 4 || bird.y > mast.heightM + 2, `into the ${mast.id}`)
      if (Math.hypot(bird.x - dome.x, bird.z - dome.z) < 8) assert.ok(bird.y > dome.heightM, 'into the dome')
      if (bird.y > 10) quarters.add(`${u > -10}:${v > 0}`)
      assert.ok(Math.hypot(bird.x - flock.centre[0], bird.y - flock.centre[1], bird.z - flock.centre[2]) < flock.radius)
    }
  }
  assert.equal(quarters.size, 4, 'right round the plaza')
})

test('they never jump', () => {
  const step = 1 / 30
  let before = poses(0)
  for (const seconds of times(step).slice(1)) {
    const now = poses(seconds)
    now.forEach((bird, i) => {
      const moved = Math.hypot(bird.x - before[i].x, bird.y - before[i].y, bird.z - before[i].z)
      assert.ok(moved < 35 * step, `bird ${i} moved ${(moved / step).toFixed(0)} m/s at ${seconds.toFixed(2)}`)
    })
    before = now
  }
})
