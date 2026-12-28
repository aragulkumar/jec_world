/** The visitor at the wheel: brake and reverse, taps, people in the way, and getting stuck. */
import './ts-resolve.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

const { campus, unnumberedStructures, buildBuildingViews } = await import('../src/data/campus.ts')
const { createLifeStore } = await import('../src/world/life/store.ts')
const { createPilot, intent, roomFor, stepPilot } = await import('../src/sim/pilot.ts')
const { createVehicle, VEHICLE_SPECS, vehicleFits } = await import('../src/sim/vehicle.ts')

const FREE = { boundary: [], polygons: [], circles: [] }
const DT = 1 / 60
const go = { steer: 0, throttle: 1, handbrake: false }
const brake = { steer: 0, throttle: -1, handbrake: false }
const off = { steer: 0, throttle: 0, handbrake: false }

/** A vehicle at the origin that looks north, its driver, and a way to let them drive. */
function atTheWheel(kind = 'car', world = FREE, people = []) {
  const state = createVehicle(kind, { x: 0, z: 0, heading: 0 })
  const pilot = createPilot(state)
  const drive = (input, seconds, each = () => {}) => {
    for (let t = 0; t < seconds - 1e-6; t += DT) {
      const before = state.speed
      stepPilot(pilot, state, input, DT, world, people)
      each(before)
    }
  }
  return { state, pilot, drive }
}

test('held on, the brake stops the vehicle, holds it for a moment and then reverses', () => {
  for (const kind of Object.keys(VEHICLE_SPECS)) {
    const { state, drive } = atTheWheel(kind)
    drive(go, 3)
    assert.ok(state.speed > 2, `${kind} ${state.speed}`)
    let stood = 0
    drive(brake, 12, () => (stood += state.speed === 0 ? DT : 0))
    assert.ok(stood > 0.4 && stood < 0.7, `${kind} stood for ${stood.toFixed(2)} s`)
    assert.ok(state.speed < -0.8, `${kind} does ${state.speed.toFixed(2)} m/s`)
  }
  // Pressed anew at a standstill it reverses at once.
  const { state, drive } = atTheWheel()
  drive(go, 1)
  drive(brake, 0.7)
  assert.equal(state.speed, 0)
  drive(off, 0.4)
  drive(brake, 0.4)
  assert.ok(state.speed < -0.2)
})

test('against a wall the brake backs the vehicle out at once', () => {
  const wall = { boundary: [], polygons: [[[[-20, -6], [20, -6], [20, -5], [-20, -5]]]], circles: [] }
  const { state, pilot, drive } = atTheWheel('car', wall)
  drive(go, 3)
  const at = state.z
  assert.ok(at > -5 && at < -2.5, `${at}`)
  assert.ok(!pilot.stuck)
  drive(go, 3)
  assert.ok(pilot.stuck, 'pressing on against a wall is getting nowhere')
  drive(brake, 1)
  assert.ok(state.z > at + 0.8, `backed out ${state.z - at} m in a second`)
  drive(brake, 1)
  assert.ok(!pilot.stuck)
})

test('a tap on a pedal moves the vehicle a little', () => {
  for (const [pedal, sign] of [[go, 1], [brake, -1]]) {
    const { state, drive } = atTheWheel()
    drive(pedal, DT)
    let most = 0
    drive(off, 1.5, () => (most = Math.max(most, state.speed * sign)))
    assert.ok(most > 0.4 && most < 2, `${most} m/s`)
    assert.ok(-state.z * sign > 0.2, `moved ${-state.z * sign} m`)
  }
  // While the vehicle rolls, letting go of the accelerator is letting go.
  const { state, drive } = atTheWheel()
  drive(go, 2)
  const speed = state.speed
  drive(off, 0.5)
  assert.ok(state.speed < speed)
})

test('for somebody in the way the vehicle brakes as a driver would, and stops short of them', () => {
  for (const kind of Object.keys(VEHICLE_SPECS)) {
    const { lengthM, brake: most } = VEHICLE_SPECS[kind]
    const person = { x: 0.3, z: -80 }
    const { state, drive } = atTheWheel(kind, FREE, [person])
    let hardest = 0
    drive(go, 25, (before) => (hardest = Math.max(hardest, (before - state.speed) / DT)))
    const gap = -person.z + state.z - lengthM / 2
    assert.equal(state.speed, 0, kind)
    assert.ok(gap > 0.3 && gap < 2, `${kind} stops ${gap.toFixed(2)} m short`)
    assert.ok(hardest <= most * 1.05, `${kind} brakes with ${hardest.toFixed(1)} m/s²`)
  }
})

