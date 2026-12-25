#!/usr/bin/env node
/**
 * Plain, unlabelled context OUTSIDE the campus boundary, in campus world coordinates.
 * Everything inside way/1067904862 is cut away; no names or ids are written.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'
import proj4 from 'proj4'
import { assembleRings, readOsm, segmentBoundaryParameters } from './normalize-campus.mjs'
import { pointInRing, signedArea } from './site-geometry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_PATH = resolve(ROOT, 'data/generated/surroundings.json')
const MIN_AREA_M2 = 12
const ROAD_CLASSES = new Set(['primary', 'primary_link', 'tertiary', 'residential', 'living_street', 'service', 'footway'])
const GREEN_LANDUSE = new Set(['grass', 'recreation_ground', 'forest', 'meadow', 'farmland'])
const GREEN_LEISURE = new Set(['park', 'pitch', 'playground', 'track'])

const round = (value) => Math.round(value * 10) / 10

function tidy(points, closed) {
  const out = []
  for (const [x, z] of points) {
    const point = [round(x), round(z)]
    const last = out[out.length - 1]
    if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push(point)
  }
  if (closed && out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop()
  return out
}

const close = (ring) => [...ring, ring[0]]

export function buildSurroundings() {
  const osm = readOsm()
  const campus = JSON.parse(readFileSync(resolve(ROOT, 'data/generated/campus.json'), 'utf8'))
  const { proj, origin } = campus.meta.projection
  const local = (lon, lat) => {
    const [easting, northing] = proj4(proj, [lon, lat])
    return [easting - origin.easting, origin.northing - northing]
  }
  const node = (ref) => {
    const found = osm.nodes.get(ref)
    return found ? local(found.lon, found.lat) : null
  }
  const wayPoints = (way) => way.refs.map(node).filter(Boolean)

  // The extract's own bounds limit what is drawn; long ways run far beyond them.
  const bounds = /<bounds minlat="([\d.]+)" minlon="([\d.]+)" maxlat="([\d.]+)" maxlon="([\d.]+)"/.exec(osm.raw)
  if (!bounds) throw new Error('map.osm has no <bounds>')
  const [minlat, minlon, maxlat, maxlon] = bounds.slice(1).map(Number)
  const corners = [local(minlon, minlat), local(maxlon, minlat), local(maxlon, maxlat), local(minlon, maxlat)]
  const extent = {
    minX: round(Math.min(...corners.map((p) => p[0]))),
    maxX: round(Math.max(...corners.map((p) => p[0]))),
    minZ: round(Math.min(...corners.map((p) => p[1]))),
    maxZ: round(Math.max(...corners.map((p) => p[1]))),
  }
  const rect = [
    [extent.minX, extent.minZ],
    [extent.maxX, extent.minZ],
    [extent.maxX, extent.maxZ],
    [extent.minX, extent.maxZ],
  ]
  const boundary = campus.boundary

  /** Cuts a multipolygon to the extract rectangle, minus the campus. */
  const outsidePolygons = (shape) => {
    const within = polygonClipping.intersection(shape, [close(rect)])
    if (!within.length) return []
    return polygonClipping.difference(within, [close(boundary)]).flatMap((rings) => {
      if (Math.abs(signedArea(rings[0].slice(0, -1))) < MIN_AREA_M2) return []
      const cleaned = rings.map((ring) => tidy(ring, true)).filter((ring) => ring.length >= 3)
      return cleaned.length ? [cleaned] : []
    })
  }

  const outsideLines = (points) => {
    const pieces = []
    let current = null
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]
      const b = points[i]
      const cuts = [...segmentBoundaryParameters(a, b, boundary), ...segmentBoundaryParameters(a, b, rect)]
      const ts = [...new Set(cuts)].sort((x, y) => x - y)
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      for (let k = 1; k < ts.length; k += 1) {
        const middle = at((ts[k - 1] + ts[k]) / 2)
        if (!pointInRing(middle, rect) || pointInRing(middle, boundary)) {
          current = null
          continue
        }
        if (current) current.push(at(ts[k]))
        else pieces.push((current = [at(ts[k - 1]), at(ts[k])]))
      }
    }
    return pieces.map((piece) => tidy(piece, false)).filter((piece) => piece.length >= 2)
  }

  const buildings = []
  const roads = []
  const railways = []
  const water = []
  const green = []
  const relationMembers = new Set()

  const areaKind = (tags) => {
    if (tags.natural === 'water') return [water, 'water']
    if (tags.natural === 'wetland') return [water, 'wetland']
    if (GREEN_LANDUSE.has(tags.landuse)) return [green, tags.landuse]
    if (GREEN_LEISURE.has(tags.leisure)) return [green, tags.leisure]
    if (tags.natural === 'wood' || tags.natural === 'grassland') return [green, tags.natural]
    return null
  }
  const addShape = (tags, shape) => {
    if (tags.building) buildings.push(...outsidePolygons(shape))
    const area = areaKind(tags)
    if (area) area[0].push(...outsidePolygons(shape).map((rings) => ({ kind: area[1], rings })))
  }

  for (const relation of osm.relations.values()) {
    const { tags } = relation
    if (tags.type !== 'multipolygon' || (!tags.building && !areaKind(tags))) continue
    const rings = (role) =>
      assembleRings(
        relation.members
          .filter((member) => member.type === 'way' && member.role === role && osm.ways.has(member.ref))
          .map((member) => wayPoints(osm.ways.get(member.ref))),
      )
    const outers = rings('outer')
    if (!outers.length) continue
    for (const member of relation.members) if (member.type === 'way') relationMembers.add(member.ref)
    let shape = polygonClipping.union(...outers.map((ring) => [close(ring)]))
    const inners = rings('inner')
    if (inners.length) shape = polygonClipping.difference(shape, ...inners.map((ring) => [close(ring)]))
    addShape(tags, shape)
  }

  for (const way of osm.ways.values()) {
    const { tags } = way
    const points = wayPoints(way)
    if (ROAD_CLASSES.has(tags.highway)) {
      roads.push(...outsideLines(points).map((line) => ({ kind: tags.highway, points: line })))
    } else if (tags.railway === 'rail' || tags.railway === 'construction') {
      railways.push(...outsideLines(points).map((line) => ({ kind: tags.railway, points: line })))
    } else if (way.closed && !relationMembers.has(way.id) && points.length > 3) {
      addShape(tags, [[points]])
    }
  }

  return {
    meta: {
      attribution: campus.meta.source.attribution,
      licence: campus.meta.source.licence,
      boundary: campus.meta.source.boundary,
      sha256: campus.meta.source.sha256,
      extent,
    },
    buildings,
    roads,
    water,
    green,
    railways,
  }
}

function main() {
  const data = buildSurroundings()
  const output = `${JSON.stringify(data)}\n`
  const name = relative(ROOT, OUT_PATH)
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT_PATH) || readFileSync(OUT_PATH, 'utf8') !== output) {
      console.error(`${name} is stale; run pnpm data:build`)
      process.exit(1)
    }
    console.log(`Surroundings are current (${name})`)
    return
  }
  writeFileSync(OUT_PATH, output)
  console.log(
    `Wrote ${name}: ${data.buildings.length} buildings, ${data.roads.length} road pieces, ${data.water.length} water, ` +
      `${data.green.length} green, ${data.railways.length} railway pieces, ${(output.length / 1024).toFixed(1)} KiB`,
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
