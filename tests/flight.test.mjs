import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import './ts-resolve.mjs'
import { lineDistance, pointInRing } from '../scripts/site-geometry.mjs'

const flight = await import('../src/sim/flight.ts')
const { landmarks, footprint } = await import('../src/data/landmarks.ts')
const { ORBIT_LIMITS, TOUR_S, OPENING_S, STILL_S } = flight

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const { buildings: looks } = read('data/appearance.json')
const floors = new Map(read('data/buildings.json').buildings.map((record) => [record.osm_id, record.floors ?? 3]))
const buildings = [...campus.buildings, ...campus.unnumberedBuildings].map((geometry) => ({ id: geometry.id, geometry, heightM: looks[geometry.id]?.topM ?? floors.get(geometry.id) * 3.2 + 0.9 }))
const shots = flight.tourShots(landmarks, buildings)

const overview = flight.toPose({ target: [0, 0, 0], azimuth: 0.63, polar: 0.89, distance: 950 })
/** Where a visitor might be when they press the button. */
const starts = {
  overview,
  close: flight.toPose({ target: [-150, 6, -18], azimuth: -1.4, polar: 1.5, distance: 55 }),
  behind: flight.toPose({ target: [200, 0, 250], azimuth: -2.9, polar: 0.2, distance: 2000 }),
}
const samples = (plan, step = 1 / 30) => Array.from({ length: Math.ceil(plan.durationS / step) + 1 }, (_, i) => ({ t: i * step, ...plan.at(i * step) }))
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const near = (a, b, within, message) => assert.ok(gap(a, b) <= within, `${message ?? ''} ${a} vs ${b}`)

test('poses and orbits convert both ways', () => {
  for (const pose of Object.values(starts)) near(flight.toPose(flight.toOrbit(pose)).position, pose.position, 1e-6)
  const south = flight.toPose({ target: [0, 0, 0], azimuth: 0, polar: Math.PI / 2, distance: 10 })
  near(south.position, [0, 0, 10], 1e-9)
})

test('the opening is skipped with reduced motion, and by ?debug unless asked for', () => {
  assert.equal(flight.openingWanted('', false), true)
  assert.equal(flight.openingWanted('?share=1', false), true)
  assert.equal(flight.openingWanted('', true), false)
  assert.equal(flight.openingWanted('?debug', false), false)
  assert.equal(flight.openingWanted('?debug&opening', false), true)
  assert.equal(flight.openingWanted('?debug&opening', true), false)
})

test('the opening raises the campus from its plan and glides to the overview', () => {
  const plan = flight.planFlight('opening', { from: overview, overview, shots, reducedMotion: false })
  assert.equal(plan.durationS, OPENING_S)
  const all = samples(plan)
  assert.equal(all[0].rise, 0)
  assert.equal(all.at(-1).rise, 1)
  assert.ok(flight.toOrbit(all[0].pose).polar < 0.25, 'starts looking down on the plan')
  near(all.at(-1).pose.position, overview.position, 1e-6)
  for (let i = 1; i < all.length; i += 1) {
    assert.ok(all[i].rise >= all[i - 1].rise, 'never sinks')
    assert.ok(gap(all[i].pose.position, all[i - 1].pose.position) < 40, `jump at ${all[i].t}`)
  }
})

test('the tour takes about 45 s, starts where the camera is and ends on the overview', () => {
  assert.equal(TOUR_S, 45)
  for (const [name, from] of Object.entries(starts)) {
    const plan = flight.planFlight('tour', { from, overview, shots, reducedMotion: false })
    assert.equal(plan.durationS, TOUR_S)
    near(plan.at(0).pose.position, from.position, 1e-6, name)
    near(plan.at(TOUR_S).pose.position, overview.position, 1e-6, name)
    near(plan.at(TOUR_S + 5).pose.position, overview.position, 1e-6, name)
    for (const shot of shots) near(plan.at(shot.t).pose.position, flight.toPose(shot).position, 1e-6, `${name} ${shot.name}`)
  }
  assert.deepEqual(
    shots.map((shot) => shot.name),
    ['gate', 'avenue', 'avenue-end', 'plaza', 'dome', 'blue', 'courts', 'university', 'turf'],
  )
})

