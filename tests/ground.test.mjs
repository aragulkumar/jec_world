// Height of the ground under feet and wheels: every place takes the highest flat layer drawn there.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { groundLevel, AVENUE_Y, FORECOURT_ROAD_Y, ROAD_Y } = await import('../src/world/ground/level.ts')
const { AREA_LAYER_Y, ROAD_LAYER_Y } = await import('../src/world/config.ts')
const { campus } = await import('../src/data/campus.ts')
const { inRing } = await import('../src/world/furniture.ts')
const { forecourtRing, PAVED } = await import('../src/world/landmarks/replaced.ts')

const middle = (ring) => ring.reduce(([sx, sz], [px, pz]) => [sx + px / ring.length, sz + pz / ring.length], [0, 0])

test('roads, avenue and paving lie at their own heights, open ground at 0', () => {
  assert.equal(groundLevel(-400, -300), 0, 'nothing is drawn there')
  for (const ring of PAVED) if (inRing(...middle(ring), ring)) assert.ok(groundLevel(...middle(ring)) >= AVENUE_Y)
  assert.ok(groundLevel(...middle(forecourtRing(campus))) >= FORECOURT_ROAD_Y)
  assert.ok(AVENUE_Y > ROAD_LAYER_Y.service && ROAD_Y < ROAD_LAYER_Y.service)
})

test('no place is lower than an area drawn there', () => {
  let checked = 0
  for (const { kind, polygons } of campus.areas) {
    for (const [ring] of polygons) {
      const [x, z] = middle(ring)
      if (!inRing(x, z, ring)) continue
      checked += 1
      const y = groundLevel(x, z)
      assert.ok(y >= Math.min(AREA_LAYER_Y[kind], AREA_LAYER_Y.park - 0.02) - 1e-9 || y === 0, `${kind} at ${x.toFixed(0)}, ${z.toFixed(0)}: ${y}`)
    }
  }
  assert.ok(checked >= 5, `${checked}`)
})

test('all of it stays low enough to step on', () => {
  let highest = 0
  for (let x = -300; x <= 330; x += 7) for (let z = -300; z <= 300; z += 7) highest = Math.max(highest, groundLevel(x, z))
  assert.ok(highest > 0.05 && highest < 0.21, `${highest}`)
})
