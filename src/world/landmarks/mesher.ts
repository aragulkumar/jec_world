/**
 * Collects coloured faces into one geometry, so a whole set of landmarks costs a single draw call.
 * Parts are written in a local frame: +Z is the way a structure faces (the `heading` of its data),
 * +X is to the right of someone looking at that front, +Y is up.
 */
import * as THREE from 'three'
import type { Finish } from '../materials/kinds'
import { halfway, NO_EDGES, SurfaceMesh, type Edges, type Point } from '../materials/surfaceMesh'
import { drawer } from '../drawer'
import { Stack } from '../stack'

export type { Point } from '../materials/surfaceMesh'
export type Flat = [number, number]
/** A colour alone means matt painted plaster. */
export type Look = string | Finish

/** A corner with its own colour and movement. */
export interface Corner {
  at: Point
  look: Look
  motion?: Point
}

interface Data {
  /** takes texture coordinates */
  uv?: boolean
  /** level ground: carries where it lies in the pattern of its slabs instead of the edges of its faces */
  laid?: boolean
  /** takes `motion`, for the animated materials */
  motion?: boolean
  /** drawn by a material that knows nothing of kinds and edges */
  bare?: boolean
  /** what stays below this height throws no shadow, in metres; see Instances.tsx */
  shadowsFrom?: number
}

const finishOf = (look: Look): Finish => (typeof look === 'string' ? { color: look } : look)

