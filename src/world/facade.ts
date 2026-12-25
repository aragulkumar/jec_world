/**
 * Procedural facade kit. Everything here is a display estimate built from the mapped footprint and
 * data/appearance.json; nothing is surveyed. Buildings seen in the owner's video have their own
 * builders in ./buildings, the rest share the generic look below.
 */
import * as THREE from 'three'
import type { BuildingAppearance, FacadeStyle } from '../contracts'
import { appearance } from '../data/appearance'
import type { Structure, Ring, Vec2 } from '../data/campus'
import { buildArcade } from './buildings/arcade'
import { buildBlue } from './buildings/blue'
import { buildGlasshouse } from './buildings/glasshouse'
import { facingEdge, ringEdges, wallPoint, type Edge } from './buildings/frames'
import type { FinialPlacement, Obstacle, Parts, SignPlacement } from './buildings/parts'
import { buildPlain } from './buildings/plain'
import { Solid } from './buildings/solid'
import { buildUniversity } from './buildings/university'
import { FLOOR_HEIGHT_M, PARAPET_HEIGHT_M } from './config'
import { noise } from './foliage'

export { ringEdges, wallPoint, type Edge } from './buildings/frames'
export type { SignPlacement } from './buildings/parts'

const FALLBACK_STYLE: FacadeStyle = {
  wall: '#f2efe7',
  trim: '#d9a441',
  roof: '#aaa59a',
  glass: '#34434d',
  bayM: 3.8,
  arched: true,
  pilasters: false,
  finials: false,
}

const PORTICO_DEPTH_M = 5.5
const PLINTH = '#8a7f72'
const DOOR = '#6b3f26'
/** Window heads sit this far above each floor, under the sunshade. */
const SHADE_M = 2.8
const PORTICO_HEIGHT_M = 4.2
const BAY_PROJECTION_M = 0.7
const BAY_RAISE_M = 3

export function styleFor(id: string): FacadeStyle {
  const entry: BuildingAppearance | undefined = appearance.buildings[id]
  return (entry && appearance.styles[entry.style]) || appearance.styles.plain || FALLBACK_STYLE
}

export interface WindowPlacement {
  x: number
  y: number
  z: number
  yaw: number
  width: number
  height: number
  arched: boolean
  lit: boolean
  frame: string
  glass: string
}

export interface RooftopPlacement {
  kind: 'unit' | 'tank'
  x: number
  y: number
  z: number
  yaw: number
  scale: [number, number, number]
}

export interface FacadeModel {
  geometry: THREE.BufferGeometry
  /** drawn by the facade material, which puts the openings into the walls itself */
  shaded: boolean
  windows: WindowPlacement[]
  finials: FinialPlacement[]
  signs: SignPlacement[]
  rooftop: RooftopPlacement[]
  /** walk-mode circles for parts that stand proud of the footprint */
  obstacles: Obstacle[]
}

/** Footprint of an entrance portico, used to keep paving in front of the right wall. */
export interface EntranceFrame {
  edge: Edge
  u: number
}

/** Inside the outer ring and outside any courtyard. */
function inRoof([x, z]: Vec2, polygon: Ring[]): boolean {
  const inside = (ring: Ring) => {
    let odd = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, zi] = ring[i]
      const [xj, zj] = ring[j]
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) odd = !odd
    }
    return odd
  }
  return inside(polygon[0]) && !polygon.slice(1).some(inside)
}

export function entranceFrame(building: Structure): EntranceFrame | null {
  const facing = appearance.buildings[building.id]?.portico?.facing
  const edge = facing && facingEdge(building.geometry.polygons, facing)
  return edge && edge.length > 14 ? { edge, u: edge.length / 2 } : null
}

class MeshBuilder {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private readonly color = new THREE.Color()

  triangle(a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, c: THREE.Vector3Tuple, normal: THREE.Vector3Tuple, color: string) {
    const abx = b[0] - a[0]
    const aby = b[1] - a[1]
    const abz = b[2] - a[2]
    const acx = c[0] - a[0]
    const acy = c[1] - a[1]
    const acz = c[2] - a[2]
    const facing =
      (aby * acz - abz * acy) * normal[0] + (abz * acx - abx * acz) * normal[1] + (abx * acy - aby * acx) * normal[2]
    this.color.set(color)
    for (const vertex of facing >= 0 ? [a, b, c] : [a, c, b]) {
      this.positions.push(...vertex)
      this.normals.push(...normal)
      this.colors.push(this.color.r, this.color.g, this.color.b)
    }
  }

