/**
 * The campus seen straight down, painted on two small canvases from the same data as the scene: how
 * tall things stand, and the colour of the ground. The light reads both to know what surrounds a
 * place. North is up; the middle of the campus is the middle of the picture.
 */
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import { surroundings } from '../../data/surroundings'
import { COLORS, ROAD_WIDTH_M, TRACK_LINE_WIDTH_M } from '../config'
import { FIELDS, LAWNS } from '../ground'
import { forecourtRing, PAVED, plazaApron, roadStretches } from '../landmarks/replaced'
import type { Plants } from '../plants'
import { SURROUND_M } from './state'

/** Heights are stored as a share of this; nothing stands taller. */
export const PLAN_TOP_M = 34
/** Buildings outside the campus have no mapped height. */
const OUTSIDE_M = 5

const SURFACE: Record<string, string> = {
  earth: COLORS.earth,
  concrete: COLORS.concrete,
  gravel: COLORS.gravel,
  clay: COLORS.clay,
  cricket: COLORS.cricket,
  turf: COLORS.plazaTurf,
  path: COLORS.plazaPath,
  'sports-turf': COLORS.footballTurf,
}

function canvas(size: number, background: string) {
  const element = document.createElement('canvas')
  element.width = element.height = size
  const context = element.getContext('2d') as CanvasRenderingContext2D
  context.fillStyle = background
  context.fillRect(0, 0, size, size)
  const scale = size / (SURROUND_M * 2)
  context.setTransform(scale, 0, 0, scale, size / 2, size / 2)
  return context
}

function trace(context: CanvasRenderingContext2D, rings: Vec2[][]) {
  context.beginPath()
  for (const ring of rings) {
    ring.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
    context.closePath()
  }
}

function line(context: CanvasRenderingContext2D, points: Vec2[], width: number) {
  context.beginPath()
  points.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
  context.lineWidth = width
  context.stroke()
}

/** Red: top of the buildings, green: top of the trees, blue: how closely their crowns cover the sky. */
export function heightPicture(buildings: Structure[], plants: Plants, size: number): HTMLCanvasElement {
  const context = canvas(size, '#000000')
  const level = (metres: number) => Math.round((Math.min(metres, PLAN_TOP_M) / PLAN_TOP_M) * 255)
  // Where things overlap the taller one counts, for each of the three on its own.
  context.globalCompositeOperation = 'lighten'
  for (const rings of surroundings.buildings) {
    trace(context, rings)
    context.fillStyle = `rgb(${level(OUTSIDE_M)},0,0)`
    context.fill('evenodd')
  }
  for (const { geometry, heightM } of buildings) {
    trace(context, geometry.polygons.flat())
    context.fillStyle = `rgb(${level(heightM)},0,0)`
    context.fill('evenodd')
  }
  const crown = (x: number, z: number, radius: number, top: number, cover: number) => {
    const reach = radius * 1.15
    const shade = context.createRadialGradient(x, z, 0, x, z, reach)
    shade.addColorStop(0, `rgb(0,${level(top)},${Math.round(cover * 255)})`)
    shade.addColorStop(0.6, `rgb(0,${level(top * 0.9)},${Math.round(cover * 230)})`)
    shade.addColorStop(1, 'rgb(0,0,0)')
    context.fillStyle = shade
    context.fillRect(x - reach, z - reach, reach * 2, reach * 2)
  }
  for (const tree of [...plants.broad, ...plants.woods]) crown(tree.x, tree.z, tree.rx, tree.y + tree.ry, 0.9)
  for (const palm of plants.palms) crown(palm.x, palm.z, 2.4 * palm.rx, palm.y + 0.6, 0.4)
  return context.canvas
}

/** Colour of the ground, buildings and trees left out. */
export function groundPicture(campus: CampusData, size: number): HTMLCanvasElement {
  const context = canvas(size, FIELDS[1])
  const fill = (rings: Vec2[][], color: string) => {
    trace(context, rings)
    context.fillStyle = color
    context.fill('evenodd')
  }
  context.lineCap = context.lineJoin = 'round'
  for (const { points, kind } of surroundings.roads) {
    context.strokeStyle = kind === 'footway' ? '#a2957e' : '#61615e'
    line(context, points, kind === 'primary' ? 11 : 6)
  }
  fill([campus.boundary], LAWNS[1])
  for (const { kind, polygons } of campus.areas) if (kind === 'grass') for (const polygon of polygons) fill(polygon, COLORS.grass)
  for (const { polygons } of siteDetails.wetlands) for (const polygon of polygons) fill(polygon, '#46585a')
  for (const ring of plazaApron(campus)) fill([ring], COLORS.concrete)
  for (const { surface, points } of roadStretches(campus)) {
    context.strokeStyle = { concrete: COLORS.concrete, walk: COLORS.park, sand: COLORS.sandTrack, footway: COLORS.footway }[surface]
    line(context, points, surface === 'walk' ? 14 : surface === 'footway' ? ROAD_WIDTH_M.footway : ROAD_WIDTH_M.service)
  }
  for (const ring of [...PAVED, forecourtRing(campus)]) fill([ring], COLORS.concrete)
  for (const { kind, polygons } of campus.areas) if (kind !== 'grass') for (const polygon of polygons) fill(polygon, kind === 'park' ? COLORS.park : COLORS.track)
  context.strokeStyle = COLORS.trackLine
  for (const { points } of campus.trackLines) line(context, points, TRACK_LINE_WIDTH_M)
  for (const { kind, polygon } of landmarks.surfaces) fill([polygon], SURFACE[kind] ?? COLORS.concrete)
  return context.canvas
}
