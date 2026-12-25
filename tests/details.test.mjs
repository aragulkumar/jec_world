import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import './ts-resolve.mjs'
import { buildSiteDetails } from '../scripts/generate-site-details.mjs'
import { inForecourt, lineDistance, pointInRing, porchAreas, porticoForecourts } from '../scripts/site-geometry.mjs'
import { validateAppearance, validateDetails } from '../scripts/validate-details.mjs'
import './ts-resolve.mjs'

const { buildArcade } = await import('../src/world/buildings/arcade.ts')
const { Solid } = await import('../src/world/buildings/solid.ts')

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const appearance = read('data/appearance.json')
const details = read('data/generated/site-details.json')
const marks = read('data/landmarks.json')
const { footprint, landmarkSolids } = await import('../src/data/landmarks.ts')
const { moveCircle } = await import('../src/data/collision.ts')
const planted = new Set(marks.planting.planters.map(([x, z]) => `${x},${z}`))
const isPlanter = ({ x, z }) => planted.has(`${x},${z}`)

test('appearance covers exactly the 18 buildings and the glass building with valid styles', () => {
  assert.equal(Object.keys(appearance.buildings).length, 20)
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
  assert.match(broken((item) => (item.arcade.runs[1].stair = true)).join(), /only towers/)
  assert.match(broken((item) => (item.arcade.finials = true)).join(), /unknown finials/)
  assert.match(broken((item) => (item.arcade.porch.columns = [0, 9])).join(), /columns outside/)
  assert.match(broken((item) => (item.arcade.stepAfter = 4)).join(), /stepAfter must fall/)
  assert.match(broken((item) => (item.arcade.sheds = [{ from: 0.5, to: 0.4, riseM: 3 }])).join(), /shed out of range/)
  assert.match(broken((item) => (item.arcade.left.stripes = 'blue')).join(), /not a hex colour/)
})

/** Low-detail budget for all buildings together is 55,000; the arcade blocks may use this much each. */
const ARCADE_TRIANGLES = 1900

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

test('the portico forecourts are at least 35 m by 30 m, open but for the planter rows', () => {
  const courts = porticoForecourts(campus, appearance)
  for (const id of ['relation/14231039', 'way/1067904814']) assert.ok(courts.some((court) => court.id === id), id)
  const placed = [...details.trees, ...details.shrubs, ...details.lamps]
  for (const { mid, normal, id } of courts) {
    // Measured here independently of the generator's own rectangle helper.
    const inside = placed.filter((item) => {
      const forward = (item.x - mid[0]) * normal[0] + (item.z - mid[1]) * normal[1]
      const side = (item.x - mid[0]) * normal[1] - (item.z - mid[1]) * normal[0]
      return forward >= 0 && forward <= 30 && Math.abs(side) <= (isPlanter(item) ? 9 : 17.5)
    })
    assert.deepEqual(inside, [], `${id} forecourt`)
  }
})

test('nothing grows on turf, courts, structures, medians or in the gate openings', () => {
  const placed = [...details.trees, ...details.shrubs, ...details.lamps]
  const grounds = [...marks.surfaces.map((item) => item.polygon), ...marks.structures.map(footprint)]
  const medians = marks.lines.filter((line) => line.kind === 'palm-median')
  const gate = marks.structures.find((item) => item.kind === 'gate')
  for (const { x, z } of placed) {
    assert.ok(!grounds.some((ring) => pointInRing([x, z], ring)), `planted on a landmark at ${x}, ${z}`)
    assert.ok(medians.every((line) => lineDistance([x, z], line.points) > line.widthM / 2), `on a median at ${x}, ${z}`)
    for (const opening of gate.openings) assert.ok(Math.hypot(x - opening[0], z - opening[1]) > 6, `in the gate at ${x}, ${z}`)
  }
})

test('planters line both long sides of the two plaza halves; only they stand on the open paving', () => {
  assert.equal(details.trees.filter(isPlanter).length, marks.planting.planters.length)
  const obelisk = marks.structures.find((item) => item.kind === 'obelisk')
  const [east, south] = [Math.sin(obelisk.heading), -Math.cos(obelisk.heading)]
  const quarters = [0, 0, 0, 0]
  for (const [x, z] of marks.planting.planters) {
    const u = (x - obelisk.x) * east + (z - obelisk.z) * south
    const v = -(x - obelisk.x) * south + (z - obelisk.z) * east
    quarters[(u > 0 ? 1 : 0) + (v > 0 ? 2 : 0)] += 1
  }
  assert.ok(quarters.every((count) => count >= 8), `${quarters}`)
  for (const tree of details.trees) {
    if (marks.clearings.some((ring) => pointInRing([tree.x, tree.z], ring))) assert.ok(isPlanter(tree), `tree on the paving at ${tree.x}, ${tree.z}`)
  }
  for (const shrub of details.shrubs) assert.ok(!marks.clearings.some((ring) => pointInRing([shrub.x, shrub.z], ring)))
})

test('the walk starts on the plaza with a clear way towards the CSE door', () => {
  const solids = landmarkSolids()
  const world = {
    boundary: campus.boundary,
    polygons: [...[...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons), ...solids.polygons],
    circles: [...solids.circles, ...details.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale }))],
  }
  const { x, z, heading } = details.spawn
  const ahead = [Math.sin(heading) * 25, -Math.cos(heading) * 25]
  const end = moveCircle(world, [x, z], ahead, 0.35)
  assert.ok(Math.hypot(end[0] - x - ahead[0], end[1] - z - ahead[1]) < 0.2, `stopped at ${end}`)
})

test('the ground south of the avenue is wild green', () => {
  const [grove] = marks.planting.groves
  const inside = (list) => list.filter((item) => pointInRing([item.x, item.z], grove)).length
  assert.ok(inside(details.trees) >= 80, `${inside(details.trees)} trees`)
  assert.ok(inside(details.shrubs) >= 150, `${inside(details.shrubs)} shrubs`)
})

test('no tree, bush, lamp or parked vehicle stands in a porch', () => {
  const porches = porchAreas(read('data/generated/campus.json'), read('data/appearance.json'))
  assert.equal(porches.length, 7)
  const life = read('data/generated/life.json')
  const placed = [...details.trees, ...details.shrubs, ...details.lamps, ...life.parking]
  for (const porch of porches) {
    for (const item of placed) assert.ok(!inForecourt([item.x, item.z], porch), `${item.x}, ${item.z} is in the porch of ${porch.id}`)
  }
})
