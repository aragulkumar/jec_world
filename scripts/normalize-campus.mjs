#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { XMLParser } from 'fast-xml-parser'
import polygonClipping from 'polygon-clipping'
import proj4 from 'proj4'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OSM_PATH = resolve(ROOT, 'data/source/map.osm')
const OUT_PATH = resolve(ROOT, 'data/generated/campus.json')
const BOUNDARY_ID = '1067904862'
// Owner decisions: not drawn, listed or numbered.
const EXCLUDED_BUILDING_IDS = ['way/1067904812', 'way/1067904818']
const EXCLUDED_BUILDING_SET = new Set(EXCLUDED_BUILDING_IDS)
// Owner decision 2026-12-25: the glass building by the avenue is drawn, but has no number, name or label.
const UNNUMBERED_BUILDING_SET = new Set(['way/1067904831', 'way/1067904832'])
const UTM = '+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs +type=crs'
const EPSILON = 1e-6

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => ['node', 'way', 'relation', 'nd', 'member', 'tag'].includes(name),
})

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function parseTags(element) {
  return Object.fromEntries((element.tag ?? []).map((tag) => [tag['@_k'], tag['@_v']]))
}

function readOsm() {
  const raw = readFileSync(OSM_PATH, 'utf8')
  const osm = parser.parse(raw).osm
  const nodes = new Map()
  for (const node of osm.node) {
    nodes.set(String(node['@_id']), {
      lat: Number(node['@_lat']),
      lon: Number(node['@_lon']),
    })
  }
  const ways = new Map()
  for (const way of osm.way) {
    const refs = way.nd.map((nd) => String(nd['@_ref']))
    ways.set(String(way['@_id']), {
      id: String(way['@_id']),
      refs,
      closed: refs.length > 2 && refs[0] === refs[refs.length - 1],
      tags: parseTags(way),
    })
  }
  const relations = new Map()
  for (const relation of osm.relation) {
    relations.set(String(relation['@_id']), {
      id: String(relation['@_id']),
      members: (relation.member ?? []).map((member) => ({
        type: member['@_type'],
        ref: String(member['@_ref']),
        role: member['@_role'] ?? '',
      })),
      tags: parseTags(relation),
    })
  }
  return { raw, nodes, ways, relations }
}

function round(value, digits = 3) {
  const factor = 10 ** digits
  return Math.round((value + Number.EPSILON) * factor) / factor
}

function roundPoint([x, z]) {
  return [round(x), round(z)]
}

function cleanRing(ring) {
  const open = []
  for (const point of ring) {
    const rounded = roundPoint(point)
    const last = open[open.length - 1]
    if (!last || last[0] !== rounded[0] || last[1] !== rounded[1]) open.push(rounded)
  }
  const first = open[0]
  const last = open[open.length - 1]
  if (first && last && first[0] === last[0] && first[1] === last[1]) open.pop()
  return open
}

function cleanMultiPolygon(multiPolygon) {
  return multiPolygon
    .map((polygon) => polygon.map(cleanRing).filter((ring) => ring.length >= 3))
    .filter((polygon) => polygon.length > 0)
}

function closeRing(ring) {
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] === last[0] && first[1] === last[1]) return ring
  return [...ring, first]
}

function ringArea(ring) {
  let sum = 0
  for (let index = 0; index < ring.length; index += 1) {
    const [x1, z1] = ring[index]
    const [x2, z2] = ring[(index + 1) % ring.length]
    sum += x1 * z2 - x2 * z1
  }
  return sum / 2
}

function ringCentroid(ring) {
  let twiceArea = 0
  let cx = 0
  let cz = 0
  for (let index = 0; index < ring.length; index += 1) {
    const [x1, z1] = ring[index]
    const [x2, z2] = ring[(index + 1) % ring.length]
    const cross = x1 * z2 - x2 * z1
    twiceArea += cross
    cx += (x1 + x2) * cross
    cz += (z1 + z2) * cross
  }
  if (Math.abs(twiceArea) < EPSILON) {
    return [
      ring.reduce((sum, point) => sum + point[0], 0) / ring.length,
      ring.reduce((sum, point) => sum + point[1], 0) / ring.length,
    ]
  }
  return [cx / (3 * twiceArea), cz / (3 * twiceArea)]
}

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

