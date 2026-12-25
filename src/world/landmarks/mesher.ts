/**
 * Collects flat-shaded, vertex-coloured triangles into one geometry, so a whole set of landmarks
 * costs a single draw call. Parts are written in a local frame: +Z is the way a structure faces
 * (the `heading` of its data), +X is to the right of someone looking at that front, +Y is up.
 */
import * as THREE from 'three'

export type Point = [number, number, number]
export type Flat = [number, number]

export class Mesher {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly uvs: number[] = []
  private readonly extra: number[] = []
  private readonly color = new THREE.Color()
  /** Vertex ranges given smooth normals, as of an ellipsoid about their centre. */
  private readonly domes: { from: number; to: number; centre: Point; across: number; up: number }[] = []
  private x = 0
  private z = 0
  private cos = 1
  private sin = 0
  /** Optional per-vertex data for the animated materials; applies to triangles added next. */
  motion: [number, number, number] = [0, 0, 0]

  private readonly attributes: { uv?: boolean; motion?: boolean }

  constructor(attributes: { uv?: boolean; motion?: boolean } = {}) {
    this.attributes = attributes
  }

  get triangles(): number {
    return this.positions.length / 9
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

  /** Shades the triangles added by `parts` as a round dome, `across` wide and `up` high from its centre. */
  dome([x, y, z]: Point, across: number, up: number, parts: () => void): this {
    const from = this.positions.length / 3
    parts()
    const centre: Point = [this.x + x * this.cos + z * this.sin, y, this.z - x * this.sin + z * this.cos]
    this.domes.push({ from, to: this.positions.length / 3, centre, across, up })
    return this
  }

  private push([x, y, z]: Point, u: number, v: number) {
    this.positions.push(this.x + x * this.cos + z * this.sin, y, this.z - x * this.sin + z * this.cos)
    this.colors.push(this.color.r, this.color.g, this.color.b)
    if (this.attributes.uv) this.uvs.push(u, v)
    if (this.attributes.motion) this.extra.push(...this.motion)
  }

  /** One vertex at a time, for callers that change `motion` between vertices. Three make a triangle. */
  point(at: Point, color: string): this {
    this.color.set(color)
    this.push(at, 0, 0)
    return this
  }

  /** One triangle, counter-clockwise seen from outside. */
  tri(a: Point, b: Point, c: Point, color: string, uv?: [Flat, Flat, Flat]): this {
    this.color.set(color)
    this.push(a, uv?.[0][0] ?? 0, uv?.[0][1] ?? 0)
    this.push(b, uv?.[1][0] ?? 0, uv?.[1][1] ?? 0)
    this.push(c, uv?.[2][0] ?? 0, uv?.[2][1] ?? 0)
    return this
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: string, uv?: [Flat, Flat, Flat, Flat]): this {
    this.tri(a, b, c, color, uv && [uv[0], uv[1], uv[2]])
    this.tri(a, c, d, color, uv && [uv[0], uv[2], uv[3]])
    return this
  }

  /** A quad wound so that it faces towards `out`. */
  face(a: Point, b: Point, c: Point, d: Point, out: Point, color: string): this {
    const u: Point = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const v: Point = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    return normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] >= 0
      ? this.quad(a, b, c, d, color)
      : this.quad(a, d, c, b, color)
  }

