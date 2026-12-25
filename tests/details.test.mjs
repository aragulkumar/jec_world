import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildSiteDetails } from '../scripts/generate-site-details.mjs'
import { porticoForecourts } from '../scripts/site-geometry.mjs'
import { validateAppearance, validateDetails } from '../scripts/validate-details.mjs'
import './ts-resolve.mjs'

const { buildArcade } = await import('../src/world/buildings/arcade.ts')
const { Solid } = await import('../src/world/buildings/solid.ts')

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const appearance = read('data/appearance.json')
const details = read('data/generated/site-details.json')

test('appearance covers exactly the 18 buildings with valid styles', () => {
  assert.equal(Object.keys(appearance.buildings).length, 18)
  assert.deepEqual(validateAppearance(appearance, campus), [])
  const photo = Object.entries(appearance.buildings).filter(([, item]) => item.evidence === 'photo')
  assert.deepEqual(photo.map(([id]) => id).sort(), ['relation/14231039', 'way/1067904814'])
})

test('the validator rejects looks that do not fit the video or the wall', () => {
  const id = 'way/1067904824'
  const broken = (change) => {
    const copy = structuredClone(appearance)
    change(copy.buildings[id])
    return validateAppearance(copy, campus)
  }
  assert.match(broken((item) => (item.seenAt = [])).join(), /seenAt/)
  assert.match(broken((item) => (item.seenAt = [90])).join(), /outside the video/)
  assert.match(broken((item) => (item.arcade.runs[1].bays = 30)).join(), /bays of/)
  assert.match(broken((item) => (item.arcade.runs[0].door = 2)).join(), /door outside/)
  assert.match(broken((item) => (item.topM = 9)).join(), /topM/)
})

/** Low-detail budget for all buildings together is 55,000; the arcade blocks may use this much each. */
const ARCADE_TRIANGLES = 1500

test('arcade blocks stay on their footprint, reach the stated height and keep to the budget', () => {
  const numbers = new Map(read('data/buildings.json').buildings.map((record) => [record.osm_id, record.number]))
  for (const [id, item] of Object.entries(appearance.buildings)) {
    if (!item.arcade) continue
    const { polygons } = campus.buildings.find((building) => building.id === id)
    const parts = { solid: new Solid(), finials: [], signs: [], obstacles: [] }
    const { levels, levelM } = item
    buildArcade({ id, number: numbers.get(id), polygons, levels, levelM, style: appearance.styles[item.style], look: item.arcade, fine: false }, parts)
    const geometry = parts.solid.build()
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    const reach = (item.arcade.porch?.depthM ?? 0) + 0.7
    const ring = polygons.flatMap((polygon) => polygon[0])
    for (const [axis, index] of [['x', 0], ['z', 1]]) {
      const values = ring.map((point) => point[index])
      assert.ok(min[axis] > Math.min(...values) - reach && max[axis] < Math.max(...values) + reach, `${id} leaves its footprint`)
    }
    assert.ok(min.y >= 0 && Math.abs(max.y - item.topM) < 0.15, `${id} is ${max.y.toFixed(2)} m tall, topM says ${item.topM}`)
    assert.ok(geometry.index.count / 3 < ARCADE_TRIANGLES, `${id} has ${geometry.index.count / 3} triangles`)
  }
})

test('generated site details are deterministic and current', () => {
  assert.deepEqual(buildSiteDetails(), details)
})

test('placements avoid buildings, roads, track, wetland and stay inside the boundary', () => {
  assert.deepEqual(validateDetails(details, campus, appearance), [])
  assert.ok(details.trees.length > 100 && details.trees.length <= 900)
  assert.ok(details.lamps.length > 10)
  assert.ok(details.shrubs.length <= 1500)
  assert.equal(details.gates.length, 2)
  assert.ok(details.wetlands[0].polygons.length > 0)
})

test('the validator rejects a tree placed on a building', () => {
  const [x, z] = campus.buildings[0].anchor
  const bad = { ...details, trees: [{ x, z, kind: 'palm', scale: 1 }] }
  assert.equal(validateDetails(bad, campus, appearance).length, 1)
})

test('both portico forecourts are at least 35 m by 30 m and empty', () => {
  const courts = porticoForecourts(campus, appearance)
  assert.deepEqual(courts.map((court) => court.id).sort(), ['relation/14231039', 'way/1067904814'])
  const placed = [...details.trees, ...details.shrubs, ...details.lamps]
  for (const { mid, normal, id } of courts) {
    // Measured here independently of the generator's own rectangle helper.
    const inside = placed.filter(({ x, z }) => {
      const forward = (x - mid[0]) * normal[0] + (z - mid[1]) * normal[1]
      const side = (x - mid[0]) * normal[1] - (z - mid[1]) * normal[0]
      return forward >= 0 && forward <= 30 && Math.abs(side) <= 17.5
    })
    assert.deepEqual(inside, [], `${id} forecourt`)
  }
})