function pointInPolygon(point, polygon) {
  if (!pointInRing(point, polygon[0])) return false
  return !polygon.slice(1).some((hole) => pointInRing(point, hole))
}

function pointInMultiPolygon(point, polygons) {
  return polygons.some((polygon) => pointInPolygon(point, polygon))
}

function distanceToSegment(point, a, b) {
  const [px, pz] = point
  const [ax, az] = a
  const [bx, bz] = b
  const dx = bx - ax
  const dz = bz - az
  const lengthSquared = dx * dx + dz * dz
  if (lengthSquared < EPSILON) return Math.hypot(px - ax, pz - az)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

function distanceToPolygonBoundary(point, polygon) {
  let best = Number.POSITIVE_INFINITY
  for (const ring of polygon) {
    for (let index = 0; index < ring.length; index += 1) {
      const next = (index + 1) % ring.length
      best = Math.min(best, distanceToSegment(point, ring[index], ring[next]))
    }
  }
  return best
}

function polygonArea(polygon) {
  return Math.abs(ringArea(polygon[0])) - polygon.slice(1).reduce((sum, hole) => sum + Math.abs(ringArea(hole)), 0)
}

function multipolygonArea(polygons) {
  return polygons.reduce((sum, polygon) => sum + polygonArea(polygon), 0)
}

function labelAnchor(polygons) {
  const polygon = [...polygons].sort((a, b) => polygonArea(b) - polygonArea(a))[0]
  const centroid = ringCentroid(polygon[0])
  if (pointInPolygon(centroid, polygon)) return roundPoint(centroid)

  const xs = polygon[0].map((point) => point[0])
  const zs = polygon[0].map((point) => point[1])
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  let best = null
  let bestClearance = -1
  for (let row = 1; row < 24; row += 1) {
    for (let column = 1; column < 24; column += 1) {
      const candidate = [minX + ((maxX - minX) * column) / 24, minZ + ((maxZ - minZ) * row) / 24]
      if (!pointInPolygon(candidate, polygon)) continue
      const clearance = distanceToPolygonBoundary(candidate, polygon)
      if (clearance > bestClearance) {
        best = candidate
        bestClearance = clearance
      }
    }
  }
  return roundPoint(best ?? centroid)
}

function clipPolygonToBoundary(featurePolygons, boundaryClip) {
  if (!featurePolygons.length) return []
  const closedFeature = featurePolygons.map((polygon) => polygon.map(closeRing))
  const intersection = polygonClipping.intersection(closedFeature, boundaryClip)
  return cleanMultiPolygon(intersection)
}

function segmentBoundaryParameters(a, b, boundary) {
  const parameters = [0, 1]
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  for (let index = 0; index < boundary.length; index += 1) {
    const c = boundary[index]
    const d = boundary[(index + 1) % boundary.length]
    const ex = d[0] - c[0]
    const ez = d[1] - c[1]
    const denominator = dx * ez - dz * ex
    if (Math.abs(denominator) < 1e-12) continue
    const qx = c[0] - a[0]
    const qz = c[1] - a[1]
    const t = (qx * ez - qz * ex) / denominator
    const u = (qx * dz - qz * dx) / denominator
    if (t > EPSILON && t < 1 - EPSILON && u >= -EPSILON && u <= 1 + EPSILON) parameters.push(t)
  }
  parameters.sort((left, right) => left - right)
  return parameters.filter((value, index) => index === 0 || value - parameters[index - 1] > 1e-9)
}

function interpolate(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

function samePoint(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6
}

function clipPolylineToBoundary(points, boundary) {
  if (points.length < 2) return []
  if (points.every((point) => pointInRing(point, boundary))) return [points]

  const pieces = []
  let current = null
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]
    const b = points[index + 1]
    const parameters = segmentBoundaryParameters(a, b, boundary)
    let continuesPrevious = false
    for (let step = 0; step < parameters.length - 1; step += 1) {
      const startT = parameters[step]
      const endT = parameters[step + 1]
      const start = interpolate(a, b, startT)
      const end = interpolate(a, b, endT)
      const midpoint = interpolate(a, b, (startT + endT) / 2)
      if (!pointInRing(midpoint, boundary)) continue
      if (startT === 0 && current && samePoint(current[current.length - 1], start)) {
        if (!samePoint(current[current.length - 1], end)) current.push(end)
        continuesPrevious = true
      } else {
        current = [start, end]
        pieces.push(current)
      }
    }
    const endedAtB = parameters[parameters.length - 1] === 1 && current && samePoint(current[current.length - 1], b)
    if (!continuesPrevious && !endedAtB) current = null
  }
  return pieces
    .map((piece) => piece.filter((point, index) => index === 0 || !samePoint(point, piece[index - 1])))
    .filter((piece) => piece.length >= 2)
}

