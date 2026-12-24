import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildSiteDetails } from '../scripts/generate-site-details.mjs'
import { porticoForecourts } from '../scripts/site-geometry.mjs'
import { validateAppearance, validateDetails } from '../scripts/validate-details.mjs'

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