  /** A flat polygon at height y, facing up. */
  flat(ring: Flat[], y: number, color: string): this {
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [a, b, c] = [ring[i], ring[j], ring[k]]
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) >= 0
      this.tri([a[0], y, a[1]], up ? [b[0], y, b[1]] : [c[0], y, c[1]], up ? [c[0], y, c[1]] : [b[0], y, b[1]], color)
    }
    return this
  }

  /** An axis-aligned box in the local frame. The underside is left out unless asked for. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, bottom = false): this {
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color)
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color)
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color)
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color)
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color)
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color)
    return this
  }

  /** An extruded polygon: sides and top. */
  prism(ring: Flat[], y0: number, y1: number, color: string, top = color): this {
    let area = 0
    ring.forEach(([x, z], index) => {
      const [nx, nz] = ring[(index + 1) % ring.length]
      area += x * nz - nx * z
    })
    const sign = area >= 0 ? 1 : -1
    ring.forEach(([ax, az], index) => {
      const [bx, bz] = ring[(index + 1) % ring.length]
      this.face([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [sign * (bz - az), 0, -sign * (bx - ax)], color)
    })
    return this.flat(ring, y1, top)
  }

  /** A square-section bar between two points, without end caps. */
  bar(a: Point, b: Point, thickness: number, color: string): this {
    const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (along.lengthSq() < 1e-8) return this
    along.normalize()
    const side = new THREE.Vector3(0, 1, 0).cross(along)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize().multiplyScalar(thickness / 2)
    const lift = along.clone().cross(side).normalize().multiplyScalar(thickness / 2)
    const corner = (p: Point, s: number, l: number): Point => [
      p[0] + side.x * s + lift.x * l,
      p[1] + side.y * s + lift.y * l,
      p[2] + side.z * s + lift.z * l,
    ]
    const ring = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]
    ring.forEach(([s0, l0], index) => {
      const [s1, l1] = ring[(index + 1) % 4]
      const out: Point = [
        side.x * (s0 + s1) + lift.x * (l0 + l1),
        side.y * (s0 + s1) + lift.y * (l0 + l1),
        side.z * (s0 + s1) + lift.z * (l0 + l1),
      ]
      this.face(corner(a, s0, l0), corner(a, s1, l1), corner(b, s1, l1), corner(b, s0, l0), out, color)
    })
    return this
  }

  /** A tapered round column; `cap` closes the top. */
  cylinder(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, color: string, cap = true): this {
    for (let side = 0; side < sides; side += 1) {
      const a = (side / sides) * Math.PI * 2
      const b = ((side + 1) / sides) * Math.PI * 2
      const at = (angle: number, radius: number, y: number): Point => [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius]
      const out: Point = [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)]
      this.face(at(a, r0, y0), at(b, r0, y0), at(b, r1, y1), at(a, r1, y1), out, color)
      if (cap && r1 > 0) this.tri([x, y1, z], at(b, r1, y1), at(a, r1, y1), color)
    }
    return this
  }

  /** A surface of revolution from a profile of [radius, height] pairs, bottom to top. */
  lathe(x: number, z: number, profile: Flat[], sides: number, color: string): this {
    for (let index = 1; index < profile.length; index += 1) {
      const [r0, y0] = profile[index - 1]
      const [r1, y1] = profile[index]
      for (let side = 0; side < sides; side += 1) {
        const a = (side / sides) * Math.PI * 2
        const b = ((side + 1) / sides) * Math.PI * 2
        const at = (angle: number, radius: number, y: number): Point => [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius]
        const mid = (a + b) / 2
        const out: Point = [Math.cos(mid) * (y1 - y0), r0 - r1, Math.sin(mid) * (y1 - y0)]
        if (r1 < 1e-4) this.faceTri(at(a, r0, y0), at(b, r0, y0), [x, y1, z], out, color)
        else this.face(at(a, r0, y0), at(b, r0, y0), at(b, r1, y1), at(a, r1, y1), out, color)
      }
    }
    return this
  }

  /** A triangle wound so that it faces towards `out`. */
  faceTri(a: Point, b: Point, c: Point, out: Point, color: string): this {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    return normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] >= 0 ? this.tri(a, b, c, color) : this.tri(a, c, b, color)
  }

  /** Takes over the triangles of a non-indexed geometry, moved by (dx, dy, dz) in the local frame. */
  add(geometry: THREE.BufferGeometry, dx: number, dy: number, dz: number, color: string): this {
    const source = geometry.index ? geometry.toNonIndexed() : geometry
    const position = source.getAttribute('position')
    const point = (i: number): Point => [position.getX(i) + dx, position.getY(i) + dy, position.getZ(i) + dz]
    for (let i = 0; i + 2 < position.count; i += 3) this.tri(point(i), point(i + 1), point(i + 2), color)
    if (source !== geometry) source.dispose()
    return this
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    if (this.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    if (this.attributes.motion) geometry.setAttribute('motion', new THREE.Float32BufferAttribute(this.extra, 3))
    // Not indexed, so this gives one normal per face: crisp edges.
    geometry.computeVertexNormals()
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const vector = new THREE.Vector3()
    for (const { from, to, centre, across, up } of this.domes) {
      for (let i = from; i < to; i += 1) {
        vector.set((position.getX(i) - centre[0]) / across ** 2, (position.getY(i) - centre[1]) / up ** 2, (position.getZ(i) - centre[2]) / across ** 2).normalize()
        normal.setXYZ(i, vector.x, vector.y, vector.z)
      }
    }
    geometry.computeBoundingSphere()
    return geometry
  }
}