function assembleRings(memberWays) {
  const rings = []
  const chains = []
  for (const points of memberWays) {
    if (points.length < 2) continue
    if (points.length > 2 && samePoint(points[0], points[points.length - 1])) rings.push(points)
    else chains.push([...points])
  }

  while (chains.length) {
    let chain = chains.shift()
    let joined = true
    while (!samePoint(chain[0], chain[chain.length - 1]) && joined) {
      joined = false
      for (let index = 0; index < chains.length; index += 1) {
        const candidate = chains[index]
        const chainStart = chain[0]
        const chainEnd = chain[chain.length - 1]
        const candidateStart = candidate[0]
        const candidateEnd = candidate[candidate.length - 1]
        if (samePoint(chainEnd, candidateStart)) chain = [...chain, ...candidate.slice(1)]
        else if (samePoint(chainEnd, candidateEnd)) chain = [...chain, ...candidate.slice(0, -1).reverse()]
        else if (samePoint(chainStart, candidateEnd)) chain = [...candidate.slice(0, -1), ...chain]
        else if (samePoint(chainStart, candidateStart)) chain = [...candidate.slice(1).reverse(), ...chain]
        else continue
        chains.splice(index, 1)
        joined = true
        break
      }
    }
    if (samePoint(chain[0], chain[chain.length - 1]) && chain.length >= 4) rings.push(chain)
  }
  return rings
}

