// How people walk, stand and sit, worked out without a browser.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { ankleOf, createGait, stepGait, strideAt } = await import('../src/sim/gait.ts')
const { Figure, posed } = await import('../src/world/people/figure.ts')
const { BONE, LENGTH } = await import('../src/world/people/skeleton.ts')
const { personLook } = await import('../src/world/people/looks.ts')
const { CUTS } = await import('../src/world/people/body.ts')

/** Takes someone along a course: `at` gives speed ahead, to the side and of turning for each moment. */
function walk(at, { time = 12, fps = 60, size = 1, each = () => {} } = {}) {
  const gait = createGait(0, 0, 0, 0, 0, size)
  let [x, z, heading] = [0, 0, 0]
  for (let t = 0; t < time; t += 1 / fps) {
    const { ahead = 0, side = 0, turn = 0 } = at(t)
    heading += turn / fps
    x += (Math.sin(heading) * ahead - Math.cos(heading) * side) / fps
    z += (-Math.cos(heading) * ahead - Math.sin(heading) * side) / fps
    const before = gait.feet.map((foot) => ({ ...foot }))
    stepGait(gait, x, z, heading, 1 / fps, size)
    each({ gait, before, t, x, z, heading })
  }
  return gait
}

const COURSES = {
  stroll: (t) => ({ ahead: Math.min(0.7, t) }),
  walk: (t) => ({ ahead: Math.min(1.3, t * 2) }),
  jog: (t) => ({ ahead: Math.min(3.6, t * 5) }),
  run: (t) => ({ ahead: Math.min(8.5, t * 8) }),
  'stop and go': (t) => ({ ahead: t % 4 < 2 ? 1.3 : 0 }),
  bends: (t) => ({ ahead: 1.3, turn: Math.sin(t) * 1.2 }),
  'on the spot': () => ({ turn: 2 }),
  sideways: () => ({ side: 0.6 }),
}

test('a foot on the ground stays where it was set down', () => {
  for (const [name, course] of Object.entries(COURSES)) {
    for (const fps of [60, 24]) {
      let steps = 0
      walk(course, {
        fps,
        each: ({ gait, before }) =>
          gait.feet.forEach((foot, i) => {
            if (before[i].up && !foot.up) steps += 1
            if (!foot.up && !before[i].up) assert.ok(Math.hypot(foot.atX - before[i].atX, foot.atZ - before[i].atZ) < 1e-9, `${name} at ${fps} pictures a second`)
          }),
      })
      assert.ok(steps > 6, `${name} takes steps: ${steps}`)
    }
  }
})

test('steps are as long and as quick as those of real people', () => {
  // Two steps of a grown person: about 1.4 m at an easy pace, 2.5 m and more when running.
  assert.ok(strideAt(1.3) > 1.2 && strideAt(1.3) < 1.5, `${strideAt(1.3)}`)
  assert.ok(strideAt(3.6) > 2 && strideAt(3.6) < 2.8, `${strideAt(3.6)}`)
  for (const [name, low, high] of [['walk', 1.6, 2.2], ['jog', 2.5, 3.2], ['run', 3, 4.6]]) {
    let steps = 0
    walk(COURSES[name], { time: 20, each: ({ gait, before }) => gait.feet.forEach((foot, i) => (steps += before[i].up && !foot.up ? 1 : 0)) })
    assert.ok(steps / 20 > low && steps / 20 < high, `${name}: ${steps / 20} steps a second`)
  }
})

test('one foot at least is down while walking; both come to rest under the body', () => {
  walk(COURSES['stop and go'], { each: ({ gait }) => assert.ok(!gait.feet[0].up || !gait.feet[1].up) })
  const gait = walk((t) => ({ ahead: t < 3 ? 1.3 : 0 }), { time: 5 })
  assert.equal(gait.walking, false)
  for (const foot of gait.feet) {
    assert.equal(foot.up, false)
    assert.ok(Math.hypot(foot.atX - gait.x, foot.atZ - gait.z) < 0.24)
    assert.ok(Math.abs(foot.pitch) < 0.02 && foot.lift < 0.002, 'flat on the ground')
  }
})

