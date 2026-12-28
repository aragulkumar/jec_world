/**
 * Builds vehicle shapes from faces. Points are welded where faces of one skin meet, so that it is
 * shaded as one smooth surface whatever its parts are made of. +Z is forward, +X the left side, the
 * road lies at y = 0.
 */
import * as THREE from 'three'

export type V3 = readonly [x: number, y: number, z: number]
/** Place on a picture that a part is drawn from in the shader, 0..1 each. */
export type Spot = readonly [u: number, v: number]

/** What a face is made of. The shader draws each in its own way, see vehicleShader.ts. */
export const MADE = {
  /** takes the vehicle's colour; the first number of `spot` tells whose door gaps to draw */
  paint: 0,
  /** plain, in its own colour */
  solid: 1,
  /** glass too far away to look through */
  darkGlass: 2,
  tyre: 3,
  metal: 4,
  headlamp: 5,
  roundLamp: 6,
  tailLamp: 7,
  indicator: 8,
  grille: 9,
  plate: 10,
  sign: 11,
  canvas: 12,
  /** inside a cabin, where little light gets to */
  inside: 13,
  fins: 14,
  alloy: 15,
  steelWheel: 16,
} as const

export interface Stuff {
  made: number
  color: string
  /** 0 mirror to 1 matte */
  rough: number
  /** share of the surrounding light that reaches it */
  open: number
  spot: Spot
}

export const stuff = (made: number, color = '#ffffff', rough = 0.5, open = 1, spot: Spot = [0, 0]): Stuff => ({ made, color, rough, open, spot })

interface Face {
  points: V3[]
  spots?: Spot[]
  stuff: Stuff
  /** faces of the same skin share their normals; 0 is flat */
  skin: number
}

/** A point to a quarter of a millimetre as one number, for anything less than 32 m long. */
const placeOf = (p: V3) => ((Math.round(p[0] * 4000) + 65536) * 131072 + Math.round(p[1] * 4000) + 65536) * 131072 + Math.round(p[2] * 4000) + 65536
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const add = (a: V3, b: V3, share = 1): V3 => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share]
export const mix = (a: number, b: number, share: number) => a + (b - a) * share
export const between = (a: V3, b: V3, share: number): V3 => [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)]
const unit = (a: V3): V3 => {
  const long = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1
  return [a[0] / long, a[1] / long, a[2] / long]
}

/** Turns about the X, Y and Z axes, in this order from the outside in, and then to a place. */
export function pose([x, y, z]: V3, pitch = 0, yaw = 0, roll = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)
}

/** Smooth curve through points `[at, value]` with rising `at`; level beyond both ends. */
export function curve(points: readonly (readonly [at: number, value: number])[]): (at: number) => number {
  const slope = points.map((point, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    // No overshoot at a turning point.
    if (i > 0 && i < points.length - 1 && (point[1] - a[1]) * (b[1] - point[1]) <= 0) return 0
    return (b[1] - a[1]) / (b[0] - a[0])
  })
  return (at) => {
    if (at <= points[0][0]) return points[0][1]
    const i = points.findIndex((point) => point[0] >= at)
    if (i < 0) return points[points.length - 1][1]
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]]
    const wide = x1 - x0
    const t = (at - x0) / wide
    const [t2, t3] = [t * t, t * t * t]
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * wide * slope[i - 1] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * wide * slope[i]
  }
}

export class Shell {
  private readonly faces: Face[] = []
  private skins = 0
  private skin = 0

  /** Faces added from here on form a new smooth skin, or stand flat for themselves. */
  smooth(): this {
    this.skins += 1
    this.skin = this.skins
    return this
  }

  flat(): this {
    this.skin = 0
    return this
  }

  face(points: V3[], of: Stuff, spots?: Spot[]): this {
    this.faces.push({ points, stuff: of, spots, skin: this.skin })
    return this
  }