function buildCampus(osm) {
  const boundaryNodes = osm.ways.get(BOUNDARY_ID).refs.map((ref) => osm.nodes.get(ref))
  const boundaryUtm = boundaryNodes.map(({ lat, lon }) => proj4('EPSG:4326', UTM, [lon, lat]))
  const boundaryUtmRing = boundaryUtm.slice(0, -1)
  const originUtm = ringCentroid(boundaryUtmRing)
  const originLonLat = proj4(UTM, 'EPSG:4326', originUtm)
  const origin = { easting: originUtm[0], northing: originUtm[1] }

  const toWorld = (node) => {
    const [easting, northing] = proj4('EPSG:4326', UTM, [node.lon, node.lat])
    return [easting - origin.easting, -(northing - origin.northing)]
  }
  const wayWorld = (way) => way.refs.map((ref) => toWorld(osm.nodes.get(ref)))

  const boundaryClosed = wayWorld(osm.ways.get(BOUNDARY_ID))
  if (!samePoint(boundaryClosed[0], boundaryClosed[boundaryClosed.length - 1])) {
    throw new Error(`Boundary way/${BOUNDARY_ID} is not closed`)
  }
  const boundary = boundaryClosed.slice(0, -1)
  const boundaryClip = [[closeRing(boundary)]]

  const buildings = []
  const unnumberedBuildings = []
  for (const way of osm.ways.values()) {
    if (way.id === BOUNDARY_ID || !way.tags.building || !way.closed) continue
    const buildingId = `way/${way.id}`
    if (EXCLUDED_BUILDING_SET.has(buildingId)) continue
    const polygons = clipPolygonToBoundary([[wayWorld(way)]], boundaryClip)
    if (!polygons.length) continue
    ;(UNNUMBERED_BUILDING_SET.has(buildingId) ? unnumberedBuildings : buildings).push({
      id: buildingId,
      sourceType: 'way',
      polygons,
      areaM2: round(multipolygonArea(polygons), 2),
      anchor: labelAnchor(polygons),
    })
  }

  for (const relation of osm.relations.values()) {
    if (relation.tags.type !== 'multipolygon' || !relation.tags.building) continue
    if (EXCLUDED_BUILDING_SET.has(`relation/${relation.id}`)) continue
    const memberWay = (member) => {
      const way = osm.ways.get(member.ref)
      return way ? wayWorld(way) : null
    }
    const outers = assembleRings(
      relation.members.filter((member) => member.type === 'way' && member.role === 'outer').map(memberWay).filter(Boolean),
    )
    if (!outers.length) continue
    const inners = assembleRings(
      relation.members.filter((member) => member.type === 'way' && member.role === 'inner').map(memberWay).filter(Boolean),
    )
    let shape = polygonClipping.union(...outers.map((ring) => [closeRing(ring)]))
    if (inners.length) shape = polygonClipping.difference(shape, ...inners.map((ring) => [closeRing(ring)]))
    const polygons = clipPolygonToBoundary(shape, boundaryClip)
    if (!polygons.length) continue
    buildings.push({
      id: `relation/${relation.id}`,
      sourceType: 'relation',
      polygons,
      areaM2: round(multipolygonArea(polygons), 2),
      anchor: labelAnchor(polygons),
    })
  }

  const roads = []
  const trackLines = []
  for (const way of osm.ways.values()) {
    if (way.id === BOUNDARY_ID) continue
    const points = wayWorld(way)

    if (way.tags.highway && way.tags.highway !== 'construction' && way.tags.highway !== 'proposed') {
      for (const piece of clipPolylineToBoundary(points, boundary)) {
        if (piece.length < 2) continue
        roads.push({
          id: `way/${way.id}`,
          kind: way.tags.highway,
          ...(way.tags.name ? { name: way.tags.name } : {}),
          ...(way.tags.surface ? { surface: way.tags.surface } : {}),
          ...(way.tags.access ? { access: way.tags.access } : {}),
          ...(way.tags.oneway ? { oneway: way.tags.oneway } : {}),
          points: piece.map(roundPoint),
        })
      }
      continue
    }

    if (way.tags.leisure === 'track' && way.tags.sport === 'running' && !way.closed) {
      for (const piece of clipPolylineToBoundary(points, boundary)) {
        if (piece.length < 2) continue
        trackLines.push({
          id: `way/${way.id}`,
          kind: 'track',
          points: piece.map(roundPoint),
        })
      }
    }
  }

  const areas = []
  for (const way of osm.ways.values()) {
    if (way.id === BOUNDARY_ID || !way.closed) continue
    let kind = null
    if (way.tags.landuse === 'grass') kind = 'grass'
    else if (way.tags.leisure === 'park') kind = 'park'
    else if (way.tags.leisure === 'track' && way.tags.sport === 'running') kind = 'track'
    if (!kind) continue
    const polygons = clipPolygonToBoundary([[wayWorld(way)]], boundaryClip)
    if (!polygons.length) continue
    areas.push({
      id: `way/${way.id}`,
      kind,
      polygons,
      areaM2: round(multipolygonArea(polygons), 2),
    })
  }

  const sortById = (items) => items.sort((left, right) => left.id.localeCompare(right.id, 'en', { numeric: true }))
  sortById(buildings)
  sortById(unnumberedBuildings)
  sortById(roads)
  sortById(trackLines)
  sortById(areas)

  const xs = boundary.map((point) => point[0])
  const zs = boundary.map((point) => point[1])
  const extent = {
    minX: round(Math.min(...xs)),
    maxX: round(Math.max(...xs)),
    minZ: round(Math.min(...zs)),
    maxZ: round(Math.max(...zs)),
    widthM: round(Math.max(...xs) - Math.min(...xs)),
    depthM: round(Math.max(...zs) - Math.min(...zs)),
  }

  const roadCounts = roads.reduce((counts, road) => {
    counts[road.kind] = (counts[road.kind] ?? 0) + 1
    return counts
  }, {})
  const areaCounts = areas.reduce((counts, area) => {
    counts[area.kind] = (counts[area.kind] ?? 0) + 1
    return counts
  }, {})

  return {
    meta: {
      source: {
        file: 'data/source/map.osm',
        sha256: sha256(osm.raw),
        boundary: `way/${BOUNDARY_ID}`,
        attribution: '© OpenStreetMap contributors',
        licence: 'ODbL-1.0',
      },
      projection: {
        crs: 'EPSG:32644',
        proj: UTM,
        origin: {
          easting: round(origin.easting),
          northing: round(origin.northing),
          lon: round(originLonLat[0], 7),
          lat: round(originLonLat[1], 7),
        },
        axes: '+X east, +Y up, -Z grid north',
        units: 'metres',
      },
      boundary: {
        osmId: `way/${BOUNDARY_ID}`,
        vertices: boundary.length,
        areaM2: round(Math.abs(ringArea(boundary)), 2),
      },
      extent,
      counts: {
        buildings: buildings.length,
        buildingWays: buildings.filter((building) => building.sourceType === 'way').length,
        buildingRelations: buildings.filter((building) => building.sourceType === 'relation').length,
        unnumberedBuildings: unnumberedBuildings.length,
        excludedBuildings: [...EXCLUDED_BUILDING_IDS],
        roads: roads.length,
        roadKinds: roadCounts,
        trackAreas: areaCounts.track ?? 0,
        trackLines: trackLines.length,
        parks: areaCounts.park ?? 0,
        grassAreas: areaCounts.grass ?? 0,
      },
    },
    boundary: boundary.map(roundPoint),
    buildings,
    unnumberedBuildings,
    roads,
    trackLines,
    areas,
  }
}

