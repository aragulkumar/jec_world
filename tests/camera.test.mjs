/** The cameras behind the walker and the vehicle: over low walls, in front of tall ones, under the gate, and through nets and bars. */
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { campus } = await import('../src/data/campus.ts')
const { landmarks, landmarkScreens } = await import('../src/data/landmarks.ts')
const { inRing } = await import('../src/data/plane.ts')
const { clearFraction, compoundWall, pitchOver, pitchUnder, wallSegments } = await import('../src/world/walkCamera.ts')

const HEAD = 1.6
const BOOM = 8.5
const PITCH = 0.28
const tall = wallSegments([])
const low = compoundWall(campus)
const middle = ([ax, az], [bx, bz]) => [(ax + bx) / 2, (az + bz) / 2]
const name = (values) => values.map((value) => value.toFixed(1)).join(' ')

/** The way a walker looks who has this wall `distance` behind them, on the side that `free` says is open, and where they stand. */
function backTo([ax, az], [bx, bz], distance, free) {
  const [x, z] = middle([ax, az], [bx, bz])
  const length = Math.hypot(bx - ax, bz - az)
  for (const side of [1, -1]) {
    const [nx, nz] = [(-(bz - az) / length) * side, ((bx - ax) / length) * side]
    if (free(x + nx * 0.3, z + nz * 0.3)) return { from: { x: x + nx * distance, y: HEAD, z: z + nz * distance }, yaw: Math.atan2(nx, -nz) }
  }
  throw new Error(`no free side at ${name([x, z])}`)
}

/** The far end of the boom. */
const end = ({ x, y, z }, yaw, pitch, length = BOOM) => ({
  x: x - Math.sin(yaw) * Math.cos(pitch) * length,
  y: y + Math.sin(pitch) * length,
  z: z + Math.cos(yaw) * Math.cos(pitch) * length,
})

test('boards, piers and sheds behind the walker keep the camera in front of them', () => {
  const screens = landmarkScreens().filter(({ footM, heightM }) => footM === 0 && heightM > 2)
  assert.ok(screens.length > 8)
  for (const { ring } of screens) {
    ring.forEach((a, index) => {
      const b = ring[(index + 1) % ring.length]
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return
      const { from, yaw } = backTo(a, b, 1.5, (x, z) => !inRing(x, z, ring))
      const clear = clearFraction(tall, from, end(from, yaw, PITCH)) * BOOM * Math.cos(PITCH)
      assert.ok(clear < 1.51, `${clear.toFixed(2)} m clear at ${name([from.x, from.z])}`)
    })
  }
})

test('the camera sees over the compound wall from higher up, and only close to it', () => {
  assert.ok(low.length > 20)
  for (const { ax, az, bx, bz, height } of low) {
    if (Math.hypot(bx - ax, bz - az) < 6) continue
    const inside = (x, z) => inRing(x, z, campus.boundary)
    const wall = [{ ax, az, bx, bz, height }]
    const near = backTo([ax, az], [bx, bz], 1, inside)
    const pitch = pitchOver(PITCH, wall, near.from, near.yaw, BOOM)
    assert.ok(pitch > 0.5 && pitch < 0.6, `${pitch.toFixed(2)} at ${name([ax, az])}`)
    assert.ok(HEAD + Math.tan(pitch) > height + 0.25, 'shoulders are seen too')
    // As close as one can get, the coping still leaves the top of the head free.
    const touching = backTo([ax, az], [bx, bz], 0.45, inside)
    const steep = pitchOver(PITCH, wall, touching.from, touching.yaw, BOOM)
    assert.ok(steep < 0.7 && HEAD + 0.15 + (0.45 - 0.17) * Math.tan(steep) > height, 'the head is seen, and more than the ground')
    const far = backTo([ax, az], [bx, bz], 3, inside)
    assert.equal(pitchOver(PITCH, wall, far.from, far.yaw, BOOM), PITCH, 'as usual from three metres on')
    assert.equal(pitchOver(-0.05, wall, near.from, near.yaw + Math.PI, BOOM), -0.05, 'nothing behind: as the visitor wants it')
  }
})

test('the canopy of the main gate never comes between a bus driven through and its camera, nor one on foot', () => {
  const gate = landmarks.structures.find(({ kind }) => kind === 'gate')
  const canopy = landmarkScreens().find(({ footM }) => footM > 0)
  assert.equal(canopy.footM, gate.clearM)
  for (const [what, y, wanted, boom] of [['bus', 2.8, 0.24, 17], ['walker', HEAD, PITCH, BOOM], ['walker who looks down', HEAD, 0.8, BOOM]]) {
    let lowered = 0
    for (const [ox, oz] of gate.openings) {
      for (const yaw of [gate.heading, gate.heading + Math.PI]) {
        for (let along = -25; along <= 25; along += 0.25) {
          const from = { x: ox + Math.sin(yaw) * along, y, z: oz - Math.cos(yaw) * along }
          const pitch = pitchUnder(wanted, from, yaw, boom)
          assert.ok(pitch <= wanted && pitch > 0.1, `${what}: ${pitch.toFixed(2)}`)
          lowered += pitch < wanted
          const eye = end(from, yaw, pitch, boom)
          for (let t = 0; t <= 1; t += 0.02) {
            const [x, h, z] = [from.x + (eye.x - from.x) * t, from.y + (eye.y - from.y) * t, from.z + (eye.z - from.z) * t]
            assert.ok(!(h > canopy.footM && h < canopy.heightM && inRing(x, z, canopy.ring)), `${what} hidden ${along} m past the gate`)
          }
        }
      }
    }
    assert.ok(what === 'walker' ? lowered === 0 : lowered > 20 && lowered < 300, `${what}: lower at ${lowered} of 804 places`)
  }
})

test('nets and bars are looked through', () => {
  for (const { kind, points } of landmarks.lines) {
    if (!kind.endsWith('-fence')) continue
    const { from, yaw } = backTo(points[0], points[1], 0.6, () => true)
    const lone = clearFraction(tall, from, end(from, yaw, PITCH, 2))
    assert.equal(lone, 1, `${kind} at ${name(points[0])}`)
  }
})
