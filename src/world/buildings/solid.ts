/** Collects the walls, roofs and trim of one building into a single mesh for the facade material. */
import * as THREE from 'three'
import type { Ring } from '../../data/campus'
import type { Finish } from '../materials/kinds'
import { SurfaceMesh, type Edges, type Point } from '../materials/surfaceMesh'
import { Stack } from '../stack'
import { at, type Frame } from './frames'
import { openingIndex, openingLevel, type OpeningName } from './openings'

export type { Finish } from '../materials/kinds'
export type { Edges } from '../materials/surfaceMesh'

/** Openings on a wall panel, repeated once per bay and level. */
export interface Openings {
  name: OpeningName
  /** bay width */
  bay: number
  /** wall x of the left edge of any bay */
  from: number
  /** height of a level's floor, and floor to floor where it differs from the opening's own */
  floor?: number
  level?: number
  /** shifts the random choice of open doors and lit rooms */
  seed?: number
}

interface BoxFaces {
  front?: boolean
  back?: boolean
  bottom?: boolean
  top?: boolean
  ends?: boolean
  /** this end lies in one plane with the wall round the corner */
  flush?: 'left' | 'right'
}

const UP: Point = [0, 1, 0]
const DOWN: Point = [0, -1, 0]

export class Solid extends SurfaceMesh {
  private readonly facade = new Stack(Float32Array, 8192)
  /** bay width and opening of the face being added; round bodies have a width of -1 */
  private bay = 1
  private opening = 0

  protected override vertex(point: Point, normal: Point, finish: Finish, edges: Edges, coords?: readonly number[]) {
    super.vertex(point, normal, finish, edges)
    const at = this.facade.add(4)
    const { data } = this.facade
    if (coords) {
      data[at] = coords[0]
      data[at + 1] = coords[1]
    }
    data[at + 2] = this.bay
    // Half a step more, so that the shader can cut it off to a whole number.
    data[at + 3] = this.opening + 0.5
  }

  /** Convex face with its corners in order; it is turned to face along the normal. Only four corners can have edges. */
  face(points: Point[], normal: Point, finish: Finish, edges?: Edges, coords?: [number, number][], bay = 1, opening = 0) {
    this.bay = bay
    this.opening = opening
    this.polygon(points, normal, finish, edges, coords)
  }

  /** Upright panel in a wall's own coordinates, `d` metres in front of it. Edges run bottom, right, top, left. */
  wall(frame: Frame, x0: number, x1: number, y0: number, y1: number, finish: Finish, openings?: Openings, d = 0, edges: Edges = [y0 < 0.01 ? -1 : 0, 0, 0, 0]) {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return
    const corners: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
    const points = corners.map(([x, y]) => at(frame, x, y, d))
    const normal: Point = [frame.nx, 0, frame.nz]
    if (!openings) {
      this.face(points, normal, finish, edges)
      return
    }
    const { name, bay, from, floor = 0, seed = 0, level = openingLevel(name) } = openings
    const stretch = openingLevel(name) / level
    // Bay centres fall on whole multiples of the bay width in the shader's coordinates.
    const shift = (seed % 60) * bay - from - bay / 2
    this.face(points, normal, finish, edges, corners.map(([x, y]) => [x + shift, (y - floor) * stretch]), bay, openingIndex(name))
  }

  /** Box against a wall: front, ends and top, with the underside and back on request. */
  box(
    frame: Frame,
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    [d0, d1]: [number, number],
    finish: Finish,
    { front = true, back = false, bottom = y0 > 0.5, top = true, ends = true, flush }: BoxFaces = {},
  ) {
    const p = (x: number, y: number, d: number) => at(frame, x, y, d)
    const { rx, rz, nx, nz } = frame
    // A side that is not drawn stands against something: the ground, a beam or the wall behind.
    const [under, over, side, behind] = [bottom ? 1 : -1, top ? 1 : -1, ends ? 1 : 0, back ? 1 : -1]
    if (front) this.face([p(x0, y0, d1), p(x1, y0, d1), p(x1, y1, d1), p(x0, y1, d1)], [nx, 0, nz], finish, [under, side, over, side])
    if (back) this.face([p(x0, y0, d0), p(x1, y0, d0), p(x1, y1, d0), p(x0, y1, d0)], [-nx, 0, -nz], finish, [under, side, over, side])
    if (ends) {
      this.face([p(x0, y0, d0), p(x0, y0, d1), p(x0, y1, d1), p(x0, y1, d0)], [-rx, 0, -rz], finish, [under, 1, over, flush === 'left' ? 0 : behind])
      this.face([p(x1, y0, d0), p(x1, y0, d1), p(x1, y1, d1), p(x1, y1, d0)], [rx, 0, rz], finish, [under, 1, over, flush === 'right' ? 0 : behind])
    }
    if (top) this.face([p(x0, y1, d0), p(x1, y1, d0), p(x1, y1, d1), p(x0, y1, d1)], UP, finish, [behind, side, 1, side])
    if (bottom) this.face([p(x0, y0, d0), p(x1, y0, d0), p(x1, y0, d1), p(x0, y0, d1)], DOWN, finish, [behind, side, 1, side])
  }