  quad(
    a: THREE.Vector3Tuple,
    b: THREE.Vector3Tuple,
    c: THREE.Vector3Tuple,
    d: THREE.Vector3Tuple,
    normal: THREE.Vector3Tuple,
    color: string,
  ) {
    this.triangle(a, b, c, normal, color)
    this.triangle(a, c, d, normal, color)
  }

  /** Box sitting against a wall: front, sides and top, plus the underside when it is raised. */
  box(edge: Edge, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, color: string) {
    const at = (u: number, y: number, d: number): THREE.Vector3Tuple => {
      const [x, z] = wallPoint(edge, u, d)
      return [x, y, z]
    }
    const { ux, uz, nx, nz } = edge
    this.quad(at(u0, y0, d1), at(u1, y0, d1), at(u1, y1, d1), at(u0, y1, d1), [nx, 0, nz], color)
    this.quad(at(u0, y0, d0), at(u0, y0, d1), at(u0, y1, d1), at(u0, y1, d0), [-ux, 0, -uz], color)
    this.quad(at(u1, y0, d0), at(u1, y0, d1), at(u1, y1, d1), at(u1, y1, d0), [ux, 0, uz], color)
    this.quad(at(u0, y1, d0), at(u1, y1, d0), at(u1, y1, d1), at(u0, y1, d1), [0, 1, 0], color)
    if (y0 > 0.5) this.quad(at(u0, y0, d0), at(u1, y0, d0), at(u1, y0, d1), at(u0, y0, d1), [0, -1, 0], color)
  }

  /** Triangular pediment prism with its base at y0. */
  pediment(edge: Edge, u0: number, u1: number, y0: number, rise: number, d0: number, d1: number, color: string, cap: string) {
    const at = (u: number, y: number, d: number): THREE.Vector3Tuple => {
      const [x, z] = wallPoint(edge, u, d)
      return [x, y, z]
    }
    const mid = (u0 + u1) / 2
    const { ux, uz, nx, nz } = edge
    this.triangle(at(u0, y0, d1), at(u1, y0, d1), at(mid, y0 + rise, d1), [nx, 0, nz], color)
    this.triangle(at(u0, y0, d0), at(u1, y0, d0), at(mid, y0 + rise, d0), [-nx, 0, -nz], color)
    const half = mid - u0
    const slope = Math.hypot(half, rise)
    const side = rise / slope
    const up = half / slope
    this.quad(at(u0, y0, d0), at(u0, y0, d1), at(mid, y0 + rise, d1), at(mid, y0 + rise, d0), [-ux * side, up, -uz * side], cap)
    this.quad(at(u1, y0, d0), at(u1, y0, d1), at(mid, y0 + rise, d1), at(mid, y0 + rise, d0), [ux * side, up, uz * side], cap)
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.computeBoundingSphere()
    return geometry
  }
}

/** Double door with a frame, a slab canopy and two shallow steps. */
function addDoor(builder: MeshBuilder, edge: Edge, style: FacadeStyle) {
  const mid = edge.length / 2
  builder.box(edge, mid - 1.3, mid + 1.3, 0, 2.75, 0, 0.22, style.trim)
  builder.box(edge, mid - 1.1, mid - 0.03, 0, 2.55, 0.22, 0.28, DOOR)
  builder.box(edge, mid + 0.03, mid + 1.1, 0, 2.55, 0.22, 0.28, DOOR)
  builder.box(edge, mid - 2, mid + 2, 2.9, 3.12, 0, 1.5, style.trim)
  builder.box(edge, mid - 1.9, mid + 1.9, 0, 0.14, 0, 1.6, '#b9b2a4')
  builder.box(edge, mid - 1.6, mid + 1.6, 0.14, 0.28, 0, 1.1, '#c6bfb1')
}

/** A stair head on the roof, the first of a few spots that fits well inside the outline. */
function addStairHead(builder: MeshBuilder, polygon: Ring[], wall: Edge, roofY: number, style: FacadeStyle) {
  const { ux, uz, nx, nz, length } = wall
  for (const [along, inward] of [[0.18, 5], [0.8, 5], [0.3, 7], [0.65, 8], [0.5, 11]]) {
    const [cx, cz] = wallPoint(wall, length * along, -inward)
    const fits = [[0, 0], [-2.8, -2.6], [2.8, -2.6], [2.8, 2.6], [-2.8, 2.6]].every(([du, dd]) =>
      inRoof([cx + ux * du + nx * dd, cz + uz * du + nz * dd], polygon),
    )
    if (!fits) continue
    // A frame centred on the spot, facing the same way as the wall.
    const local: Edge = { ax: cx - ux * 2, az: cz - uz * 2, ux, uz, nx, nz, length: 4 }
    builder.box(local, 0, 4, roofY, roofY + 2.6, -1.8, 1.8, style.wall)
    builder.box(local, -0.2, 4.2, roofY + 2.6, roofY + 2.85, -2, 2, style.trim)
    builder.box(local, 1.4, 2.6, roofY, roofY + 2, 1.8, 1.86, DOOR)
    return
  }
}