test('the tour moves smoothly and control can be taken back at any instant', () => {
  const { minX, maxX, minZ, maxZ } = campus.meta.extent
  for (const [name, from] of Object.entries(starts)) {
    const all = samples(flight.tourPlan(from, overview, shots))
    for (let i = 0; i < all.length; i += 1) {
      const { t, pose } = all[i]
      const orbit = flight.toOrbit(pose)
      assert.ok(orbit.distance >= ORBIT_LIMITS.minDistance - 1e-6 && orbit.distance <= ORBIT_LIMITS.maxDistance, `${name} distance at ${t}`)
      assert.ok(orbit.polar >= ORBIT_LIMITS.minPolar - 1e-6 && orbit.polar <= ORBIT_LIMITS.maxPolar, `${name} tilt at ${t}`)
      const [x, y, z] = pose.target
      assert.ok(y >= 0 && y <= ORBIT_LIMITS.maxTargetY, `${name} target height at ${t}`)
      assert.ok(x >= minX - 80 && x <= maxX + 80 && z >= minZ - 80 && z <= maxZ + 80, `${name} target at ${t}`)
      if (i === 0) continue
      const turn = Math.abs(Math.atan2(Math.sin(orbit.azimuth - flight.toOrbit(all[i - 1].pose).azimuth), Math.cos(orbit.azimuth - flight.toOrbit(all[i - 1].pose).azimuth)))
      assert.ok(turn < 1.2 / 30, `${name} spins at ${t}`)
      // Between the shots it flies like a drone; only the way there and back is fast.
      if (t > shots[0].t + 0.1 && t < shots.at(-1).t) {
        const speed = gap(pose.position, all[i - 1].pose.position) * 30
        assert.ok(speed < 70, `${name} ${speed.toFixed(0)} m/s at ${t}`)
      }
    }
    // Starting and stopping are gentle.
    assert.ok(gap(all[1].pose.position, all[0].pose.position) < 1, `${name} starts with a jerk`)
    assert.ok(gap(all.at(-2).pose.position, all.at(-1).pose.position) < 1, `${name} stops with a jerk`)
  }
})

test('the camera flies clear of buildings, landmarks and trees', () => {
  const masses = [
    ...buildings.flatMap((building) => building.geometry.polygons.map((polygon) => ({ name: building.id, ring: polygon[0], // topM already is the highest point drawn; the others may carry roof parts above their walls.
      top: looks[building.id]?.topM ?? building.heightM + 4 }))),
    ...landmarks.structures.map((item) => ({ name: item.id, ring: footprint(item), top: item.heightM })),
  ]
  for (const [name, from] of Object.entries(starts)) {
    for (const { t, pose } of samples(flight.tourPlan(from, overview, shots), 0.1)) {
      if (t < shots[0].t || t > shots.at(-1).t) continue
      const [x, y, z] = pose.position
      assert.ok(y >= 18, `${name} too low at ${t.toFixed(1)}: ${y.toFixed(1)}`)
      for (const mass of masses) {
        const close = pointInRing([x, z], mass.ring) || lineDistance([x, z], [...mass.ring, mass.ring[0]]) < 6
        assert.ok(!close || y > mass.top + 5, `${name} flies into ${mass.name} at ${t.toFixed(1)}`)
      }
    }
  }
})

test('a narrow screen stands further back, within the same limits and as clear', () => {
  const [wide, narrow] = [flight.fitShots(shots, 16 / 9), flight.fitShots(shots, 390 / 844)]
  assert.deepEqual(wide, shots)
  assert.ok(narrow.every((shot, i) => shot.distance > shots[i].distance * 1.5))
  for (const { pose } of samples(flight.tourPlan(overview, overview, narrow), 0.1)) {
    const orbit = flight.toOrbit(pose)
    assert.ok(orbit.distance >= ORBIT_LIMITS.minDistance && orbit.distance <= ORBIT_LIMITS.maxDistance)
    assert.ok(orbit.polar >= ORBIT_LIMITS.minPolar && orbit.polar <= ORBIT_LIMITS.maxPolar && pose.position[1] >= 18)
  }
})

