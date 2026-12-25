import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import './ts-resolve.mjs'
import { validateLandmarks } from '../scripts/validate-landmarks.mjs'

const { landmarks, landmarkSolids, medianPalms } = await import('../src/data/landmarks.ts')
const { moveCircle } = await import('../src/data/collision.ts')
const { vehicleFits } = await import('../src/sim/vehicle.ts')

const campus = JSON.parse(readFileSync(resolve(import.meta.dirname, '../data/generated/campus.json'), 'utf8'))
const solids = landmarkSolids()
const world = {
  boundary: campus.boundary,
  polygons: [...[...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons), ...solids.polygons],
  circles: solids.circles,
}
const gate = landmarks.structures.find((item) => item.kind === 'gate')
const out = [Math.sin(gate.heading), -Math.cos(gate.heading)]

/** Walks from `from` straight to `to` and says whether the walker got there. */
const walks = (from, to) => {
  const end = moveCircle(world, from, [to[0] - from[0], to[1] - from[1]], 0.35)
  return Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.2
}
const add = (point, direction, distance) => [point[0] + direction[0] * distance, point[1] + direction[1] * distance]
/** Two points on either side of `middle`, across a wall running along `along`. */
const across = (middle, along, distance) => {
  const length = Math.hypot(...along)
  const normal = [-along[1] / length, along[0] / length]
  return [add(middle, normal, -distance), add(middle, normal, distance)]
}

test('the landmark data passes its validator', () => {
  assert.deepEqual(validateLandmarks(landmarks, campus), [])
})

test('the validator rejects broken landmark data', () => {
  const broken = (change) => {
    const copy = structuredClone(landmarks)
    change(copy, Object.fromEntries(copy.structures.map((item) => [item.id, item])))
    return validateLandmarks(copy, campus).join('\n')
  }
  assert.match(broken((file) => (file.lines[0].id = file.surfaces[0].id)), /duplicate id/)
  assert.match(broken((file, byId) => (byId['globe-obelisk'].x = 900)), /outside the campus boundary/)
  const [x, z] = campus.buildings[0].anchor
  assert.match(broken((file, byId) => Object.assign(byId['globe-obelisk'], { x, z })), /overlaps building/)
  assert.match(broken((file, byId) => (byId['globe-obelisk'].widthM = 400)), /width and depth/)
  assert.match(broken((file, byId) => (byId['main-gate'].openings[0][1] -= 4)), /not on a mapped entry road/)
  for (const kind of ['tractor', 'motorbike', 'bicycle', 'rickshaw']) {
    assert.match(broken((file) => (file.life.parking[0].kind = kind)), /only a car or a bus/)
  }
  // A motorbike may stand in front of the gate but not behind it, nor anywhere else.
  const bike = landmarks.life.parking.findIndex((spot) => spot.kind === 'motorbike')
  for (const place of [{ x: 318, z: 30 }, { x: 2, z: 26 }, { x: 364, z: -60 }]) {
    assert.match(broken((file) => Object.assign(file.life.parking[bike], place)), /motorbikes outside the gate/)
  }
  assert.match(broken((file) => file.life.replacedFootways.push('way/1')), /not a mapped campus footway/)
})

test('both gate openings are free and the pillars are not', () => {
  for (const opening of gate.openings) {
    assert.ok(walks(add(opening, out, 9), add(opening, out, -9)), `opening at ${opening}`)
    for (let step = -6; step <= 6; step += 1) {
      const [x, z] = add(opening, out, step)
      const heading = Math.atan2(out[0], -out[1])
      assert.ok(vehicleFits({ boundary: [], ...solids }, 'bus', { x, z, heading }), `bus at ${x.toFixed(1)}, ${z.toFixed(1)}`)
    }
  }
  const centre = [gate.x, gate.z]
  assert.ok(!walks(add(centre, out, 9), add(centre, out, -9)), 'walked through the middle pillar')
})

test('the solid landmarks cannot be walked into', () => {
  for (const id of ['globe-obelisk', 'dome-pavilion', 'water-channel', 'plaza-letters-platform', 'net-1', 'shed-football']) {
    const item = landmarks.structures.find((each) => each.id === id)
    const ahead = [Math.sin(item.heading), -Math.cos(item.heading)]
    assert.ok(!walks(add([item.x, item.z], ahead, item.depthM / 2 + 1.5), [item.x, item.z]), id)
  }
  for (const id of ['sight-wall', 'avenue-north-wall', 'avenue-north-wall-east']) {
    const [a, b] = landmarks.lines.find((line) => line.id === id).points
    const [from, to] = across([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [b[0] - a[0], b[1] - a[1]], 1.5)
    assert.ok(!walks(from, to), id)
  }
})

test('each sports fence has a way in, and only there', () => {
  for (const id of ['football-fence', 'court-fence']) {
    const points = landmarks.lines.find((line) => line.id === id).points
    const [start, end] = [points[0], points[points.length - 1]]
    const along = [start[0] - end[0], start[1] - end[1]]
    const gap = Math.hypot(...along)
    assert.ok(gap >= 1.8 && gap <= 4, `${id} gap is ${gap.toFixed(1)} m`)
    const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]
    const [from, to] = across(middle, along, 2)
    assert.ok(walks(from, to), `${id}: the gap is blocked`)
    const beside = add(middle, along, 8 / gap)
    const [outside, inside] = across(beside, along, 2)
    assert.ok(!walks(outside, inside), `${id}: walked through the fence`)
  }
  for (const id of ['court-divider-1', 'court-divider-2']) {
    const [a, b] = landmarks.lines.find((line) => line.id === id).points
    const along = [b[0] - a[0], b[1] - a[1]]
    const beside = add(a, along, -1.2 / Math.hypot(...along))
    const [from, to] = across(beside, along, 2)
    assert.ok(walks(from, to), `${id}: no way past`)
  }
})

test('median palms are evenly spaced, centred and solid', () => {
  for (const line of landmarks.lines.filter((item) => item.kind === 'palm-median')) {
    const palms = medianPalms(line)
    const [a, b] = line.points
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    assert.equal(palms.length, Math.floor(length / line.spacingM))
    const first = Math.hypot(palms[0][0] - a[0], palms[0][1] - a[1])
    const last = Math.hypot(palms.at(-1)[0] - b[0], palms.at(-1)[1] - b[1])
    assert.ok(Math.abs(first - last) < 0.01 && first >= line.spacingM / 2 - 0.01)
    for (const [x, z] of palms) assert.ok(solids.circles.some((circle) => circle.x === x && circle.z === z))
  }
})