/** Stable pseudo-random choice of which windows are lit after dark. */
function isLit(x: number, y: number, z: number): boolean {
  const value = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  return value - Math.floor(value) < 0.42
}

const cache = new WeakMap<Structure, Map<boolean, FacadeModel>>()

/**
 * Facades are built once per building and level of detail, and shared by the renderer and walk-mode
 * collision; the obstacles are the same in both.
 */
export function facadeFor(building: Structure, fine = false): FacadeModel {
  let models = cache.get(building)
  if (!models) cache.set(building, (models = new Map()))
  let model = models.get(fine)
  if (!model) models.set(fine, (model = seenFacade(building, fine) ?? buildFacade(building)))
  return model
}

/** Buildings whose look was read from the video. */
function seenFacade(building: Structure, fine: boolean): FacadeModel | null {
  const entry: BuildingAppearance | undefined = appearance.buildings[building.id]
  const parts: Parts = { solid: new Solid(), finials: [], signs: [], obstacles: [] }
  const style = styleFor(building.id)
  const { polygons } = building.geometry
  if (entry?.model === 'blue') buildBlue(polygons, style, parts, fine)
  else if (entry?.model === 'university') buildUniversity(building.id, polygons, style, parts, fine)
  else if (entry?.model === 'shops' || entry?.model === 'annex') buildGlasshouse(entry.model, polygons, style, parts)
  else if (entry?.model) buildPlain(entry.model, polygons, style, parts, fine)
  else if (entry?.arcade && entry.levels && entry.levelM) {
    const { arcade: look, levels, levelM } = entry
    buildArcade({ id: building.id, number: building.number ?? 0, polygons, levels, levelM, style, look, fine }, parts)
  } else return null
  const { solid, ...placements } = parts
  return { geometry: solid.build(), shaded: true, windows: [], rooftop: [], ...placements }
}

