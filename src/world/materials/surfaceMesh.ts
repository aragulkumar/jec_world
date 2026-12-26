/**
 * Vertices of everything that is built: place, normal, colour with its material, and how far each
 * point is from the edges of its face. Walls (buildings/solid.ts) and landmarks (landmarks/mesher.ts)
 * add their own shapes and data on top.
 */
import * as THREE from 'three'
import { kindCode, type Finish } from './kinds'

export type Point = [number, number, number]

/**
 * How the four edges of a face end, in the order of its corners: 1 is a free edge, which gets
 * rounded, -1 an inner corner, which lies in shade, and 0 runs on into the next face.
 */
export type Edges = readonly [number, number, number, number]

/** Stands for "no edge here" in the vertex data: farther away than any effect of an edge reaches. */
const NO_EDGE_M = 1000
export const NO_EDGES: Edges = [NO_EDGE_M, NO_EDGE_M, NO_EDGE_M, NO_EDGE_M]

/** Distance of a point from the line through two others. */
function fromLine(p: Point, a: Point, b: Point): number {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const [vx, vy, vz] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / (Math.hypot(ux, uy, uz) || 1)
}

/** Even at an inner corner itself the distance is not quite 0, so that every point tells what kind of edge it is. */
const INNER_M = 0.002
const awayFrom = (kind: number, metres: number) => (kind === 0 ? NO_EDGE_M : kind > 0 ? metres : -metres - INNER_M)

const tints = new Map<string, THREE.Color>()
function tintOf(hex: string): THREE.Color {
  let tint = tints.get(hex)
  if (!tint) tints.set(hex, (tint = new THREE.Color(hex)))
  return tint
}

export interface Round {
  /** bands of the profile run into each other, as on a dome, where they otherwise keep their own slope */
  smooth?: boolean
  /** how the lower and the upper end meet what is there, as in Edges */
  ends?: readonly [number, number]
}

export class SurfaceMesh {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly colors: number[] = []
  private readonly panels: number[] = []
  private readonly indices: number[] = []

  /** Vertices so far. */
  protected get vertices() {
    return this.positions.length / 3
  }

