/**
 * Vertices of everything that is built: place, normal, colour with its material, and how far each
 * point is from the edges of its face. Walls (buildings/solid.ts) and landmarks (landmarks/mesher.ts)
 * add their own shapes and data on top.
 */
import * as THREE from 'three'
import { Stack } from '../stack'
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

// Everything below runs for every corner of every wall, bench and sign at the start, most of it before the browser has
// compiled it. So there are no lists made on the way, and no Math.hypot, which costs ten times as much as a root.

/** Distance of a point from the line through two others. */
function fromLine(p: Point, a: Point, b: Point): number {
  const ux = b[0] - a[0]
  const uy = b[1] - a[1]
  const uz = b[2] - a[2]
  const vx = p[0] - a[0]
  const vy = p[1] - a[1]
  const vz = p[2] - a[2]
  const x = uy * vz - uz * vy
  const y = uz * vx - ux * vz
  const z = ux * vy - uy * vx
  return Math.sqrt((x * x + y * y + z * z) / (ux * ux + uy * uy + uz * uz || 1))
}

/** Even at an inner corner itself the distance is not quite 0, so that every point tells what kind of edge it is. */
const INNER_M = 0.002
const awayFrom = (kind: number, metres: number) => (kind === 0 ? NO_EDGE_M : kind > 0 ? metres : -metres - INNER_M)

/** Colours as 16-bit numbers, by name. */
const tints = new Map<string, readonly [number, number, number]>()
function tintOf(hex: string): readonly [number, number, number] {
  let tint = tints.get(hex)
  if (!tint) {
    const { r, g, b } = new THREE.Color(hex)
    tints.set(hex, (tint = [Math.round(r * 65535), Math.round(g * 65535), Math.round(b * 65535)]))
  }
  return tint
}

/** What a corner of a face is told about its edges, used again for the next corner. */
const away: [number, number, number, number] = [0, 0, 0, 0]

export interface Round {
  /** bands of the profile run into each other, as on a dome, where they otherwise keep their own slope */
  smooth?: boolean
  /** how the lower and the upper end meet what is there, as in Edges */
  ends?: readonly [number, number]
}

export class SurfaceMesh {
  private readonly positions = new Stack(Float32Array, 6144)
  private readonly normals = new Stack(Int8Array, 8192)
  private readonly colors = new Stack(Uint16Array, 8192)
  private readonly panels = new Stack(Float32Array, 8192)
  private indices = new Stack(Uint32Array, 4096)

  /** Vertices so far. */
  protected get vertices() {
    return this.positions.size / 3
  }

  protected triangle(a: number, b: number, c: number) {
    const at = this.indices.add(3)
    const { data } = this.indices
    data[at] = a
    data[at + 1] = b
    data[at + 2] = c
  }

  /** `coords` is a place in the face's own pattern, for classes that have one. */
  protected vertex(point: Point, normal: Point, finish: Finish, edges: Edges, _coords?: readonly number[]) {
    let at = this.positions.add(3)
    const { data: positions } = this.positions
    positions[at] = point[0]
    positions[at + 1] = point[1]
    positions[at + 2] = point[2]
    at = this.normals.add(4)
    const { data: normals } = this.normals
    normals[at] = Math.round(normal[0] * 127)
    normals[at + 1] = Math.round(normal[1] * 127)
    normals[at + 2] = Math.round(normal[2] * 127)
    const tint = tintOf(finish.color)
    at = this.colors.add(4)
    const { data: colors } = this.colors
    colors[at] = tint[0]
    colors[at + 1] = tint[1]
    colors[at + 2] = tint[2]
    // The fourth colour value names the material and its wear.
    colors[at + 3] = Math.round(kindCode(finish.surface ?? 'plaster', finish.wear) * 65535)
    at = this.panels.add(4)
    const { data: panels } = this.panels
    panels[at] = edges[0]
    panels[at + 1] = edges[1]
    panels[at + 2] = edges[2]
    panels[at + 3] = edges[3]
  }