test('legs reach the feet: what is drawn stands where the footstep is', () => {
  const person = new Figure('broad', 0.97, 12)
  const spot = { x: 0, z: 0, heading: 0, pose: 'walk' }
  person.place(spot, 0)
  let worst = 0
  for (let i = 0; i < 60 * 14; i += 1) {
    const t = i / 60
    const speed = t < 1 ? 0 : t < 5 ? 1.3 : t < 9 ? 3.6 : 0
    spot.heading += (Math.sin(t) * 0.8) / 60
    spot.x += (Math.sin(spot.heading) * speed) / 60
    spot.z -= (Math.cos(spot.heading) * speed) / 60
    person.move(spot, 1 / 60)
    person.pose()
    person.gait.feet.forEach((foot, side) => {
      const drawn = posed.joints[side ? BONE.footR : BONE.footL]
      // From the person's own frame (+Z ahead, +X to the left) to the world.
      const [fx, fz] = [Math.sin(spot.heading), -Math.cos(spot.heading)]
      const x = spot.x + (drawn.x * fz + drawn.z * fx) * person.size
      const z = spot.z + (-drawn.x * fx + drawn.z * fz) * person.size
      const { along } = ankleOf(foot)
      const [wantedX, wantedZ] = [foot.atX + Math.sin(foot.atTurn) * along * person.size, foot.atZ - Math.cos(foot.atTurn) * along * person.size]
      if (!foot.up) worst = Math.max(worst, Math.hypot(x - wantedX, z - wantedZ))
    })
    for (const [root, knee, ankle] of [[BONE.thighL, BONE.shinL, BONE.footL], [BONE.thighR, BONE.shinR, BONE.footR]]) {
      assert.ok(Math.abs(posed.joints[root].distanceTo(posed.joints[knee]) - LENGTH.thigh) < 1e-3)
      assert.ok(Math.abs(posed.joints[knee].distanceTo(posed.joints[ankle]) - LENGTH.shin) < 1e-3)
    }
    for (const turn of posed.turns) assert.ok(Math.abs(turn.length() - 1) < 1e-3)
  }
  assert.ok(worst < 0.012, `${(worst * 1000).toFixed(1)} mm off`)
})

test('nothing jumps from one thing to do to the next', () => {
  const person = new Figure('slight', 0.93, 4)
  const here = { x: 0, z: 0, heading: 0, pose: 'stand' }
  person.place(here, 0)
  const doings = [{}, { busy: 'talk', speaking: true, look: { x: 1, z: 1 } }, { busy: 'phone' }, { pose: 'sit', seatM: 0.45 }, {}, { pose: 'sit', seatM: 0 }]
  let last = null
  for (let i = 0; i < 60 * 24; i += 1) {
    person.move({ ...here, ...doings[Math.floor(i / 240) % doings.length] }, 1 / 60)
    person.pose()
    const now = posed.joints.map((joint) => joint.clone())
    // No joint goes faster than 6 m/s.
    if (last) now.forEach((joint, bone) => assert.ok(joint.distanceTo(last[bone]) < 0.1, `bone ${bone} at ${i}: ${joint.distanceTo(last[bone])}`))
    last = now
  }
})

test('people differ, and the same number always looks the same', () => {
  const all = Array.from({ length: 80 }, (_, i) => personLook(i))
  assert.deepEqual(all, Array.from({ length: 80 }, (_, i) => personLook(i)))
  assert.ok(new Set(all.map((look) => `${look.cut} ${look.top} ${look.trousers}`)).size > 60)
  // Those who stand next to each other are not dressed alike.
  all.slice(1).forEach((look, i) => assert.notEqual(look.top, all[i].top))
  assert.ok(all.every((look) => CUTS[look.cut] && look.size > 0.85 && look.size < 1.06))
})