test('whoever stands before the bumper, behind or beside can always be left', () => {
  for (const kind of Object.keys(VEHICLE_SPECS)) {
    const { lengthM, widthM } = VEHICLE_SPECS[kind]
    const places = [
      ['ahead', { x: 0, z: -(lengthM / 2 + 0.4) }, 1],
      ['touching the bumper', { x: 0.1, z: -(lengthM / 2 + 0.02) }, 1],
      ['behind', { x: 0, z: lengthM / 2 + 0.4 }, -1],
      ['at the door', { x: widthM / 2 + 0.12, z: 0 }, 0],
    ]
    for (const [where, person, side] of places) {
      for (const way of [1, -1]) {
        const { state, drive } = atTheWheel(kind, FREE, [person])
        const before = Math.hypot(person.x - state.x, person.z - state.z)
        drive({ ...go, throttle: way }, 3)
        const moved = Math.abs(state.z)
        if (way === side) assert.ok(moved < 0.05, `${kind}: somebody ${where} is driven at, ${moved.toFixed(2)} m`)
        else assert.ok(moved > 1, `${kind}: nobody can leave from somebody ${where}, ${moved.toFixed(2)} m`)
        if (side) assert.ok(Math.hypot(person.x - state.x, person.z - state.z) >= before - 0.05)
      }
    }
  }
})

test('room is looked for along the bend that the wheels lead into', () => {
  const state = { ...createVehicle('car', { x: 0, z: 0, heading: 0 }), speed: 5, steer: 0.3 }
  // On a circle of about 8 m to the right: somebody on it, and somebody straight ahead who is passed by.
  const radius = 2.55 / Math.tan(0.3)
  const angle = 0.9
  const onBend = { x: radius - Math.cos(angle) * radius, z: 1.275 - Math.sin(angle) * radius }
  assert.ok(Math.abs(roomFor(state, 1, [onBend]) - (angle * radius - 1.275 - 2.05 - 0.25)) < 0.05)
  assert.equal(roomFor(state, 1, [{ x: 0, z: -8 }]), Infinity)
  assert.equal(roomFor({ ...state, steer: 0 }, 1, [onBend]), Infinity)
  assert.ok(Math.abs(roomFor({ ...state, steer: 0 }, 1, [{ x: 0, z: -8 }]) - (8 - 2.05 - 0.25)) < 1e-6)
})

test('people take a driver who presses the pedal, or the horn, at their word', () => {
  assert.equal(intent({ speed: 0 }, 0, false), 0)
  assert.equal(intent({ speed: 0 }, 1, false), 2)
  assert.equal(intent({ speed: 0 }, -1, false), -2)
  assert.equal(intent({ speed: 0 }, 0, true), 5)
  assert.equal(intent({ speed: 9 }, -1, false), 9)
  assert.equal(intent({ speed: -3 }, -1, false), -3)
})

const store = createLifeStore(campus, [...buildBuildingViews(), ...unnumberedStructures])
/** Puts the visitor into a vehicle on the campus, among everybody who is about. */
function onCampus(fleet) {
  const { kind } = fleet
  const spec = VEHICLE_SPECS[kind]
  const state = createVehicle(kind, fleet)
  const pilot = createPilot(fleet)
  store.driving = fleet
  let touched = 0
  const drive = (input, dt = 1 / 30) => {
    stepPilot(pilot, state, input, dt, store.worldWithVehicles(fleet.id), store.people)
    const { x, z, heading, speed, steer, along, aside } = state
    Object.assign(fleet, { x, z, heading, speed, steer, along, aside, intent: intent(state, input.throttle, false) })
    store.step(dt)
    const [fx, fz] = [Math.sin(heading), -Math.cos(heading)]
    for (const person of store.people) {
      const [dx, dz] = [person.x - x, person.z - z]
      if (Math.abs(dx * fx + dz * fz) < spec.lengthM / 2 - 0.05 && Math.abs(dz * fx - dx * fz) < spec.widthM / 2 - 0.05) touched += 1
    }
    return touched
  }
  return { state, pilot, drive }
}