  /** Convex face with its corners in order; it is turned to face along the normal. Only four corners can have edges. */
  protected polygon(points: Point[], normal: Point, finish: Finish, edges?: Edges, coords?: readonly number[][]) {
    const a = points[0]
    const b = points[1]
    const c = points[2]
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = c[2] - a[2]
    const facing = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2]
    const first = this.vertices
    const count = points.length
    for (let index = 0; index < count; index += 1) {
      if (edges && count === 4) {
        // A corner lies on the side that starts in it and on the one before.
        for (let side = 0; side < 4; side += 1) {
          const on = side === index || (side + 1) % 4 === index
          away[side] = awayFrom(edges[side], on || edges[side] === 0 ? 0 : fromLine(points[index], points[side], points[(side + 1) % 4]))
        }
      }
      this.vertex(points[index], normal, finish, edges && count === 4 ? away : NO_EDGES, coords?.[index])
    }
    for (let index = 2; index < count; index += 1) {
      if (facing >= 0) this.triangle(first, first + index - 1, first + index)
      else this.triangle(first, first + index, first + index - 1)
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
      if (up) this.triangle(first, first + index + 2, first + index + 1)
      else this.triangle(first, first + index + 1, first + index + 2)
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
    const count = order?.count ?? position.count
    const at = this.indices.add(count)
    for (let index = 0; index < count; index += 1) this.indices.data[at + index] = first + (order?.getX(index) ?? index)
  }

  /** Adds the corner halfway between two others and tells its number. */
  protected between(a: number, b: number): number {
    const added = this.vertices
    halfway(this.positions, 3, a, b)
    halfway(this.normals, 4, a, b)
    halfway(this.colors, 4, a, b)
    halfway(this.panels, 4, a, b)
    return added
  }

