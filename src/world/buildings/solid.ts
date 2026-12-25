/** Collects the walls, roofs and trim of one building into a single mesh for the facade material. */
import * as THREE from 'three'
import type { Ring } from '../../data/campus'
import { at, type Frame, type Point } from './frames'
import { openingIndex, openingLevel, type OpeningName } from './openings'

export interface Finish {
  color: string
  /** 0 is freshly painted, 0.9 is streaked and stained */
  wear?: number
}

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
}

/** The fraction next to the opening's index; the small offset survives interpolation in the shader. */
const wearCode = (wear: number) => 0.05 + Math.min(0.9, wear)

const UP: Point = [0, 1, 0]
const DOWN: Point = [0, -1, 0]

export class Solid {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly colors: number[] = []
  private readonly facade: number[] = []
  private readonly indices: number[] = []
  private readonly tint = new THREE.Color()

  /** Convex face with its corners in order; it is turned to face along the normal. */
  face(points: Point[], normal: Point, { color, wear = 0 }: Finish, coords?: [number, number][], bay = 1, opening = 0) {
    const [a, b, c] = points
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const facing =
      (ab[1] * ac[2] - ab[2] * ac[1]) * normal[0] +
      (ab[2] * ac[0] - ab[0] * ac[2]) * normal[1] +
      (ab[0] * ac[1] - ab[1] * ac[0]) * normal[2]
    const first = this.positions.length / 3
    this.tint.set(color)
    points.forEach((point, index) => {
      this.positions.push(...point)
      this.normals.push(...normal)
      this.colors.push(this.tint.r, this.tint.g, this.tint.b)
      const [x, y] = coords?.[index] ?? [0, 0]
      this.facade.push(x, y, bay, opening + wearCode(wear))
    })
    for (let index = 2; index < points.length; index += 1) {
      if (facing >= 0) this.indices.push(first, first + index - 1, first + index)
      else this.indices.push(first, first + index, first + index - 1)
    }
  }

  /** Upright panel in a wall's own coordinates, `d` metres in front of it. */
  wall(frame: Frame, x0: number, x1: number, y0: number, y1: number, finish: Finish, openings?: Openings, d = 0) {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return
    const corners: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
    const points = corners.map(([x, y]) => at(frame, x, y, d))
    const normal: Point = [frame.nx, 0, frame.nz]
    if (!openings) {
      this.face(points, normal, finish)
      return
    }
    const { name, bay, from, floor = 0, seed = 0, level = openingLevel(name) } = openings
    const stretch = openingLevel(name) / level
    // Bay centres fall on whole multiples of the bay width in the shader's coordinates.
    const shift = (seed % 60) * bay - from - bay / 2
    this.face(points, normal, finish, corners.map(([x, y]) => [x + shift, (y - floor) * stretch]), bay, openingIndex(name))
  }

  /** Box against a wall: front, ends and top, with the underside and back on request. */
  box(
    frame: Frame,
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    [d0, d1]: [number, number],
    finish: Finish,
    { front = true, back = false, bottom = y0 > 0.5, top = true, ends = true }: BoxFaces = {},
  ) {
    const p = (x: number, y: number, d: number) => at(frame, x, y, d)
    const { rx, rz, nx, nz } = frame
    if (front) this.face([p(x0, y0, d1), p(x1, y0, d1), p(x1, y1, d1), p(x0, y1, d1)], [nx, 0, nz], finish)
    if (back) this.face([p(x0, y0, d0), p(x1, y0, d0), p(x1, y1, d0), p(x0, y1, d0)], [-nx, 0, -nz], finish)
    if (ends) {
      this.face([p(x0, y0, d0), p(x0, y0, d1), p(x0, y1, d1), p(x0, y1, d0)], [-rx, 0, -rz], finish)
      this.face([p(x1, y0, d0), p(x1, y0, d1), p(x1, y1, d1), p(x1, y1, d0)], [rx, 0, rz], finish)
    }
    if (top) this.face([p(x0, y1, d0), p(x1, y1, d0), p(x1, y1, d1), p(x0, y1, d1)], UP, finish)
    if (bottom) this.face([p(x0, y0, d0), p(x1, y0, d0), p(x1, y0, d1), p(x0, y0, d1)], DOWN, finish)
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
    this.face([p(ax, ay + low, d1), p(bx, by + low, d1), p(bx, by + high, d1), p(ax, ay + high, d1)], [nx, 0, nz], finish)
    this.face([p(ax, ay + low, d0), p(bx, by + low, d0), p(bx, by + high, d0), p(ax, ay + high, d0)], [-nx, 0, -nz], finish)
    this.face([p(ax, ay + high, d0), p(bx, by + high, d0), p(bx, by + high, d1), p(ax, ay + high, d1)], up, finish)
    this.face([p(ax, ay + low, d0), p(bx, by + low, d0), p(bx, by + low, d1), p(ax, ay + low, d1)], [-up[0], -up[1], -up[2]], finish)
  }

