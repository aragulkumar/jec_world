import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildSurroundings } from '../scripts/generate-surroundings.mjs'
import { inMultiPolygon, pointInRing, ringDistance } from '../scripts/site-geometry.mjs'

const read = (path) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', path), 'utf8'))
const campus = read('data/generated/campus.json')
const data = read('data/generated/surroundings.json')
const lines = [...data.roads, ...data.railways]
const polygons = [...data.buildings, ...[...data.water, ...data.green].map((area) => area.rings)]
/** Rounding to 0.1 m may move a cut vertex by under this much. */
const deepInside = (point) => pointInRing(point, campus.boundary) && ringDistance(point, campus.boundary) > 0.1
const midpoints = (points, closed) =>
  points.slice(closed ? 0 : 1).map((point, i) => {
    const previous = points.at(closed ? i - 1 : i)
    return [(point[0] + previous[0]) / 2, (point[1] + previous[1]) / 2]
  })

test('surroundings are current, within the extract and unlabelled', () => {
  assert.deepEqual(buildSurroundings(), data)
  const { extent } = data.meta
  for (const [x, z] of [...lines.flatMap((line) => line.points), ...polygons.flat(2)]) {
    assert.ok(x >= extent.minX && x <= extent.maxX && z >= extent.minZ && z <= extent.maxZ, `${x},${z}`)
  }
  assert.ok(data.buildings.length > 30 && data.roads.length > 100)
  assert.ok(data.water.length > 0 && data.green.length > 0 && data.railways.length > 0)
  assert.ok(!/"(name|id)"/.test(JSON.stringify(data)))
})

test('no surroundings vertex or segment lies inside the campus', () => {
  for (const line of lines) assert.deepEqual([...line.points, ...midpoints(line.points, false)].filter(deepInside), [])
  for (const ring of polygons.flat()) assert.deepEqual([...ring, ...midpoints(ring, true)].filter(deepInside), [])
})

test('no surroundings polygon covers any part of the campus', () => {
  const { extent } = campus.meta
  const covered = []
  for (let x = extent.minX; x <= extent.maxX; x += 5) {
    for (let z = extent.minZ; z <= extent.maxZ; z += 5) {
      const point = [x, z]
      if (pointInRing(point, campus.boundary) && ringDistance(point, campus.boundary) > 0.5 && inMultiPolygon(point, polygons)) {
        covered.push(point)
      }
    }
  }
  assert.deepEqual(covered, [])
})

test('owner-excluded footprints inside the campus are not drawn as surroundings', () => {
  // way/1067904812 is in the larger extract, inside the boundary.
  const osm = readFileSync(resolve(import.meta.dirname, '../data/source/map.osm'), 'utf8')
  assert.ok(osm.includes('<way id="1067904812"'))
  assert.equal(campus.buildings.length, 18)
  assert.ok(!campus.buildings.some((building) => building.id === 'way/1067904812'))
  assert.equal(inMultiPolygon([-326.12, 33.85], polygons), false)
})
