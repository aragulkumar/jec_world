/** The unchanging part of the map, drawn once and then only copied. North is up: world x/z map to canvas x/y. */
import { campus, type BuildingView, type Polygon, type Vec2 } from '../../data/campus'
import { siteDetails } from '../../data/siteDetails'
import { surroundings } from '../../data/surroundings'

const MARGIN_M = 160
const PX_PER_M = 1.5

const { extent } = campus.meta

export const MAP_BOUNDS = {
  x: extent.minX - MARGIN_M,
  z: extent.minZ - MARGIN_M,
  width: extent.widthM + MARGIN_M * 2,
  depth: extent.depthM + MARGIN_M * 2,
}

function tracePolygon(context: CanvasRenderingContext2D, polygon: Polygon) {
  for (const ring of polygon) {
    ring.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
    context.closePath()
  }
}

function fill(context: CanvasRenderingContext2D, polygons: Polygon[], colour: string) {
  context.fillStyle = colour
  context.beginPath()
  polygons.forEach((polygon) => tracePolygon(context, polygon))
  context.fill('evenodd')
}

function strokeLines(context: CanvasRenderingContext2D, lines: Vec2[][], width: number, colour: string) {
  context.strokeStyle = colour
  context.lineWidth = width
  context.beginPath()
  for (const line of lines) line.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
  context.stroke()
}

let layer: HTMLCanvasElement | null = null

export function mapLayer(): HTMLCanvasElement {
  if (layer) return layer
  layer = document.createElement('canvas')
  layer.width = Math.round(MAP_BOUNDS.width * PX_PER_M)
  layer.height = Math.round(MAP_BOUNDS.depth * PX_PER_M)
  const context = layer.getContext('2d')!
  context.scale(PX_PER_M, PX_PER_M)
  context.translate(-MAP_BOUNDS.x, -MAP_BOUNDS.z)
  context.lineCap = context.lineJoin = 'round'

  context.fillStyle = '#cfd6c4'
  context.fillRect(MAP_BOUNDS.x, MAP_BOUNDS.z, MAP_BOUNDS.width, MAP_BOUNDS.depth)
  fill(context, surroundings.water.map((area) => area.rings), '#8fbccb')
  strokeLines(context, surroundings.roads.filter((road) => road.kind !== 'footway').map((road) => road.points), 7, '#eceae2')
  fill(context, surroundings.buildings, '#b9b8b0')
  fill(context, [[campus.boundary]], '#dde5cc')
  for (const area of campus.areas) fill(context, area.polygons, area.kind === 'track' ? '#d59a7c' : '#b5ca98')
  fill(context, siteDetails.wetlands.flatMap((area) => area.polygons), '#8fbccb')
  strokeLines(context, campus.roads.filter((road) => road.kind === 'footway').map((road) => road.points), 2.5, '#f4ead6')
  strokeLines(context, campus.roads.filter((road) => road.kind !== 'footway').map((road) => road.points), 6.5, '#ffffff')
  fill(context, campus.buildings.flatMap((building) => building.polygons), '#7d8b99')
  strokeLines(context, [[...campus.boundary, campus.boundary[0]]], 2, '#8a9478')
  return layer
}

export function drawArrow(context: CanvasRenderingContext2D, heading: number, size: number) {
  context.save()
  // 0 faces north and positive turns east, which on a north-up canvas is a clockwise turn.
  context.rotate(heading)
  context.beginPath()
  context.moveTo(0, -size)
  context.lineTo(size * 0.72, size * 0.8)
  context.lineTo(0, size * 0.42)
  context.lineTo(-size * 0.72, size * 0.8)
  context.closePath()
  context.fillStyle = '#1d4f8f'
  context.strokeStyle = '#fff'
  context.lineWidth = size * 0.22
  context.stroke()
  context.fill()
  context.restore()
}

export function drawMarker(context: CanvasRenderingContext2D, size: number) {
  context.beginPath()
  context.arc(0, 0, size, 0, Math.PI * 2)
  context.fillStyle = '#c2571f'
  context.strokeStyle = '#fff'
  context.lineWidth = size * 0.4
  context.fill()
  context.stroke()
}

function inRing([x, z]: Vec2, ring: Vec2[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function buildingAt(buildings: BuildingView[], point: Vec2): BuildingView | undefined {
  return buildings.find((building) =>
    building.geometry.polygons.some(([outer, ...holes]) => inRing(point, outer) && !holes.some((hole) => inRing(point, hole))),
  )
}