  /**
   * A sheet through rows of points. It faces the way that lies to the right of its columns when its
   * rows run upwards. `of` may differ from cell to cell; null leaves a hole. `spread` lays the
   * picture of a part over the whole sheet.
   */
  sheet(rows: readonly (readonly V3[])[], of: Stuff | ((row: number, column: number) => Stuff | null), { closed = false, spread = false } = {}): this {
    for (let i = 0; i + 1 < rows.length; i += 1) {
      const columns = rows[i].length
      for (let j = 0; j < (closed ? columns : columns - 1); j += 1) {
        const cell = typeof of === 'function' ? of(i, j) : of
        if (!cell) continue
        const k = (j + 1) % columns
        const points = [rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j]]
        const u = (c: number) => c / (columns - 1)
        const v = (r: number) => r / (rows.length - 1)
        this.face(points, cell, spread ? [[u(j), v(i)], [u(j + 1), v(i)], [u(j + 1), v(i + 1)], [u(j), v(i + 1)]] : undefined)
      }
    }
    return this
  }

  /** Closed rings one after the other, with both ends closed. Rings turn left-handed about the way they follow. */
  loft(rings: readonly (readonly V3[])[], of: Stuff, caps = true): this {
    this.sheet(rings, of, { closed: true })
    if (!caps) return this
    const cap = (ring: readonly V3[], back: boolean) => {
      const middle = ring.reduce<V3>((sum, point) => add(sum, point, 1 / ring.length), [0, 0, 0])
      ring.forEach((point, i) => {
        const next = ring[(i + 1) % ring.length]
        this.face(back ? [middle, next, point] : [middle, point, next], of)
      })
    }
    cap(rings[0], true)
    cap(rings[rings.length - 1], false)
    return this
  }

  /** A box; `wide`, `tall`, `long` along X, Y, Z. */
  box([wide, tall, long]: V3, [x, y, z]: V3, of: Stuff): this {
    const at = (a: number, b: number, c: number): V3 => [x + (a * wide) / 2, y + (b * tall) / 2, z + (c * long) / 2]
    const before = this.skin
    this.flat()
    for (const s of [1, -1]) {
      this.face([at(s, -1, s), at(s, -1, -s), at(s, 1, -s), at(s, 1, s)], of)
      this.face([at(-s, -1, s), at(s, -1, s), at(s, 1, s), at(-s, 1, s)], of)
      this.face([at(-s, s, 1), at(s, s, 1), at(s, s, -1), at(-s, s, -1)], of)
    }
    this.skin = before
    return this
  }

  /** A soft-edged block: half sizes at every place along Z, and how square its cross-section is. */
  block(sections: readonly { z: number; y: number; wide: number; tall: number; x?: number }[], of: Stuff, square = 4, sides = 12): this {
    const rings = sections.map(({ z, y, wide, tall, x = 0 }) =>
      Array.from({ length: sides }, (_, i): V3 => {
        const angle = ((i + 0.5) / sides) * Math.PI * 2
        const [c, s] = [Math.cos(angle), Math.sin(angle)]
        const reach = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square)
        return [x + wide * c * reach, y + tall * s * reach, z]
      }),
    )
    return this.smooth().loft(sections[0].z < sections[sections.length - 1].z ? rings : rings.reverse(), of)
  }

  /** A bent pipe through points; `radius` may change along it. */
  pipe(points: readonly V3[], radius: number | readonly number[], of: Stuff, { sides = 6, steps = 1, caps = true } = {}): this {
    const path = steps === 1 ? [...points] : new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints((points.length - 1) * steps).map((p): V3 => [p.x, p.y, p.z])
    let side: V3 = [1, 0, 0]
    const rings = path.map((point, i) => {
      const along = unit(minus(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]))
      if (i === 0 && Math.abs(along[0]) > 0.8) side = [0, 0, 1]
      // The side is carried along the pipe, so that it does not twist.
      const other = unit(cross(along, side))
      side = unit(cross(other, along))
      const thick = typeof radius === 'number' ? radius : radius[Math.min(radius.length - 1, Math.round((i / (path.length - 1)) * (radius.length - 1)))]
      return Array.from({ length: sides }, (_, k): V3 => {
        const angle = (k / sides) * Math.PI * 2
        return add(add(point, side, Math.cos(angle) * thick), other, Math.sin(angle) * thick)
      })
    })
    return this.smooth().loft(rings, of, caps)
  }

  /** A shape turned about the X axis through (y, z): `profile` gives radius and x, from the middle of its left side out and over to the right (-X). */
  turned(profile: readonly (readonly [radius: number, x: number])[], of: Stuff | ((row: number) => Stuff | null), segments: number, [cy, cz]: readonly [number, number] = [0, 0], from = 0, to = Math.PI * 2): this {
    const whole = to - from > 6.28
    const count = whole ? segments : segments + 1
    const rows = profile.map(([radius, x]) =>
      Array.from({ length: count }, (_, k): V3 => {
        const angle = from + ((to - from) * k) / segments
        return [x, cy + radius * Math.sin(angle), cz + radius * Math.cos(angle)]
      }),
    )
    return this.sheet(rows, typeof of === 'function' ? (row) => of(row) : of, { closed: whole })
  }

  /** A sheet bent round a wheel, seen from both sides: from one angle to another, 0 ahead and a quarter turn up. */
  guard(radius: number, half: number, of: Stuff, segments: number, at: readonly [y: number, z: number], from: number, to: number): this {
    const outer: [number, number][] = [[radius - 0.012, half], [radius, half * 0.55], [radius, -half * 0.55], [radius - 0.012, -half]]
    this.smooth().turned(outer, of, segments, at, from, to)
    return this.smooth().turned([[radius - 0.014, -half], [radius - 0.014, half]], of, segments, at, from, to)
  }

  /** A round lamp or cover that faces +Z, with its picture spread over it, on a short tube that reaches back. */
  round(radius: number, [x, y, z]: V3, of: Stuff, sides: number, rim?: Stuff, deep = 0.04): this {
    const ring = Array.from({ length: sides }, (_, i) => [Math.cos(((i + 0.5) / sides) * Math.PI * 2), Math.sin(((i + 0.5) / sides) * Math.PI * 2)] as const)
    const place = ([c, s]: readonly [number, number], wide: number, back: number): V3 => [x + c * wide, y + s * wide, z - back]
    const spot = ([c, s]: readonly [number, number]): Spot => [0.5 + c / 2, 0.5 + s / 2]
    this.smooth()
    const bulge = radius * 0.14
    ring.forEach((corner, i) => {
      const next = ring[(i + 1) % sides]
      this.face([[x, y, z + bulge], place(corner, radius, 0), place(next, radius, 0)], of, [[0.5, 0.5], spot(corner), spot(next)])
    })
    if (!rim) return this
    this.smooth().sheet([ring.map((c) => place(c, radius * 0.85, deep)), ring.map((c) => place(c, radius * 1.1, deep * 0.6)), ring.map((c) => place(c, radius * 1.1, -0.004)), ring.map((c) => place(c, radius * 0.98, -0.004))], rim, { closed: true })
    return this
  }

  /** Moves everything built by `part`, which is described around its own origin. */
  placed(matrix: THREE.Matrix4, part: (shell: this) => void): this {
    const start = this.faces.length
    part(this)
    const point = new THREE.Vector3()
    for (const face of this.faces.slice(start)) {
      face.points = face.points.map((p): V3 => {
        point.set(...p).applyMatrix4(matrix)
        return [point.x, point.y, point.z]
      })
    }
    return this
  }

  /** Adds everything built by `half` a second time, mirrored to the other side. */
  bothSides(half: (shell: this) => void): this {
    const start = this.faces.length
    half(this)
    for (const { points, spots, stuff: of, skin } of this.faces.slice(start)) {
      this.faces.push({
        points: points.map(([x, y, z]): V3 => [-x, y, z]).reverse(),
        spots: spots && [...spots].reverse(),
        stuff: of,
        skin,
      })
    }
    return this
  }

  get triangles() {
    return this.faces.reduce((sum, { points }) => sum + points.length - 2, 0)
  }

  /** Lets go of the faces, once there is a shape of them: a car has thousands, each a handful of small lists. */
  clear() {
    this.faces.length = 0
  }

  geometry(): THREE.BufferGeometry {
    // A corner of a smooth skin takes the normals of all its faces there, the larger ones more.
    const sums = Array.from({ length: this.skins + 1 }, () => new Map<number, [number, number, number]>())
    const normals = this.faces.map(({ points, skin }) => {
      const [a, b, c, d] = points
      const normal = d ? cross(minus(c, a), minus(d, b)) : cross(minus(b, a), minus(c, a))
      if (skin) {
        for (const point of points) {
          const place = placeOf(point)
          const sum = sums[skin].get(place)
          if (sum) for (let i = 0; i < 3; i += 1) sum[i] += normal[i]
          else sums[skin].set(place, [...normal])
        }
      }
      return normal
    })
    const [position, normal, look, tint, index]: number[][] = [[], [], [], [], []]
    // Corners that agree in everything are one. The newest at each place is kept here, and for each the one before it.
    const newest = new Map<number, number>()
    const [before, codes]: number[][] = [[], []]
    const stuffs = new Map<Stuff, { code: number; tint: number[] }>()
    const numbers = new Map<string, number>()
    const stuffOf = (of: Stuff) => {
      let found = stuffs.get(of)
      if (!found) {
        const name = `${of.made},${of.color},${of.rough},${of.open}`
        const code = numbers.get(name) ?? numbers.size
        numbers.set(name, code)
        const rgb = new THREE.Color(of.color).convertLinearToSRGB().toArray()
        stuffs.set(of, (found = { code, tint: rgb.map((value) => Math.round(value * 255)) }))
      }
      return found
    }
    this.faces.forEach(({ points, spots, stuff: of, skin }, number) => {
      const made = stuffOf(of)
      const corners = points.map((point, i) => {
        const place = placeOf(point)
        const way = unit(skin ? (sums[skin].get(place) as V3) : normals[number])
        const [u, v] = spots?.[i] ?? of.spot
        let code = made.code
        for (let axis = 0; axis < 3; axis += 1) code = code * 201 + Math.round(way[axis] * 100) + 100
        code = (code * 1001 + Math.round(u * 1000)) * 1001 + Math.round(v * 1000)
        let at = newest.get(place) ?? -1
        while (at >= 0 && codes[at] !== code) at = before[at]
        if (at < 0) {
          at = codes.length
          codes.push(code)
          before.push(newest.get(place) ?? -1)
          newest.set(place, at)
          position.push(point[0], point[1], point[2])
          normal.push(Math.round(way[0] * 127), Math.round(way[1] * 127), Math.round(way[2] * 127), 0)
          look.push(of.made, Math.round(u * 255), Math.round(v * 255), Math.round(of.open * 255))
          tint.push(made.tint[0], made.tint[1], made.tint[2], Math.round(of.rough * 255))
        }
        return at
      })
      // Faces that shrink to a line where a sheet comes to a point are left out.
      const put = (a: number, b: number, c: number) => {
        if (a !== b && b !== c && c !== a) index.push(a, b, c)
      }
      put(corners[0], corners[1], corners[2])
      if (corners.length > 3) put(corners[0], corners[2], corners[3])
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(normal), 4, true))
    geometry.setAttribute('aLook', new THREE.BufferAttribute(new Uint8Array(look), 4))
    geometry.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(tint), 4, true))
    geometry.setIndex(index)
    return geometry
  }
}
