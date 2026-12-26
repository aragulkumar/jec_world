// Trees, palms, bushes and wild grass: where each stands and how it is grown, without a browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import './ts-resolve.mjs'
import { inForecourt, inMultiPolygon, lineDistance, pointInRing, porchAreas } from '../scripts/site-geometry.mjs'

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const details = read('data/generated/site-details.json')
const appearance = read('data/appearance.json')
const surroundings = read('data/generated/surroundings.json')
const { landmarks, medianPalms, planters } = await import('../src/data/landmarks.ts')
const { plantsOf } = await import('../src/world/flora/plants.ts')
const { SHAPES, SPECIES, BLOOMS } = await import('../src/world/flora/species.ts')
const { grow } = await import('../src/world/flora/grow.ts')
const { OUTSIDE_LEVEL_M } = await import('../src/world/config.ts')

const footprints = [...campus.buildings, ...campus.unnumberedBuildings]
const buildings = footprints.map((geometry) => ({ id: geometry.id, geometry }))
const plants = plantsOf(campus, buildings)
const kind = ({ shape }) => SPECIES[SHAPES[shape].name]
const at = ({ x, z }) => `${x},${z}`
const inside = plants.filter(({ x, z }) => pointInRing([x, z], campus.boundary))
const ROAD_HALF_M = { service: 2.4, footway: 0.8 }

test('every tree of the site data stands at its place and is a tree or a palm as the data says', () => {
  const standing = new Map(plants.filter((plant) => kind(plant).form !== 'tuft').map((plant) => [at(plant), plant]))
  for (const tree of details.trees) {
    const plant = standing.get(at(tree))
    assert.ok(plant, `tree at ${at(tree)}`)
    assert.equal(kind(plant).form, tree.kind === 'palm' ? 'palm' : 'tree', at(tree))
  }
  const inPlanters = planters.map(([x, z]) => standing.get(`${x},${z}`))
  assert.equal(inPlanters.length, 38)
  for (const plant of inPlanters) assert.ok(plant.base > 0 && SHAPES[plant.shape].name === 'olive', 'planters hold the same open trees, above the paving')
})

test('the medians carry their palms and nothing else', () => {
  for (const line of landmarks.lines.filter((item) => item.kind === 'palm-median')) {
    const palms = new Set(medianPalms(line).map(([x, z]) => `${x},${z}`))
    const on = plants.filter(({ x, z }) => lineDistance([x, z], line.points) < line.widthM / 2)
    assert.equal(on.length, palms.size)
    for (const plant of on) assert.ok(palms.has(at(plant)) && SHAPES[plant.shape].name === 'royal')
  }
})

test('nothing grows in a building, on a porch or on a road', () => {
  const medians = landmarks.lines.filter((item) => item.kind === 'palm-median')
  const porches = porchAreas(campus, appearance)
  for (const plant of inside) {
    const point = [plant.x, plant.z]
    const name = `${SHAPES[plant.shape].name} at ${at(plant)}`
    assert.ok(!footprints.some(({ polygons }) => inMultiPolygon(point, polygons)), `${name} is inside a building`)
    assert.ok(!porches.some((porch) => inForecourt(point, porch)), `${name} is on a porch`)
    if (medians.some((line) => lineDistance(point, line.points) < line.widthM / 2)) continue
    for (const road of campus.roads) assert.ok(lineDistance(point, road.points) > (ROAD_HALF_M[road.kind] ?? 2), `${name} is on ${road.id}`)
  }
})

test('wild grass stays inside the campus, reeds stay in and beside the wetlands', () => {
  const named = (name) => plants.filter(({ shape }) => SHAPES[shape].name === name)
  const tufts = named('tuft')
  assert.ok(tufts.length > 300 && tufts.length < 2500, `${tufts.length} tufts`)
  for (const tuft of tufts) assert.ok(tuft.small && pointInRing([tuft.x, tuft.z], campus.boundary), at(tuft))
  const reeds = named('reed')
  assert.ok(reeds.length > 300 && reeds.length < 1500, `${reeds.length} stands of reeds`)
  const shores = details.wetlands.flatMap((wetland) => wetland.polygons.map((polygon) => polygon[0]))
  const marshes = surroundings.water.filter((water) => water.kind === 'wetland').map((water) => water.rings[0])
  for (const { x, z, base, small } of reeds) {
    assert.ok(!small)
    assert.equal(base, pointInRing([x, z], campus.boundary) ? 0 : OUTSIDE_LEVEL_M, 'reeds stand on the ground')
    const wet = pointInRing([x, z], campus.boundary)
      ? shores.some((ring) => pointInRing([x, z], ring) || lineDistance([x, z], [...ring, ring[0]]) < 3.5)
      : marshes.some((ring) => pointInRing([x, z], ring))
    assert.ok(wet, `reeds at ${x.toFixed(0)}, ${z.toFixed(0)} stand on dry land`)
  }
})

test('plants differ in size, turn and colour, and few trees flower at once', () => {
  const trees = inside.filter((plant) => kind(plant).form === 'tree')
  const turns = new Set(trees.map(({ yaw }) => yaw.toFixed(2)))
  const colors = new Set(trees.map(({ color }) => color.getHexString()))
  assert.ok(turns.size > trees.length * 0.35 && colors.size > trees.length * 0.5)
  const able = trees.filter((plant) => kind(plant).bloom)
  const flowering = able.filter(({ bloom }) => bloom < BLOOMS.length).length / able.length
  assert.ok(flowering > 0.1 && flowering < 0.4, `${Math.round(flowering * 100)} % in flower`)
  for (const { sx, sy, color } of plants) assert.ok(sx > 0.3 && sx < 3.6 && sy > 0.3 && sy < 3.6 && Math.max(color.r, color.g, color.b) < 0.6)
})

test('grown shapes are rooted in the ground, the same every time, and light enough', () => {
  SHAPES.forEach(({ name, variant }, index) => {
    for (const fine of [true, false]) {
      const shape = grow(SPECIES[name], variant, fine, index + 1).geometry()
      const again = grow(SPECIES[name], variant, fine, index + 1).geometry()
      assert.deepEqual([...shape.getAttribute('position').array.slice(0, 90)], [...again.getAttribute('position').array.slice(0, 90)])
      const { min, max } = shape.boundingBox
      assert.ok(min.y < 0 && min.y > -0.45, `${name} starts at ${min.y.toFixed(2)} m`)
      assert.ok(max.y > 0.3 && max.y < 10, `${name} is ${max.y.toFixed(2)} m tall`)
      const triangles = shape.index.count / 3
      assert.ok(triangles <= (fine ? 1650 : 900), `${name} has ${triangles} triangles`)
      assert.ok([...shape.getAttribute('position').array].every(Number.isFinite))
    }
  })
})