test('every shot looks at its subject from the side the video shows', () => {
  const byName = Object.fromEntries(shots.map((shot) => [shot.name, { ...shot, ...flight.toPose(shot) }]))
  const gate = landmarks.structures.find((item) => item.id === 'main-gate')
  const out = [Math.sin(gate.heading), -Math.cos(gate.heading)]
  assert.ok((byName.gate.position[0] - gate.x) * out[0] + (byName.gate.position[2] - gate.z) * out[1] > 40, 'gate is seen from outside')
  for (const name of ['avenue', 'avenue-end']) {
    assert.ok(byName[name].position[0] > byName[name].target[0] + 40, `${name} looks west`)
    const median = landmarks.lines.find((line) => line.id === 'avenue-median')
    assert.ok(lineDistance([byName[name].target[0], byName[name].target[2]], median.points) < 1, `${name} follows the avenue`)
  }
  const obelisk = landmarks.structures.find((item) => item.id === 'globe-obelisk')
  assert.ok(Math.hypot(byName.plaza.target[0] - obelisk.x, byName.plaza.target[2] - obelisk.z) < 40)
  assert.ok(byName.plaza.position[0] > byName.plaza.target[0] + 60, 'plaza is seen from its east end')
  const dome = landmarks.structures.find((item) => item.id === 'dome-pavilion')
  near([byName.dome.target[0], 0, byName.dome.target[2]], [dome.x, 0, dome.z], 0.1)
  const blue = buildings.find((building) => building.id === 'way/1067904819')
  const face = Math.max(...blue.geometry.polygons[0][0].map((point) => point[0]))
  assert.ok(Math.abs(byName.blue.target[0] - face) < 25 && byName.blue.position[0] > face + 30, 'Blue Building is seen from the plaza')
  assert.ok(byName.courts.target[0] > -110 && byName.courts.target[0] < -65 && byName.courts.target[2] > 98 && byName.courts.target[2] < 180, 'courts')
  assert.ok(byName.university.position[0] > byName.university.target[0] + 60, 'University Building is seen from its porch')
  const turf = landmarks.surfaces.find((item) => item.id === 'football-turf')
  assert.ok(pointInRing([byName.turf.target[0], byName.turf.target[2]], turf.polygon))
})

test('every shot keeps the horizon near the top, and captions name the place', () => {
  for (const shot of shots) {
    // The orbit camera has a vertical field of view of 38 degrees.
    const horizon = 0.5 - Math.tan(Math.PI / 2 - shot.polar) / (2 * Math.tan((19 * Math.PI) / 180))
    assert.ok(horizon > 0.12 && horizon < 0.18, `${shot.name} horizon at ${horizon.toFixed(2)}`)
  }
  const plan = flight.planFlight('tour', { from: overview, overview, shots, reducedMotion: false })
  const seen = []
  for (const { caption } of samples(plan, 0.1)) if (seen.at(-1) !== caption) seen.push(caption)
  assert.deepEqual(seen, [null, 'Main gate', 'Avenue', 'Plaza', 'Blue Building', 'Sports courts', 'University Building', 'Sports courts', null])
  assert.equal(plan.at(0).caption, null)
  assert.equal(plan.at(TOUR_S).caption, null)
})

test('with reduced motion the tour is a few still views that end on the overview', () => {
  const plan = flight.planFlight('tour', { from: starts.close, overview, shots, reducedMotion: true })
  const views = []
  for (const { pose } of samples(plan, 0.5)) if (!views.length || gap(views.at(-1).position, pose.position) > 1e-9) views.push(pose)
  assert.equal(views.length, 6)
  assert.equal(plan.durationS, views.length * STILL_S)
  near(views.at(-1).position, overview.position, 1e-6)
  assert.equal(flight.planFlight('opening', { from: overview, overview, shots, reducedMotion: true }).durationS, 0)
})