  /**
   * Cuts large faces up until no side is longer than `most` allows where its middle lies. Whether a side is halved depends
   * on nothing but the side, so faces that meet along it still do.
   */
  protected cutUp(most: (x: number, z: number) => number) {
    const { positions, indices: { data: before, size } } = this
    const pieces = new Stack(Uint32Array, size * 2)
    const middles = new Map<number, number>()
    /** Length of a side that is too long, 0 for any other. */
    const excess = (a: number, b: number) => {
      const { data: at } = positions
      const [ax, ay, az, bx, by, bz] = [at[a * 3], at[a * 3 + 1], at[a * 3 + 2], at[b * 3], at[b * 3 + 1], at[b * 3 + 2]]
      const length = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2)
      return length > most((ax + bx) / 2, (az + bz) / 2) ? length : 0
    }
    const middle = (a: number, b: number) => {
      const side = Math.min(a, b) * 2 ** 26 + Math.max(a, b)
      let found = middles.get(side)
      if (found === undefined) middles.set(side, (found = this.between(a, b)))
      return found
    }
    /** Halves the longest side first; otherwise the pieces would be thin, and thirty times as many. */
    const cut = (a: number, b: number, c: number) => {
      const [ab, bc, ca] = [excess(a, b), excess(b, c), excess(c, a)]
      const longest = Math.max(ab, bc, ca)
      if (longest === 0) {
        const at = pieces.add(3)
        pieces.data[at] = a
        pieces.data[at + 1] = b
        pieces.data[at + 2] = c
      } else if (longest === ab) {
        const m = middle(a, b)
        cut(a, m, c)
        cut(m, b, c)
      } else if (longest === bc) cut(b, c, a)
      else cut(c, a, b)
    }
    for (let corner = 0; corner < size; corner += 3) cut(before[corner], before[corner + 1], before[corner + 2])
    this.indices = pieces
  }

  /**
   * Sorts the triangles from high to low, for layers of ground seen from above: what lies under another
   * is then found hidden before it is shaded. Of two at one height the later one goes first, so a
   * material that wants to be nearer (`LessDepth`) shows the same one as before.
   */
  protected highestFirst() {
    const { positions: { data: at }, indices: { data: indices, size } } = this
    const tops = new Float32Array(size / 3)
    for (let triangle = 0; triangle < tops.length; triangle += 1) {
      const first = triangle * 3
      tops[triangle] = Math.max(at[indices[first] * 3 + 1], at[indices[first + 1] * 3 + 1], at[indices[first + 2] * 3 + 1])
    }
    const order = Uint32Array.from(tops, (_, index) => index).sort((a, b) => tops[b] - tops[a] || b - a)
    const before = indices.slice(0, size)
    order.forEach((triangle, place) => indices.set(before.subarray(triangle * 3, triangle * 3 + 3), place * 3))
  }

  /** Moves the triangles that stay below `height` to the end and tells how many indices come before them. */
  protected lowLast(height: number): number {
    const { positions: { data: at }, indices: { data: indices, size } } = this
    const low = new Uint32Array(size)
    const limit = Math.fround(height) // as the places are kept, or what lies just at it would count as higher
    let [tall, lows] = [0, 0]
    for (let first = 0; first < size; first += 3) {
      const rises = at[indices[first] * 3 + 1] > limit || at[indices[first + 1] * 3 + 1] > limit || at[indices[first + 2] * 3 + 1] > limit
      for (let corner = first; corner < first + 3; corner += 1) {
        if (rises) indices[tall++] = indices[corner]
        else low[lows++] = indices[corner]
      }
    }
    indices.set(low.subarray(0, lows), tall)
    return tall
  }

  /** The vertices in small number formats, 32 bytes each. `bare` leaves out the material and the edges, `edgeless` only these. */
  protected pack(bare = false, edgeless = bare): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    const colors = this.colors.cut()
    if (bare) for (let index = 3; index < colors.length; index += 4) colors[index] = 65535
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions.cut(), 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals.cut(), 4, true))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true))
    if (!edgeless) geometry.setAttribute('panel', new THREE.Float16BufferAttribute(halves(this.panels), 4))
    // 65535 is no corner but starts a new strip.
    geometry.setIndex(new THREE.BufferAttribute(this.vertices > 65535 ? this.indices.cut() : Uint16Array.from(this.indices.data.subarray(0, this.indices.size)), 1))
    geometry.boundingSphere = sphereAround(this.positions)
    return geometry
  }
}

/** Adds what lies halfway between two corners to a row with `each` numbers for every corner. */
export function halfway(row: Stack<Float32Array> | Stack<Uint16Array> | Stack<Int8Array>, each: number, a: number, b: number) {
  const at = row.add(each)
  const { data } = row
  for (let index = 0; index < each; index += 1) data[at + index] = (data[a * each + index] + data[b * each + index]) / 2
}

/** Numbers of half the size. Nearly all of them say that there is no edge. */
function halves({ data, size }: Stack<Float32Array>): Uint16Array<ArrayBuffer> {
  const none = THREE.DataUtils.toHalfFloat(NO_EDGE_M)
  const small = new Uint16Array(size)
  for (let index = 0; index < size; index += 1) small[index] = data[index] === NO_EDGE_M ? none : THREE.DataUtils.toHalfFloat(data[index])
  return small
}

/** As three finds it: around the middle of the box. */
function sphereAround({ data, size }: Stack<Float32Array>): THREE.Sphere {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let index = 0; index < size; index += 1) {
    const axis = index % 3
    if (data[index] < low[axis]) low[axis] = data[index]
    if (data[index] > high[axis]) high[axis] = data[index]
  }
  if (!size) return new THREE.Sphere()
  const x = (low[0] + high[0]) / 2
  const y = (low[1] + high[1]) / 2
  const z = (low[2] + high[2]) / 2
  let far = 0
  for (let index = 0; index < size; index += 3) {
    const dx = data[index] - x
    const dy = data[index + 1] - y
    const dz = data[index + 2] - z
    far = Math.max(far, dx * dx + dy * dy + dz * dz)
  }
  return new THREE.Sphere(new THREE.Vector3(x, y, z), Math.sqrt(far))
}