  protected triangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c)
  }

  /** `coords` is a place in the face's own pattern, for classes that have one. */
  protected vertex([x, y, z]: Point, [nx, ny, nz]: Point, { color, surface = 'plaster', wear }: Finish, edges: Edges, _coords?: readonly number[]) {
    const tint = tintOf(color)
    this.positions.push(x, y, z)
    this.normals.push(nx, ny, nz)
    this.colors.push(tint.r, tint.g, tint.b, kindCode(surface, wear))
    this.panels.push(edges[0], edges[1], edges[2], edges[3])
  }

  /** Convex face with its corners in order; it is turned to face along the normal. Only four corners can have edges. */
  protected polygon(points: Point[], normal: Point, finish: Finish, edges?: Edges, coords?: readonly number[][]) {
    const [a, b, c] = points
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const facing = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2]
    const first = this.vertices
    points.forEach((point, index) => {
      const away =
        edges && points.length === 4
          ? (edges.map((kind, side) => awayFrom(kind, fromLine(point, points[side], points[(side + 1) % 4]))) as unknown as Edges)
          : NO_EDGES
      this.vertex(point, normal, finish, away, coords?.[index])
    })
    for (let index = 2; index < points.length; index += 1) {
      if (facing >= 0) this.indices.push(first, first + index - 1, first + index)
      else this.indices.push(first, first + index, first + index - 1)
    }
  }

  /** Round body about an upright axis, from a profile of (radius, height) points going up. */
  protected revolve(x: number, z: number, profile: readonly (readonly [number, number])[], sides: number, finish: Finish, { smooth = false, ends = [0, 0] }: Round = {}) {
    const [foot, head] = [profile[0][1], profile[profile.length - 1][1]]
    /** Outward and upward part of the normal of each band. */
    const slopes = profile.slice(1).map(([r1, y1], band) => {
      const [r0, y0] = profile[band]
      const run = Math.hypot(r1 - r0, y1 - y0) || 1
      return [(y1 - y0) / run, (r0 - r1) / run]
    })
    /** `reach` is the radius that the pattern round the body is measured at. */
    const ring = (point: number, slope: number[], reach: number) => {
      const [radius, y] = profile[point]
      const away: Edges = [awayFrom(ends[0], y - foot), NO_EDGE_M, awayFrom(ends[1], head - y), NO_EDGE_M]
      const first = this.vertices
      for (let index = 0; index <= sides; index += 1) {
        const angle = (index / sides) * Math.PI * 2
        const [cx, cz] = [Math.cos(angle), Math.sin(angle)]
        this.vertex([x + cx * radius, y, z + cz * radius], [cx * slope[0], slope[1], cz * slope[0]], finish, away, [-angle * reach, y])
      }
      return first
    }
    const widest = Math.max(...profile.map(([radius]) => radius))
    const joined = smooth
      ? profile.map(([radius], point) => {
          const [below, above] = [slopes[point - 1] ?? slopes[point], slopes[point] ?? slopes[point - 1]]
          const [out, up] = radius < 0.001 && point > 0 ? [0, 1] : [below[0] + above[0], below[1] + above[1]]
          const length = Math.hypot(out, up) || 1
          return ring(point, [out / length, up / length], widest)
        })
      : null
    for (let band = 1; band < profile.length; band += 1) {
      const reach = Math.max(profile[band - 1][0], profile[band][0])
      const lower = joined ? joined[band - 1] : ring(band - 1, slopes[band - 1], reach)
      const upper = joined ? joined[band] : ring(band, slopes[band - 1], reach)
      for (let index = 0; index < sides; index += 1) {
        const [a, b, c, d] = [lower + index, upper + index, lower + index + 1, upper + index + 1]
        if (profile[band - 1][0] > 0.001) this.triangle(a, b, c)
        if (profile[band][0] > 0.001) this.triangle(c, b, d)
      }
    }
  }

  /** Level round disc, facing up or down, its rim a free edge. */
  protected round(x: number, y: number, z: number, radius: number, sides: number, finish: Finish, up = true) {
    const normal: Point = [0, up ? 1 : -1, 0]
    const first = this.vertices
    this.vertex([x, y, z], normal, finish, [radius, NO_EDGE_M, NO_EDGE_M, NO_EDGE_M])
    for (let index = 0; index <= sides; index += 1) {
      const angle = (index / sides) * Math.PI * 2
      this.vertex([x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius], normal, finish, [0, NO_EDGE_M, NO_EDGE_M, NO_EDGE_M])
      if (index === sides) continue
      if (up) this.indices.push(first, first + index + 2, first + index + 1)
      else this.indices.push(first, first + index + 1, first + index + 2)
    }
  }

  /** Takes over a ready geometry with its own normals, moved by (dx, dy, dz). `flank` is for the sides of an extruded shape, its second group. */
  protected copy(source: THREE.BufferGeometry, dx: number, dy: number, dz: number, finish: Finish, flank = finish) {
    const sides = source.groups.find(({ materialIndex }) => materialIndex === 1)
    const position = source.getAttribute('position')
    const normal = source.getAttribute('normal')
    const first = this.vertices
    for (let index = 0; index < position.count; index += 1) {
      const at: Point = [position.getX(index) + dx, position.getY(index) + dy, position.getZ(index) + dz]
      const aside = sides && index >= sides.start && index < sides.start + sides.count
      this.vertex(at, [normal.getX(index), normal.getY(index), normal.getZ(index)], aside ? flank : finish, NO_EDGES)
    }
    const order = source.index
    for (let index = 0; index < (order?.count ?? position.count); index += 1) this.indices.push(first + (order?.getX(index) ?? index))
  }

  /**
   * Sorts the triangles from high to low, for layers of ground seen from above: what lies under another
   * is then found hidden before it is shaded. Of two at one height the later one goes first, so a
   * material that wants to be nearer (`LessDepth`) shows the same one as before.
   */
  protected highestFirst() {
    const { indices, positions } = this
    const top = (triangle: number) => Math.max(...[0, 1, 2].map((corner) => positions[indices[triangle * 3 + corner] * 3 + 1]))
    const order = Array.from({ length: indices.length / 3 }, (_, index) => ({ index, y: top(index) }))
    order.sort((a, b) => b.y - a.y || b.index - a.index)
    const sorted = order.flatMap(({ index }) => indices.slice(index * 3, index * 3 + 3))
    sorted.forEach((vertex, index) => (indices[index] = vertex))
  }

  /** Moves the triangles that stay below `height` to the end and tells how many indices come before them. */
  protected lowLast(height: number): number {
    const { indices, positions } = this
    const [tall, low]: number[][] = [[], []]
    for (let first = 0; first < indices.length; first += 3) {
      const corners = indices.slice(first, first + 3)
      const rises = corners.some((corner) => positions[corner * 3 + 1] > height)
      ;(rises ? tall : low).push(...corners)
    }
    ;[...tall, ...low].forEach((vertex, index) => (indices[index] = vertex))
    return tall.length
  }

  /** The vertices in small number formats, 32 bytes each. `bare` leaves out the material and the edges, `edgeless` only these. */
  protected pack(bare = false, edgeless = bare): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    const count = this.vertices
    const normals = new Int8Array(count * 4)
    for (let index = 0; index < count; index += 1) {
      for (let axis = 0; axis < 3; axis += 1) normals[index * 4 + axis] = Math.round(this.normals[index * 3 + axis] * 127)
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true))
    // The fourth colour value names the material and its wear.
    const colors = Uint16Array.from(this.colors, (value, index) => (bare && index % 4 === 3 ? 65535 : Math.round(value * 65535)))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true))
    if (!edgeless) geometry.setAttribute('panel', new THREE.Float16BufferAttribute(Uint16Array.from(this.panels, THREE.DataUtils.toHalfFloat), 4))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return geometry
  }
}