test('groups make way for a driver who wants to go, and take their places again', () => {
  // Those of the gatherings, which come after the 40 who walk; one of each.
  const standing = store.people.slice(40).filter(({ seatM, guard }) => seatM === 0 && guard === undefined)
  const group = standing.filter((person, index) => !standing.slice(0, index).some((other) => Math.hypot(other.x - person.x, other.z - person.z) < 3))
  assert.ok(group.length >= 8, `${group.length}`)
  let passed = 0
  for (const person of group) {
    const at = { x: person.x, z: person.z }
    // A car that looks at them from close by, wherever it has room to go on behind them.
    for (let turn = 0; turn < 12; turn += 1) {
      const heading = (turn / 12) * Math.PI * 2
      const pose = { x: at.x - Math.sin(heading) * 4, z: at.z + Math.cos(heading) * 4, heading }
      const world = store.worldWithVehicles('own-car')
      const along = (metres) => ({ ...pose, x: pose.x + Math.sin(heading) * metres, z: pose.z - Math.cos(heading) * metres })
      if (![0, 2, 4, 6, 8].every((metres) => vehicleFits(world, 'car', along(metres)))) continue
      if (store.people.some(({ x, z }) => Math.hypot(x - pose.x, z - pose.z) < 2.6)) continue
      const fleet = Object.assign(store.summon('car', [at.x, at.z]), pose)
      const { state, drive } = onCampus(fleet)
      let touched = 0
      for (let t = 0; t < 9 && Math.hypot(state.x - pose.x, state.z - pose.z) < 7; t += 1 / 30) touched = drive(go)
      assert.equal(touched, 0)
      assert.ok(Math.hypot(state.x - pose.x, state.z - pose.z) >= 7, 'nobody made way')
      passed += 1
      // Off with the car, and everybody comes back.
      store.driving = null
      Object.assign(fleet, { x: 5000, z: 5000, speed: 0, intent: undefined })
      for (let t = 0; t < 25; t += 1 / 30) store.step(1 / 30)
      assert.ok(Math.hypot(person.x - at.x, person.z - at.z) < 0.7, `${Math.hypot(person.x - at.x, person.z - at.z).toFixed(2)} m from their place`)
      break
    }
  }
  assert.ok(passed >= 5, `${passed} groups could be driven at`)
})

test('six visitors who drive about at random touch nobody and always get away', () => {
  let seed = 4711
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const { minX, minZ, widthM, depthM } = campus.meta.extent
  let km = 0
  let rescued = 0
  for (const kind of ['car', 'motorbike', 'rickshaw', 'bus', 'bicycle', 'car']) {
    const fleet = store.summon(kind, [minX + random() * widthM, minZ + random() * depthM])
    let wheel = onCampus(fleet)
    let steer = 0
    let still = 0
    for (let t = 0; t < 30; t += 1 / 30) {
      if (random() < 1 / 45) steer = random() < 0.45 ? 0 : random() < 0.5 ? -1 : 1
      const from = [wheel.state.x, wheel.state.z]
      assert.equal(wheel.drive({ ...go, steer }), 0, `${kind} touches somebody`)
      km += Math.hypot(wheel.state.x - from[0], wheel.state.z - from[1]) / 1000
      still = Math.abs(wheel.state.speed) < 0.1 ? still + 1 / 30 : 0
      if (still < 1.2) continue
      // Up against something: back out this way and that, as anybody would. If all fails there is the button.
      const at = [wheel.state.x, wheel.state.z]
      const away = () => Math.hypot(wheel.state.x - at[0], wheel.state.z - at[1]) > 1.5
      for (let tried = 0; !away(); tried += 1 / 30) {
        const [turn, throttle] = [[0, -1], [1, -1], [-1, -1], [0, 1], [1, 1], [-1, 1]][Math.floor(tried / 2) % 6]
        assert.equal(wheel.drive({ steer: turn, throttle, handbrake: false }), 0, `${kind} touches somebody`)
        if (tried < 12) continue
        assert.ok(wheel.pilot.stuck, `${kind} does not get away from ${at.map((value) => value.toFixed(1))}, and nobody notices`)
        const { x, z } = wheel.state
        const pose = store.place(fleet, [x, z])
        assert.ok(vehicleFits(store.worldWithVehicles(fleet.id), kind, pose), 'back on the road, clear of everything')
        wheel = onCampus(fleet)
        rescued += 1
        break
      }
      still = 0
    }
  }
  store.driving = null
  assert.ok(km > 0.5, `${km.toFixed(2)} km`)
  assert.ok(rescued <= 3, `the button was needed ${rescued} times`)
})
