import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

const ROOT = resolve(import.meta.dirname, '..')
const campus = JSON.parse(readFileSync(resolve(ROOT, 'data/generated/campus.json'), 'utf8'))
const buildingsFile = JSON.parse(readFileSync(resolve(ROOT, 'data/buildings.json'), 'utf8'))
const osmBuffer = readFileSync(resolve(ROOT, 'data/source/map.osm'))

function pointInRing(point, ring) {
  const [x, z] = point
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [xi, zi] = ring[index]
    const [xp, zp] = ring[previous]
    if (zi > z !== zp > z && x < ((xp - xi) * (z - zi)) / (zp - zi) + xi) inside = !inside
  }
  return inside
}

function distanceToSegment(point, a, b) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lengthSquared = dx * dx + dz * dz
  if (lengthSquared === 0) return Math.hypot(point[0] - a[0], point[1] - a[1])
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / lengthSquared))
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dz))
}

function isInsideOrOnBoundary(point, boundary, tolerance = 0.01) {
  if (pointInRing(point, boundary)) return true
  for (let index = 0; index < boundary.length; index += 1) {
    if (distanceToSegment(point, boundary[index], boundary[(index + 1) % boundary.length]) <= tolerance) return true
  }
  return false
}

function isInsideSolid(point, polygons) {
  return polygons.some(
    (polygon) => pointInRing(point, polygon[0]) && !polygon.slice(1).some((hole) => pointInRing(point, hole)),
  )
}

test('source snapshot and boundary metadata match the supplied OSM file', () => {
  assert.equal(campus.meta.source.sha256, createHash('sha256').update(osmBuffer).digest('hex'))
  assert.equal(campus.meta.source.boundary, 'way/1067904862')
  assert.equal(campus.meta.source.attribution, '© OpenStreetMap contributors')
  assert.equal(campus.meta.boundary.vertices, campus.boundary.length)
  assert.equal(campus.meta.boundary.vertices, 52)
  assert.ok(Math.abs(campus.meta.boundary.areaM2 - 360_962.4) < 1)
  assert.ok(Math.abs(campus.meta.extent.widthM - 851.909) < 0.01)
  assert.ok(Math.abs(campus.meta.extent.depthM - 737.228) < 0.01)
  assert.equal(campus.meta.projection.crs, 'EPSG:32644')
  assert.equal(campus.meta.projection.units, 'metres')
})

test('all generated geometry stays inside the campus boundary', () => {
  const boundary = campus.boundary
  const points = [
    ...campus.boundary,
    ...[...campus.buildings, ...campus.unnumberedBuildings].flatMap((building) => building.polygons.flat(2)),
    ...campus.buildings.map((building) => building.anchor),
    ...campus.roads.flatMap((road) => road.points),
    ...campus.trackLines.flatMap((line) => line.points),
    ...campus.areas.flatMap((area) => area.polygons.flat(2)),
  ]
  const outside = points.filter((point) => !isInsideOrOnBoundary(point, boundary))
  assert.deepEqual(outside, [])
})

test('footprints include the 18 owner-approved buildings and exclude outside and owner-excluded features', () => {
  const { counts } = campus.meta
  assert.equal(campus.buildings.length, 18)
  assert.equal(counts.buildings, 18)
  assert.equal(counts.buildingWays, 16)
  assert.equal(counts.buildingRelations, 2)
  assert.deepEqual(
    [...counts.excludedBuildings].sort(),
    ['way/1067904812', 'way/1067904818'],
  )
  assert.deepEqual(campus.unnumberedBuildings.map((building) => building.id), ['way/1067904831', 'way/1067904832'])
  const ids = campus.buildings.map((building) => building.id)
  assert.equal(new Set(ids).size, 18)
  assert.ok(ids.includes('relation/14231039'))
  assert.ok(ids.includes('relation/14231040'))
  for (const excluded of [
    'way/1067904818',
    'way/1067904831',
    'way/1067904832',
    'way/1067904812',
    'relation/14231351',
    'relation/14231352',
    'way/1067922692',
    'way/1067922693',
    'way/746567380',
  ]) {
    assert.ok(!ids.includes(excluded), `${excluded} must not be a numbered building`)
  }
  for (const building of campus.buildings) {
    assert.ok(building.areaM2 > 100, `${building.id} should have a positive area`)
    assert.ok(isInsideSolid(building.anchor, building.polygons), `${building.id} anchor should sit on solid footprint`)
    for (const polygon of building.polygons) {
      for (const ring of polygon) assert.ok(ring.length >= 3)
    }
  }
})

test('multipolygon courtyards are preserved as holes', () => {
  for (const id of ['relation/14231039', 'relation/14231040']) {
    const building = campus.buildings.find((item) => item.id === id)
    assert.ok(building, `${id} should exist`)
    assert.equal(building.polygons.length, 1)
    assert.equal(building.polygons[0].length, 2, `${id} should have an outer ring and one courtyard hole`)
  }
})

test('roads, grounds and track counts match the clipped OSM inventory', () => {
  const { counts } = campus.meta
  assert.equal(counts.roads, 35)
  assert.deepEqual(counts.roadKinds, { service: 29, footway: 6 })
  assert.equal(counts.trackAreas, 1)
  assert.equal(counts.trackLines, 1)
  assert.equal(counts.parks, 2)
  assert.equal(counts.grassAreas, 4)
  assert.equal(campus.trackLines[0].id, 'way/1067904834')
  assert.equal(campus.areas.find((area) => area.kind === 'track').id, 'way/1067904833')
  for (const road of campus.roads) {
    assert.ok(road.points.length >= 2)
    assert.ok(['service', 'footway'].includes(road.kind))
  }
})

test('editable building data joins to every footprint with required gaps intact', () => {
  const entries = buildingsFile.buildings
  assert.equal(buildingsFile.defaults.assumedFloors, 3)
  assert.equal(entries.length, 18)
  assert.equal(new Set(entries.map((entry) => entry.osm_id)).size, 18)
  assert.deepEqual(
    [...entries.map((entry) => entry.osm_id)].sort(),
    [...campus.buildings.map((building) => building.id)].sort(),
  )

  assert.equal(entries.filter((entry) => typeof entry.number !== 'number').length, 0)
  assert.deepEqual(
    entries.map((entry) => entry.number).sort((left, right) => left - right),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 18, 19, 20, 21],
  )
  for (const unused of [10, 11, 17]) {
    assert.ok(!entries.some((entry) => entry.number === unused), `number ${unused} must remain unused`)
  }
  for (const excluded of ['way/1067904812', 'way/1067904818', 'way/1067904831', 'way/1067904832']) {
    assert.ok(!entries.some((entry) => entry.osm_id === excluded), `${excluded} must not have an entry`)
  }
  assert.equal(entries.filter((entry) => entry.name === '').length, 7)
  assert.equal(entries.filter((entry) => entry.floors === null).length, 6)
  assert.equal(entries.filter((entry) => entry.floors === 3).length, 11)
  assert.equal(entries.find((entry) => entry.name === 'Food Mess')?.floors, 1)
  for (const entry of entries) {
    assert.equal(entry.remove, false)
    assert.ok(Array.isArray(entry.photos))
  }
})
