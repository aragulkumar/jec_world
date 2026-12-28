/** The main gate: its leaves, who opens them, and the two guards. */
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { campus } = await import('../src/data/campus.ts')
const { gateLeaves, landmarkSolids, landmarks, leafWay } = await import('../src/data/landmarks.ts')
const { life } = await import('../src/data/life.ts')
const { createGate } = await import('../src/sim/gate.ts')
const { createObstacles } = await import('../src/sim/obstacles.ts')
const { createCrowd } = await import('../src/sim/crowd.ts')
const { laneLines } = await import('../src/sim/traffic.ts')
const { VEHICLE_SPECS } = await import('../src/sim/vehicle.ts')
const { localX, toWorld } = await import('../src/world/landmarks/layout.ts')

const gate = landmarks.structures.find((item) => item.kind === 'gate')
const leaves = gateLeaves(gate)
const FRAME = 1 / 30
const run = (gate_, seconds, comers = () => []) => {
  for (let t = 0; t < seconds; t += FRAME) {
    for (const { x, z, driving } of comers(t)) gate_.see(x, z, driving)
    gate_.step(FRAME)
  }
  return [...gate_.turns]
}
const near = (actual, wanted, slack = 0.01) => actual.forEach((value, i) => assert.ok(Math.abs(value - wanted[i]) < slack, `leaf ${i}: ${value} instead of ${wanted[i]}`))
const rest = leaves.map((leaf) => leaf.rest)
/** Leaves of the opening nearest to a place in the gate's frame. */
const leavesAt = (lx) => leaves.map((leaf) => Math.sign(localX(gate, leaf.opening)) === Math.sign(lx))

test('four leaves in two openings; three shut and one standing open, as in the pictures', () => {
  assert.equal(leaves.length, 4)
  assert.equal(new Set(leaves.map(({ opening }) => opening.join())).size, 2)
  assert.equal(rest.filter((turn) => turn === 0).length, 3)
  near(run(createGate(leaves), 5), rest)
})

test('shut, two leaves meet in the middle of their opening', () => {
  for (const side of [-1, 1]) {
    const pair = leaves.filter((_, i) => leavesAt(side)[i])
    const tips = pair.map((leaf) => {
      const [dx, dz] = leafWay(leaf, 0)
      return [leaf.hinge[0] + dx * leaf.lengthM, leaf.hinge[1] + dz * leaf.lengthM]
    })
    assert.ok(Math.hypot(tips[0][0] - tips[1][0], tips[0][1] - tips[1][1]) < 0.25, JSON.stringify(tips))
  }
})

test('they are open before a bus at full traffic speed gets there, and shut again after it', () => {
  for (const line of laneLines(life)) {
    const at = line.findIndex(([x, z], i) => i && Math.hypot(x - gate.x, z - gate.z) < 12 && Math.hypot(line[i - 1][0] - gate.x, line[i - 1][1] - gate.z) >= 12)
    if (at < 0) continue
    const doors = createGate(leaves)
    // Straight along the way the lane takes through the gate, from 45 m before it to 45 m beyond.
    const opening = leaves.map((leaf) => leaf.opening).sort((a, b) => Math.hypot(a[0] - line[at][0], a[1] - line[at][1]) - Math.hypot(b[0] - line[at][0], b[1] - line[at][1]))[0]
    const front = [Math.sin(gate.heading), -Math.cos(gate.heading)]
    const speed = 7
    for (const way of [1, -1]) {
      const place = (t) => ({ x: opening[0] + front[0] * way * (45 - speed * t), z: opening[1] + front[1] * way * (45 - speed * t), driving: true })
      const arrives = (45 - leaves[0].lengthM - VEHICLE_SPECS.bus.lengthM / 2) / speed
      const turns = run(doors, arrives, (t) => [place(t)])
      leaves.forEach((leaf, i) => {
        if (leaf.opening[0] === opening[0]) assert.ok(Math.abs(turns[i] - leaf.open) < 0.08, `leaf ${i} is only turned ${turns[i]} of ${leaf.open}`)
        else assert.ok(Math.abs(turns[i] - leaf.rest) < 0.01, 'the other opening stays as it was')
      })
      near(run(doors, 30, (t) => [place(arrives + t)]), rest)
    }
  }
})