function main() {
  const check = process.argv.includes('--check')
  const osm = readOsm()
  const campus = buildCampus(osm)
  const output = `${JSON.stringify(campus, null, 2)}\n`

  if (check) {
    if (!existsSync(OUT_PATH)) {
      console.error(`Missing ${relative(ROOT, OUT_PATH)}; run pnpm data:build`)
      process.exit(1)
    }
    const current = readFileSync(OUT_PATH, 'utf8')
    if (current !== output) {
      console.error(`${relative(ROOT, OUT_PATH)} is stale; run pnpm data:build`)
      process.exit(1)
    }
    console.log(`Campus data is current (${relative(ROOT, OUT_PATH)})`)
    return
  }

  mkdirSync(dirname(OUT_PATH), { recursive: true })
  writeFileSync(OUT_PATH, output)
  const { counts, extent, boundary } = campus.meta
  console.log(`Wrote ${relative(ROOT, OUT_PATH)}`)
  console.log(`Boundary: ${boundary.vertices} vertices, ${boundary.areaM2.toLocaleString('en-IN')} m², ${extent.widthM} × ${extent.depthM} m`)
  console.log(
    `Features: ${counts.buildings} buildings (${counts.buildingWays} ways + ${counts.buildingRelations} relations) and ${counts.unnumberedBuildings} unnumbered footprints, ` +
      `${counts.roads} roads (${Object.entries(counts.roadKinds).map(([kind, count]) => `${count} ${kind}`).join(', ')}), ` +
      `${counts.trackAreas} track area, ${counts.trackLines} track line, ${counts.parks} parks, ${counts.grassAreas} grass areas ` +
      `(${counts.excludedBuildings.length} owner-excluded footprints omitted)`,
  )
}

export { assembleRings, readOsm, segmentBoundaryParameters }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
