import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { moveCircle } from '../src/data/collision.ts'

const square = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const RADIUS = 0.4
const world = (extra = {}) => ({ boundary: square(-50, -50, 50, 50), polygons: [], circles: [], ...extra })
const block = [square(0, -10, 10, 10)]
const near = (actual, expected, tolerance = 0.01) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`)

test('open ground movement is unchanged', () => {
  assert.deepEqual(moveCircle(world(), [1, 1], [0, 0], RADIUS), [1, 1])
  const [x, z] = moveCircle(world(), [1, 1], [3, -2], RADIUS)
  near(x, 4)
  near(z, -1)
})

test('walls stop the circle and do not tunnel on large deltas, in either winding', () => {
  for (const polygon of [block, [[...block[0]].reverse()]]) {
    const [x, z] = moveCircle(world({ polygons: [polygon] }), [-5, 0], [40, 0], RADIUS)
    near(x, -RADIUS)
    near(z, 0)
  }
  const thin = [square(0, -10, 0.05, 10)]
  near(moveCircle(world({ polygons: [thin] }), [-5, 0], [30, 0], RADIUS)[0], -RADIUS)
})

test('motion slides along a wall', () => {
  const [x, z] = moveCircle(world({ polygons: [block] }), [-1, 0], [3, 3], RADIUS)
  near(x, -RADIUS)
  near(z, 3, 0.2)
})

test('concave corners hold', () => {
  const corner = [[[0, -10], [2, -10], [2, 2], [-10, 2], [-10, 0], [0, 0]]]
  const [x, z] = moveCircle(world({ polygons: [corner] }), [-5, -5], [20, 20], RADIUS)
  assert.ok(x <= -RADIUS + 0.01 && z <= -RADIUS + 0.01, `${x},${z}`)
})

test('courtyards are walkable inside but cannot be entered or left through walls', () => {
  const ring = [square(-10, -10, 10, 10), square(-5, -5, 5, 5)]
  const courtyard = world({ polygons: [ring] })
  near(moveCircle(courtyard, [0, 0], [100, 0], RADIUS)[0], 5 - RADIUS)
  near(moveCircle(courtyard, [-20, 0], [100, 0], RADIUS)[0], -10 - RADIUS)
})

test('the boundary contains the walker', () => {
  near(moveCircle(world(), [0, 0], [500, 0], RADIUS)[0], 50 - RADIUS)
})

test('obstacle circles block and deflect', () => {
  const circles = [{ x: 5, z: 0, r: 0.5 }]
  near(moveCircle(world({ circles }), [0, 0], [10, 0], RADIUS)[0], 5 - 0.5 - RADIUS)
  const [x, z] = moveCircle(world({ circles }), [0, 0.3], [10, 0], RADIUS)
  assert.ok(x > 6 && z > 0.3, `should pass around: ${x},${z}`)
})

test('the generated campus keeps a random walk from the spawn out of buildings', () => {
  const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
  const campus = read('data/generated/campus.json')
  const details = read('data/generated/site-details.json')
  const real = {
    boundary: campus.boundary,
    polygons: [...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons),
    circles: details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.35 })),
  }
  let position = [details.spawn.x, details.spawn.z]
  assert.deepEqual(moveCircle(real, position, [0, 0.01], RADIUS), [position[0], position[1] + 0.01])
  const inside = ([x, z], ring) =>
    ring.reduce((hit, [xi, zi], i) => {
      const [xj, zj] = ring.at(i - 1)
      return zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi ? !hit : hit
    }, false)
  for (let step = 0; step < 300; step += 1) {
    const angle = Math.floor(step / 15) * 2.4
    position = moveCircle(real, position, [Math.cos(angle) * 3, Math.sin(angle) * 3], RADIUS)
    assert.ok(inside(position, real.boundary))
    for (const [outer, ...holes] of real.polygons) {
      assert.ok(!inside(position, outer) || holes.some((hole) => inside(position, hole)), `inside a building at ${position}`)
    }
  }
})