test('for somebody on foot only when they come close, and they stay open while they stand there', () => {
  const [x, z] = leaves[0].opening
  const doors = createGate(leaves)
  near(run(doors, 6, () => [{ x: x + 14, z, driving: false }]), rest)
  near(run(doors, 20, () => [{ x: x + 3, z, driving: false }]), leaves.map((leaf) => (leaf.opening[0] === x ? leaf.open : leaf.rest)))
  near(run(doors, 12), rest)
})

test('no leaf turns in jerks or faster than somebody can push it, at any frame rate', () => {
  const [x, z] = leaves[3].opening
  const at = (frame) => {
    const doors = createGate(leaves)
    let fastest = 0
    for (let t = 0; t < 2; t += frame) {
      const before = [...doors.turns]
      doors.see(x, z, true)
      doors.step(frame)
      doors.turns.forEach((turn, i) => (fastest = Math.max(fastest, Math.abs(turn - before[i]) / frame)))
    }
    assert.ok(fastest < 0.8, `${fastest}`)
    return [...doors.turns]
  }
  near(at(1 / 10), at(1 / 60), 0.08)
})

test('with open leaves both lanes are free for a bus', () => {
  const lanes = laneLines(life).flatMap((line) => line.slice(1).map((b, i) => [line[i], b]))
  const apart = ([px, pz], [[ax, az], [bx, bz]]) => {
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(ax + dx * t - px, az + dz * t - pz)
  }
  let checked = 0
  for (const [ring] of landmarkSolids().polygons) {
    if (Math.hypot(ring[0][0] - gate.x, ring[0][1] - gate.z) > 22) continue
    checked += 1
    // No lane crosses a piece this small without passing one of its corners.
    for (const corner of ring) for (const lane of lanes) assert.ok(apart(corner, lane) > VEHICLE_SPECS.bus.widthM / 2 + 0.1, `${corner.map((v) => v.toFixed(1))} is ${apart(corner, lane).toFixed(2)} m from a lane`)
  }
  assert.ok(checked >= 7, `${checked}`)
})

test('two guards keep their posts before the gate and turn to whoever comes', () => {
  assert.equal(life.guards.length, 2)
  const crowd = createCrowd(life, createObstacles({ boundary: campus.boundary, polygons: landmarkSolids().polygons, circles: [] }), { walkers: 0, gatherings: false })
  const guards = crowd.people.filter((person) => person.guard !== undefined)
  assert.deepEqual(guards.map(({ guard }) => guard), [0, 1])
  const wayTo = (person, x, z) => {
    const turn = Math.atan2(x - person.x, person.z - z) - person.heading
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
  }
  for (let i = 0; i < 60 * 30; i += 1) crowd.step(FRAME)
  guards.forEach((person, i) => {
    assert.ok(Math.hypot(person.x - life.guards[i].x, person.z - life.guards[i].z) < 0.3, 'at their post')
    assert.equal(person.look, null, 'nobody to look at')
  })
  // A bus comes up the drive.
  const [bx, bz] = toWorld(gate, 2, 22)
  const before = guards.map((person) => wayTo(person, bx, bz))
  for (let i = 0; i < 4 * 30; i += 1) crowd.step(FRAME, { vehicles: [{ x: bx, z: bz, speed: 5, heading: gate.heading + Math.PI, spec: VEHICLE_SPECS.bus, kind: 'bus' }] })
  guards.forEach((person, i) => {
    assert.ok(person.look && Math.hypot(person.look.x - bx, person.look.z - bz) < 0.1, 'they look at it')
    assert.ok(wayTo(person, bx, bz) <= Math.max(before[i], 0.6) + 0.05, 'and do not turn away')
  })
})