  /** Upright round column. */
  column(x: number, z: number, radius: number, y0: number, y1: number, sides: number, finish: Finish) {
    const ring = Array.from({ length: sides }, (_, index) => {
      const angle = (index / sides) * Math.PI * 2
      return [Math.cos(angle), Math.sin(angle)]
    })
    const first = this.positions.length / 3
    this.tint.set(finish.color)
    for (const y of [y0, y1]) {
      for (const [cx, cz] of ring) {
        this.positions.push(x + cx * radius, y, z + cz * radius)
        this.normals.push(cx, 0, cz)
        this.colors.push(this.tint.r, this.tint.g, this.tint.b)
        this.facade.push(0, 0, 1, wearCode(finish.wear ?? 0))
      }
    }
    for (let index = 0; index < sides; index += 1) {
      const next = (index + 1) % sides
      this.indices.push(first + index, first + sides + index, first + next, first + next, first + sides + index, first + sides + next)
    }
  }

  /** Round body from a profile of (radius, height) points going up; each band keeps its own slope. */
  lathe(x: number, z: number, profile: [number, number][], sides: number, finish: Finish) {
    this.tint.set(finish.color)
    for (let band = 1; band < profile.length; band += 1) {
      const [r0, y0] = profile[band - 1]
      const [r1, y1] = profile[band]
      const run = Math.hypot(r1 - r0, y1 - y0)
      const [out, up] = [(y1 - y0) / run, (r0 - r1) / run]
      const first = this.positions.length / 3
      for (let index = 0; index <= sides; index += 1) {
        const angle = (index / sides) * Math.PI * 2
        const [cx, cz] = [Math.cos(angle), Math.sin(angle)]
        for (const [r, y] of [[r0, y0], [r1, y1]]) {
          this.positions.push(x + cx * r, y, z + cz * r)
          this.normals.push(cx * out, up, cz * out)
          this.colors.push(this.tint.r, this.tint.g, this.tint.b)
          this.facade.push(0, 0, 1, wearCode(finish.wear ?? 0))
        }
        if (index === sides) continue
        const [a, b, c, d] = [0, 1, 2, 3].map((offset) => first + index * 2 + offset)
        if (r0 > 0.001) this.indices.push(a, b, c)
        if (r1 > 0.001) this.indices.push(c, b, d)
      }
    }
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
    const geometry = new THREE.BufferGeometry()
    const count = this.positions.length / 3
    const pack = (values: number[], stride: number, limit: number) => {
      const packed = limit === 127 ? new Int8Array(count * 4) : new Uint16Array(count * 4)
      for (let index = 0; index < count; index += 1) {
        for (let axis = 0; axis < stride; axis += 1) packed[index * 4 + axis] = Math.round(values[index * stride + axis] * limit)
        if (limit !== 127) packed[index * 4 + 3] = limit
      }
      return new THREE.BufferAttribute(packed, 4, true)
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', pack(this.normals, 3, 127))
    geometry.setAttribute('color', pack(this.colors, 3, 65535))
    geometry.setAttribute('facade', new THREE.Float32BufferAttribute(this.facade, 4))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return geometry
  }
}