const cross = (u: Point, v: Point): Point => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: Point): Point => {
  const length = Math.sqrt(dot(v, v)) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const UP: Point = [0, 1, 0]

/** How slabs lie on the faces added next: the way their rows run, a corner where four meet, and their length and width; 0 for none. */
export interface Laying {
  along: Readonly<Flat>
  from: Readonly<Flat>
  bay: Readonly<Flat>
}
const NO_SLABS: Laying = { along: [1, 0], from: [0, 0], bay: [0, 0] }

/**
 * How long a side of level ground may be where the processor draws: this much on the campus, and more the farther away
 * from it. A triangle that reaches from far behind the viewer to far ahead comes out too high or too low there by more
 * than the thickness of a road, and the land hides what lies on it. Graphics cards are exact enough.
 */
const SIDE_M = 60
const longestSide = (x: number, z: number) => SIDE_M + 0.5 * Math.max(0, Math.sqrt(x * x + z * z) - 480)

/** A corner turned into the world, used again for the next one: `SurfaceMesh` keeps the numbers, not the lists. */
const turned: Point = [0, 0, 0]
const turnedNormal: Point = [0, 0, 0]

export class Mesher extends SurfaceMesh {
  private readonly uvs = new Stack(Float32Array, 0)
  private readonly slabs = new Stack(Float32Array, 0)
  private readonly extra = new Stack(Float32Array, 0)
  laying: Laying = NO_SLABS
  private x = 0
  private z = 0
  private cos = 1
  private sin = 0
  /** Optional per-vertex data for the animated materials; applies to faces added next. */
  motion: Point = [0, 0, 0]

  private readonly data: Data

  constructor(data: Data = {}) {
    super()
    this.data = data
  }

  /** Draws `parts` in the frame of a structure at (x, z) whose front faces `heading`. */
  at(x: number, z: number, heading: number, parts: () => void): this {
    const saved = [this.x, this.z, this.cos, this.sin]
    const yaw = Math.PI - heading
    this.x = x
    this.z = z
    this.cos = Math.cos(yaw)
    this.sin = Math.sin(yaw)
    parts()
    ;[this.x, this.z, this.cos, this.sin] = saved
    return this
  }

  protected override vertex(point: Point, normal: Point, finish: Finish, edges: Edges, coords?: readonly number[]) {
    const { cos, sin } = this
    turned[0] = this.x + point[0] * cos + point[2] * sin
    turned[1] = point[1]
    turned[2] = this.z - point[0] * sin + point[2] * cos
    turnedNormal[0] = normal[0] * cos + normal[2] * sin
    turnedNormal[1] = normal[1]
    turnedNormal[2] = normal[2] * cos - normal[0] * sin
    super.vertex(turned, turnedNormal, finish, edges)
    if (this.data.laid) {
      const { along, from, bay } = this.laying
      const east = turned[0] - from[0]
      const south = turned[2] - from[1]
      const at = this.slabs.add(4)
      const { data } = this.slabs
      data[at] = coords ? coords[0] : east * along[0] + south * along[1]
      data[at + 1] = coords ? coords[1] : south * along[0] - east * along[1]
      data[at + 2] = bay[0]
      data[at + 3] = bay[1]
    }
    if (this.data.uv) {
      const at = this.uvs.add(2)
      if (coords) {
        this.uvs.data[at] = coords[0]
        this.uvs.data[at + 1] = coords[1]
      }
    }
    if (this.data.motion) {
      const at = this.extra.add(3) // first, for it may take a new array
      this.extra.data.set(this.motion, at)
    }
  }

  protected override between(a: number, b: number): number {
    if (this.data.laid) halfway(this.slabs, 4, a, b)
    if (this.data.uv) halfway(this.uvs, 2, a, b)
    if (this.data.motion) halfway(this.extra, 3, a, b)
    return super.between(a, b)
  }

  /** A triangle, counter-clockwise seen from outside. */
  tri(a: Point, b: Point, c: Point, look: Look, uv?: [Flat, Flat, Flat]): this {
    this.polygon([a, b, c], unit(cross(minus(b, a), minus(c, a))), finishOf(look), undefined, uv)
    return this
  }

  /** A flat four-cornered face, counter-clockwise seen from outside. */
  quad(a: Point, b: Point, c: Point, d: Point, look: Look, uv?: [Flat, Flat, Flat, Flat], edges?: Edges): this {
    this.polygon([a, b, c, d], unit(cross(minus(c, a), minus(d, b))), finishOf(look), edges, uv)
    return this
  }

  /** A quad with its corners in either order, facing towards `out`. */
  face(a: Point, b: Point, c: Point, d: Point, out: Point, look: Look, edges?: Edges): this {
    const normal = unit(cross(minus(c, a), minus(d, b)))
    this.polygon([a, b, c, d], dot(normal, out) < 0 ? [-normal[0], -normal[1], -normal[2]] : normal, finishOf(look), edges)
    return this
  }

  /** A triangle with its corners in either order, facing towards `out`. */
  faceTri(a: Point, b: Point, c: Point, out: Point, look: Look): this {
    const normal = unit(cross(minus(b, a), minus(c, a)))
    this.polygon([a, b, c], dot(normal, out) < 0 ? [-normal[0], -normal[1], -normal[2]] : normal, finishOf(look))
    return this
  }

  /** A level or hanging face whose corners differ in colour or movement. */
  blended(corners: Corner[], normal: Point): this {
    const held = this.motion
    const [a, b, c] = corners.map((corner) => corner.at)
    const forward = dot(cross(minus(b, a), minus(c, a)), normal) >= 0
    const first = this.vertices
    for (const { at, look, motion } of corners) {
      this.motion = motion ?? held
      this.vertex(at, normal, finishOf(look), NO_EDGES)
    }
    for (let index = 2; index < corners.length; index += 1) this.triangle(first, first + index - (forward ? 1 : 0), first + index - (forward ? 0 : 1))
    this.motion = held
    return this
  }

  /** Runs `parts` with slabs laid in this way. */
  lay(laying: Laying | undefined, parts: () => void): this {
    this.laying = laying ?? NO_SLABS
    parts()
    this.laying = NO_SLABS
    return this
  }

  /** A flat polygon at height y, facing up. `rim` rounds its edges, for four corners; `coords` places each corner in the pattern. */
  flat(ring: Flat[], y: number, look: Look, rim = false, coords?: readonly Flat[]): this {
    if (ring.length !== 4 && !coords) return this.opened(ring, [], y, look)
    this.polygon(ring.map(([x, z]): Point => [x, y, z]), UP, finishOf(look), rim ? [1, 1, 1, 1] : undefined, coords)
    return this
  }

  /** A flat polygon at height y with openings in it, facing up. */
  opened(ring: Flat[], openings: Flat[][], y: number, look: Look): this {
    const finish = finishOf(look)
    const corners = [ring, ...openings].flat()
    const [contour, ...holes] = [ring, ...openings].map((line) => line.map(([x, z]) => new THREE.Vector2(x, z)))
    for (const triangle of THREE.ShapeUtils.triangulateShape(contour, holes)) this.polygon(triangle.map((index): Point => [corners[index][0], y, corners[index][1]]), UP, finish)
    return this
  }

  /** An axis-aligned box in the local frame. The underside is left out, as standing on something, unless asked for. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, look: Look, bottom = false): this {
    const finish = finishOf(look)
    const sides: Edges = [bottom ? 1 : -1, 1, 1, 1]
    const all: Edges = [1, 1, 1, 1]
    this.polygon([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], UP, finish, all)
    this.polygon([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], finish, sides)
    this.polygon([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], finish, sides)
    this.polygon([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], finish, sides)
    this.polygon([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], finish, sides)
    if (bottom) this.polygon([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], finish, all)
    return this
  }

  /** A convex face facing up whose corners need not lie at one height; `coords` places each in the pattern of the slabs. */
  sheet(corners: Point[], look: Look, coords?: readonly Flat[]): this {
    const normal = unit(cross(minus(corners[1], corners[0]), minus(corners[2], corners[0])))
    this.polygon(corners, normal[1] < 0 ? [-normal[0], -normal[1], -normal[2]] : normal, finishOf(look), undefined, coords)
    return this
  }

  /** The upright sides of an extruded polygon. */
  walls(ring: Flat[], y0: number, y1: number, look: Look): this {
    const turn = ring.reduce((sum, [x, z], index) => {
      const [nx, nz] = ring[(index + 1) % ring.length]
      return sum + x * nz - nx * z
    }, 0)
    const sign = turn >= 0 ? 1 : -1
    const finish = finishOf(look)
    ring.forEach(([ax, az], index) => {
      const [bx, bz] = ring[(index + 1) % ring.length]
      const normal = unit([sign * (bz - az), 0, -sign * (bx - ax)])
      this.polygon([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], normal, finish, [-1, 1, 1, 1])
    })
    return this
  }

  /** An extruded polygon: sides and top. */
  prism(ring: Flat[], y0: number, y1: number, look: Look, top: Look = look): this {
    return this.walls(ring, y0, y1, look).flat(ring, y1, top, true)
  }

  /** A square-section bar between two points, without end caps. */
  bar(a: Point, b: Point, thickness: number, look: Look): this {
    const run = minus(b, a)
    if (dot(run, run) < 1e-8) return this
    const along = unit(run)
    const level = cross(UP, along)
    const side = dot(level, level) < 1e-6 ? ([1, 0, 0] as Point) : unit(level)
    const lift = unit(cross(along, side))
    const half = thickness / 2
    const corner = (p: Point, s: number, l: number): Point => [
      p[0] + (side[0] * s + lift[0] * l) * half,
      p[1] + (side[1] * s + lift[1] * l) * half,
      p[2] + (side[2] * s + lift[2] * l) * half,
    ]
    const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
    const finish = finishOf(look)
    ring.forEach(([s0, l0], index) => {
      const [s1, l1] = ring[(index + 1) % 4]
      const [s, l] = [(s0 + s1) / 2, (l0 + l1) / 2]
      const out: Point = [side[0] * s + lift[0] * l, side[1] * s + lift[1] * l, side[2] * s + lift[2] * l]
      this.polygon([corner(a, s0, l0), corner(a, s1, l1), corner(b, s1, l1), corner(b, s0, l0)], out, finish, [0, 1, 0, 1])
    })
    return this
  }

  /** A square body on (x, z) from a profile of [half width, height] pairs, bottom to top. */
  block(x: number, z: number, profile: readonly Readonly<Flat>[], look: Look): this {
    const finish = finishOf(look)
    /** Whether the profile turns outwards (1) or inwards (-1) at a point. */
    const turn = (point: number) => {
      if (point === 0) return -1
      if (point === profile.length - 1) return 1
      const [[r0, y0], [r1, y1], [r2, y2]] = profile.slice(point - 1, point + 2)
      return (r1 - r0) * (y2 - y1) - (y1 - y0) * (r2 - r1) > 0 ? 1 : -1
    }
    for (let band = 1; band < profile.length; band += 1) {
      const [r0, y0] = profile[band - 1]
      const [r1, y1] = profile[band]
      const edges: Edges = [turn(band - 1), 1, turn(band), 1]
      const [out, up] = [y1 - y0, r0 - r1]
      const length = Math.hypot(out, up) || 1
      for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const corner = (r: number, y: number, side: number): Point => [x + nx * r + nz * r * side, y, z + nz * r - nx * r * side]
        const normal: Point = [(nx * out) / length, up / length, (nz * out) / length]
        if (r1 < 0.001) this.polygon([corner(r0, y0, -1), corner(r0, y0, 1), [x, y1, z]], normal, finish)
        else this.polygon([corner(r0, y0, -1), corner(r0, y0, 1), corner(r1, y1, 1), corner(r1, y1, -1)], normal, finish, edges)
      }
    }
    return this
  }

  /** A tapered round column; `cap` closes the top. */
  cylinder(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, look: Look, cap = true): this {
    const finish = finishOf(look)
    this.revolve(x, z, [[r0, y0], [r1, y1]], sides, finish, { ends: [-1, cap ? 1 : -1] })
    if (cap && r1 > 0) this.round(x, y1, z, r1, sides, finish)
    return this
  }

  /** A surface of revolution from a profile of [radius, height] pairs, bottom to top. `smooth` rounds it upwards too. */
  lathe(x: number, z: number, profile: readonly Readonly<Flat>[], sides: number, look: Look, smooth = false): this {
    this.revolve(x, z, profile, sides, finishOf(look), { smooth })
    return this
  }

  /** A level disc round (x, z). */
  disc(x: number, y: number, z: number, radius: number, sides: number, look: Look, up = true): this {
    this.round(x, y, z, radius, sides, finishOf(look), up)
    return this
  }

  /** Takes over a ready geometry, moved by (dx, dy, dz) in the local frame. `flank` is for the sides of an extruded shape. */
  add(geometry: THREE.BufferGeometry, dx: number, dy: number, dz: number, look: Look, flank = look): this {
    this.copy(geometry, dx, dy, dz, finishOf(look), finishOf(flank))
    return this
  }

  geometry(): THREE.BufferGeometry {
    if (this.data.laid) {
      if (drawer.isProcessor) this.cutUp(longestSide)
      this.highestFirst()
    }
    const casting = this.data.shadowsFrom ? this.lowLast(this.data.shadowsFrom) : undefined
    const geometry = this.pack(this.data.bare, this.data.laid)
    if (casting !== undefined) geometry.userData.casting = casting
    if (this.data.laid) geometry.setAttribute('laid', new THREE.BufferAttribute(this.slabs.cut(), 4))
    if (this.data.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs.cut(), 2))
    if (this.data.motion) geometry.setAttribute('motion', new THREE.BufferAttribute(this.extra.cut(), 3))
    return geometry
  }
}