function buildFacade(building: Structure): FacadeModel {
  const style = styleFor(building.id)
  const builder = new MeshBuilder()
  const windows: WindowPlacement[] = []
  const finials: FinialPlacement[] = []
  const signs: SignPlacement[] = []
  const rooftop: RooftopPlacement[] = []
  const obstacles: FacadeModel['obstacles'] = []
  const height = building.heightM
  const roofY = height - PARAPET_HEIGHT_M
  const floors = Math.max(1, Math.round(building.floors))
  const entrance = entranceFrame(building)
  const portico = appearance.buildings[building.id]?.portico
  const frame = `#${new THREE.Color(style.wall).lerp(new THREE.Color(style.trim), 0.28).getHexString()}`

  const addWindows = (edge: Edge, centre: number, spacing: number, d: number, floor: number) => {
    // Arched styles use the paired openings typical of the campus blocks.
    const room = Math.min(spacing, 4.6)
    const pair = style.arched && room >= 2.7
    const width = pair ? Math.min(1.2, room * 0.3) : Math.min(1.7, room * 0.55)
    const offsets = pair ? [-width * 0.68, width * 0.68] : [0]
    for (const offset of offsets) {
      const [x, z] = wallPoint(edge, centre + offset, d)
      const y = floor * FLOOR_HEIGHT_M + 0.75
      windows.push({
        x,
        y,
        z,
        yaw: Math.atan2(edge.nx, edge.nz),
        width,
        height: 1.95,
        arched: style.arched,
        lit: isLit(x, y, z),
        frame,
        glass: style.glass,
      })
    }
  }

  for (const polygon of building.geometry.polygons) {
    const roofPoints = polygon.map((ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)))
    const flat = roofPoints.flat()
    for (const face of THREE.ShapeUtils.triangulateShape(roofPoints[0], roofPoints.slice(1))) {
      const [a, b, c] = face.map((index): THREE.Vector3Tuple => [flat[index].x, roofY, flat[index].y])
      builder.triangle(a, b, c, [0, 1, 0], style.roof)
    }

    // Plant and water tanks, placed well inside the roof edge. Illustrative only.
    const outline = ringEdges(polygon[0], false)
    const longest = outline.reduce((best, edge) => (edge.length > best.length ? edge : best), outline[0])
    const xs = polygon[0].map((point) => point[0])
    const zs = polygon[0].map((point) => point[1])
    for (let x = Math.min(...xs) + 4; x < Math.max(...xs); x += 7) {
      for (let z = Math.min(...zs) + 4; z < Math.max(...zs); z += 7) {
        const pick = noise(x, z, 21)
        if (pick > 0.34) continue
        const inset = 2.6
        const corners: Vec2[] = [[x, z], [x - inset, z - inset], [x + inset, z - inset], [x + inset, z + inset], [x - inset, z + inset]]
        if (!corners.every((corner) => inRoof(corner, polygon))) continue
        const tank = pick < 0.07
        rooftop.push({
          kind: tank ? 'tank' : 'unit',
          x,
          y: roofY,
          z,
          yaw: Math.atan2(longest.nx, longest.nz),
          scale: tank ? [1.3, 1.5, 1.3] : [1.2 + noise(x, z, 22) * 2.2, 0.5 + noise(x, z, 23) * 0.9, 1 + noise(x, z, 24) * 1.4],
        })
      }
    }

    // Buildings without a portico get one estimated door on their longest wall.
    const doorEdge = entrance === null && polygon === building.geometry.polygons[0] && longest.length > 8 ? longest : null

    addStairHead(builder, polygon, longest, roofY, style)

    polygon.forEach((ring, ringIndex) => {
      for (const edge of ringEdges(ring, ringIndex > 0)) {
        const { length, nx, nz } = edge
        const [ax, az] = wallPoint(edge, 0, 0)
        const [bx, bz] = wallPoint(edge, length, 0)
        builder.quad([ax, 0, az], [bx, 0, bz], [bx, height, bz], [ax, height, az], [nx, 0, nz], style.wall)
        if (length < 1.5) continue

        const hasDoor =
          doorEdge !== null && ringIndex === 0 && Math.abs(edge.ax - doorEdge.ax) + Math.abs(edge.az - doorEdge.az) < 0.01
        builder.box(edge, 0, length, 0, 0.6, 0, 0.2, PLINTH)
        if (hasDoor) addDoor(builder, edge, style)
        for (let floor = 1; floor <= floors; floor += 1) {
          const y = floor * FLOOR_HEIGHT_M
          builder.box(edge, 0, length, y - 0.14, y + 0.14, 0, 0.16, style.trim)
        }
        builder.box(edge, -0.15, length + 0.15, height - 0.22, height + 0.08, -0.25, 0.28, style.trim)
        // Inner face of the parapet, seen from above.
        const [ix, iz] = wallPoint(edge, 0, -0.25)
        const [jx, jz] = wallPoint(edge, length, -0.25)
        builder.quad([ix, roofY, iz], [jx, roofY, jz], [jx, height, jz], [ix, height, iz], [-nx, 0, -nz], style.wall)
        if (length < 3) continue

        // Continuous concrete sunshade over each row of windows.
        for (let floor = 0; floor < floors; floor += 1) {
          const y = floor * FLOOR_HEIGHT_M + SHADE_M
          builder.box(edge, 0, length, y, y + 0.1, 0, 0.55, style.wall)
        }

        const bays = Math.max(1, Math.round(length / style.bayM))
        const spacing = length / bays
        const isFront =
          entrance !== null && ringIndex === 0 && Math.abs(edge.ax - entrance.edge.ax) + Math.abs(edge.az - entrance.edge.az) < 0.01
        const centralHalf = isFront ? Math.min(length * 0.17, 9.5) : 0

        for (let bay = 0; bay < bays; bay += 1) {
          const centre = (bay + 0.5) * spacing
          if (isFront && Math.abs(centre - length / 2) < centralHalf + spacing * 0.3) continue
          const atDoor = hasDoor && Math.abs(centre - length / 2) < spacing * 0.5 + 1.6
          for (let floor = atDoor ? 1 : 0; floor < floors; floor += 1) addWindows(edge, centre, spacing, 0, floor)
        }

        for (let line = 0; line <= bays; line += 1) {
          const u = THREE.MathUtils.clamp(line * spacing, 0.25, length - 0.25)
          const hidden = isFront && Math.abs(u - length / 2) < centralHalf + 0.3
          if (hidden) continue
          if (style.pilasters) builder.box(edge, u - 0.24, u + 0.24, 0, height, 0, 0.28, style.trim)
          if (style.finials && line % 2 === 0) {
            const [x, z] = wallPoint(edge, u, 0)
            finials.push({ x, y: height, z, yaw: Math.atan2(nx, nz), color: style.trim })
          }
        }

        if (!isFront || !entrance || !portico) continue

        // Raised, pedimented central bay.
        const u0 = length / 2 - centralHalf
        const u1 = length / 2 + centralHalf
        const top = height + BAY_RAISE_M
        builder.box(edge, u0, u1, 0, top, 0, BAY_PROJECTION_M, style.wall)
        builder.box(edge, u0 - 0.2, u1 + 0.2, top - 0.25, top + 0.1, 0, BAY_PROJECTION_M + 0.25, style.trim)
        builder.pediment(edge, u0, u1, top + 0.1, Math.min(3.2, centralHalf * 0.4), 0, BAY_PROJECTION_M, style.wall, style.trim)
        const inner = Math.max(1, Math.round((centralHalf * 2) / style.bayM))
        const innerSpacing = (centralHalf * 2) / inner
        for (let bay = 0; bay < inner; bay += 1) {
          for (let floor = 1; floor <= floors; floor += 1) {
            addWindows(edge, u0 + (bay + 0.5) * innerSpacing, innerSpacing, BAY_PROJECTION_M, floor)
          }
        }
        for (let line = 0; line <= inner; line += 1) {
          const u = THREE.MathUtils.clamp(u0 + line * innerSpacing, u0 + 0.25, u1 - 0.25)
          builder.box(edge, u - 0.24, u + 0.24, 0, top, BAY_PROJECTION_M, BAY_PROJECTION_M + 0.25, style.trim)
        }
        for (let floor = 1; floor <= floors; floor += 1) {
          const y = floor * FLOOR_HEIGHT_M
          builder.box(edge, u0, u1, y - 0.14, y + 0.14, BAY_PROJECTION_M, BAY_PROJECTION_M + 0.14, style.trim)
        }
        builder.box(edge, length / 2 - 1.8, length / 2 + 1.8, 0, 3, BAY_PROJECTION_M, BAY_PROJECTION_M + 0.08, style.glass)

        for (let u = u0 + 0.5; u <= u1 - 0.5; u += 0.8) {
          const [cx, cz] = wallPoint(edge, u, 0.1)
          obstacles.push({ x: cx, z: cz, r: BAY_PROJECTION_M })
        }

        // Columned entrance portico with steps and a sign board.
        const half = Math.min(length * 0.24, 15)
        const p0 = length / 2 - half
        const p1 = length / 2 + half
        const columns = Math.max(2, Math.round((half * 2) / 5.4))
        for (let column = 0; column <= columns; column += 1) {
          const u = p0 + 0.4 + (column * (half * 2 - 0.8)) / columns
          builder.box(edge, u - 0.28, u + 0.28, 0, PORTICO_HEIGHT_M, PORTICO_DEPTH_M - 0.7, PORTICO_DEPTH_M - 0.14, style.trim)
          const [cx, cz] = wallPoint(edge, u, PORTICO_DEPTH_M - 0.42)
          obstacles.push({ x: cx, z: cz, r: 0.35 })
        }
        builder.box(edge, p0, p1, PORTICO_HEIGHT_M, PORTICO_HEIGHT_M + 0.5, 0, PORTICO_DEPTH_M, style.trim)
        builder.box(edge, p0 + 0.15, p1 - 0.15, PORTICO_HEIGHT_M + 0.5, PORTICO_HEIGHT_M + 1.9, PORTICO_DEPTH_M - 0.5, PORTICO_DEPTH_M - 0.15, style.wall)
        builder.pediment(edge, length / 2 - half * 0.75, length / 2 + half * 0.75, PORTICO_HEIGHT_M + 1.9, 0.9, PORTICO_DEPTH_M - 0.5, PORTICO_DEPTH_M - 0.15, style.wall, style.trim)
        builder.box(edge, p0, p1, 0, 0.3, 0, PORTICO_DEPTH_M + 0.6, '#b9b2a4')
        if (portico.sign) {
          const [x, z] = wallPoint(edge, length / 2, PORTICO_DEPTH_M - 0.12)
          signs.push({
            id: building.id,
            text: portico.sign,
            x,
            y: PORTICO_HEIGHT_M + 1.22,
            z,
            yaw: Math.atan2(nx, nz),
            width: Math.min(half * 1.8, 18),
            height: 1.3,
          })
        }
      }
    })
  }

  return { geometry: builder.build(), shaded: false, windows, finials, signs, rooftop, obstacles }
}