  /** Slab with a sloped top edge given as (x, y) points left to right, standing on `base`. */
  profile(frame: Frame, edge: [number, number][], base: number, [d0, d1]: [number, number], finish: Finish, cap: Finish) {
    const { rx, rz, nx, nz } = frame
    for (let index = 1; index < edge.length; index += 1) {
      const [ax, ay] = edge[index - 1]
      const [bx, by] = edge[index]
      const front: [number, number][] = [[ax, base], [bx, base]]
      if (by > base + 0.001) front.push([bx, by])
      if (ay > base + 0.001) front.push([ax, ay])
      if (front.length > 2) {
        this.face(front.map(([x, y]) => at(frame, x, y, d1)), [nx, 0, nz], finish)
        this.face(front.map(([x, y]) => at(frame, x, y, d0)), [-nx, 0, -nz], finish)
      }
      const run = Math.hypot(bx - ax, by - ay)
      const slope = (by - ay) / run
      const flat = (bx - ax) / run
      this.face(
        [at(frame, ax, ay, d0), at(frame, bx, by, d0), at(frame, bx, by, d1), at(frame, ax, ay, d1)],
        [-rx * slope, flat, -rz * slope],
        cap,
        [1, 0, 1, 0],
      )
    }
    const [lx, ly] = edge[0]
    const [ex, ey] = edge[edge.length - 1]
    if (ly > base + 0.01) this.face([at(frame, lx, base, d0), at(frame, lx, base, d1), at(frame, lx, ly, d1), at(frame, lx, ly, d0)], [-rx, 0, -rz], finish)
    if (ey > base + 0.01) this.face([at(frame, ex, base, d0), at(frame, ex, base, d1), at(frame, ex, ey, d1), at(frame, ex, ey, d0)], [rx, 0, rz], finish)
  }

  /** Straight member between two wall points, for sloped copings and stairs: `rise` below and above the line. */
  beam(frame: Frame, [ax, ay]: [number, number], [bx, by]: [number, number], [low, high]: [number, number], [d0, d1]: [number, number], finish: Finish) {
    const { rx, rz, nx, nz } = frame
    const p = (x: number, y: number, d: number) => at(frame, x, y, d)
    const run = Math.hypot(bx - ax, by - ay)
    const [slope, flat] = [(by - ay) / run, Math.abs(bx - ax) / run]
    const along = bx > ax ? 1 : -1
    const up: Point = [-rx * slope * along, flat, -rz * slope * along]
    const long: Edges = [1, 0, 1, 0]
    this.face([p(ax, ay + low, d1), p(bx, by + low, d1), p(bx, by + high, d1), p(ax, ay + high, d1)], [nx, 0, nz], finish, long)
    this.face([p(ax, ay + low, d0), p(bx, by + low, d0), p(bx, by + high, d0), p(ax, ay + high, d0)], [-nx, 0, -nz], finish, long)
    this.face([p(ax, ay + high, d0), p(bx, by + high, d0), p(bx, by + high, d1), p(ax, ay + high, d1)], up, finish, long)
    this.face([p(ax, ay + low, d0), p(bx, by + low, d0), p(bx, by + low, d1), p(ax, ay + low, d1)], [-up[0], -up[1], -up[2]], finish, long)
  }

  /** Upright round column between the ground and what it carries. */
  column(x: number, z: number, radius: number, y0: number, y1: number, sides: number, finish: Finish) {
    this.bay = -1
    this.opening = 0
    this.revolve(x, z, [[radius, y0], [radius, y1]], sides, finish, { ends: [-1, -1] })
  }

  /** Round body from a profile of (radius, height) points going up; each band keeps its own slope unless `smooth`. */
  lathe(x: number, z: number, profile: [number, number][], sides: number, finish: Finish, smooth = false) {
    this.bay = -1
    this.opening = 0
    this.revolve(x, z, profile, sides, finish, { smooth })
  }

  /** Flat roof over a footprint with optional courtyards. */
  roof(rings: Ring[], y: number, finish: Finish) {
    const outlines = rings.map((ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)))
    const flat = rings.flat()
    for (const triangle of THREE.ShapeUtils.triangulateShape(outlines[0], outlines.slice(1))) {
      this.face(triangle.map((index): Point => [flat[index][0], y, flat[index][1]]), UP, finish)
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = this.pack()
    geometry.setAttribute('facade', new THREE.BufferAttribute(this.facade.cut(), 4))
    return geometry
  }
}
