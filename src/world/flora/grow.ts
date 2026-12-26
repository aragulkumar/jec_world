/** Grows the shape of a plant: trunk, limbs, twigs and sprays of leaves, from a fixed seed. Plain geometry, no pictures needed. */
import * as THREE from 'three'
import { CELLS, dice, PICTURE, type PictureName } from './leafPictures'
import type { PalmKind, PlantKind, TreeKind, TuftKind } from './species'

/** What a part of a plant is, as the shader reads it. */
export const PART = { bark: 0, leaf: 1, bloom: 2, smooth: 3 } as const
/** Bark is laid out in metres; this many fit into the range of its coordinates. */
export const BARK_RANGE_M = 16

type V = THREE.Vector3
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = v(0, 1, 0)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

interface Vertex {
  part: number
  /** 1 in the open, 0 deep inside the crown */
  open: number
  /** how far the wind moves it: 0 at the foot, 1 at the tips */
  sway: number
  /** 0 to 1, so that neighbours do not move alike */
  phase: number
}

/** Collects the triangles of one plant. */
export class Sprout {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly uv: number[] = []
  readonly part: number[] = []
  readonly index: number[] = []

  vertex(p: V, n: V, u: number, w: number, { part, open, sway, phase }: Vertex): number {
    const at = this.position.length / 3
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.uv.push(u, w)
    this.part.push(part / 3, open, sway, phase)
    return at
  }

  face(a: number, b: number, c: number) {
    this.index.push(a, b, c)
  }

  /** A round limb along points with their radii; `root` is how far roots swell out of the round, as a share. */
  tube(line: { p: V; r: number; sway?: number; root?: number; open?: number }[], sides: number, look: Vertex) {
    const ring: number[][] = []
    let far = 0
    const around = line[0].r * Math.PI * 2
    // Bark runs half way round and back again, so that it meets itself on the far side.
    const barkAt = (k: number) => (sides % 2 ? k : Math.min(k, sides - k))
    // One frame carried along the limb keeps it from twisting.
    let side = v(1, 0, 0)
    line.forEach(({ p, r, sway, root = 0, open = look.open }, row) => {
      const along = line[Math.min(line.length - 1, row + 1)].p.clone().sub(line[Math.max(0, row - 1)].p).normalize()
      side = side.clone().addScaledVector(along, -side.dot(along))
      if (side.lengthSq() < 1e-6) side = v(0, 0, 1).addScaledVector(along, -along.z)
      side.normalize()
      const other = v().crossVectors(along, side)
      if (row) far += p.distanceTo(line[row - 1].p)
      ring.push(
        Array.from({ length: sides + 1 }, (_, k) => {
          const a = (k / sides) * Math.PI * 2
          const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a))
          const swell = root ? 1 + root * (Math.cos(a * 3 + 1) * 0.6 + Math.cos(a * 5 + 4) * 0.4) : 1
          return this.vertex(p.clone().addScaledVector(out, r * swell), out, ((barkAt(k) / sides) * around) / BARK_RANGE_M, far / BARK_RANGE_M, { ...look, open, sway: sway ?? look.sway })
        }),
      )
      if (!row) return
      for (let k = 0; k < sides; k += 1) {
        const [a, b, c, d] = [ring[row - 1][k], ring[row - 1][k + 1], ring[row][k + 1], ring[row][k]]
        this.face(a, c, b)
        this.face(a, d, c)
      }
    })
  }

  /**
   * A flat spray of leaves around a point. Its corners are lit as parts of the round clump it belongs
   * to, not as a card.
   */
  spray(centre: V, facing: V, clump: V, roll: number, size: number, picture: PictureName, pick: number, look: Vertex) {
    const right = v().crossVectors(Math.abs(facing.y) > 0.95 ? v(1, 0, 0) : UP, facing).normalize().applyAxisAngle(facing, roll)
    const up = v().crossVectors(facing, right)
    const cells: readonly (readonly [number, number])[] = PICTURE[picture]
    const [column, row] = cells[Math.floor(pick * cells.length) % cells.length]
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = centre.clone().addScaledVector(right, (a * size) / 2).addScaledVector(up, (b * size) / 2)
      const n = clump.clone().addScaledVector(right, a * 0.42).addScaledVector(up, b * 0.42).normalize()
      return this.vertex(p, n, (column + 0.5 + a * 0.492) / CELLS, (row + 0.5 - b * 0.492) / CELLS, look)
    })
    this.face(corners[0], corners[1], corners[2])
    this.face(corners[0], corners[2], corners[3])
  }

  /** Packed as the graphics card reads it: 24 bytes a point. */
  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    const count = this.position.length / 3
    const share = (value: number, most: number) => Math.round(Math.min(1, Math.max(0, value)) * most)
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(this.position), 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(this.normal[Math.floor(i / 4) * 3 + (i % 4)] * 127))), 4, true))
    geometry.setAttribute('uv', new THREE.BufferAttribute(Uint16Array.from(this.uv, (value) => share(value, 65535)), 2, true))
    geometry.setAttribute('part', new THREE.BufferAttribute(Uint8Array.from(this.part, (value) => share(value, 255)), 4, true))
    geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from(this.index), 1))
    geometry.computeBoundingSphere()
    geometry.computeBoundingBox()
    return geometry
  }
}

/** Points along a bow from a to b that starts out in the direction of `start`. */
function bow(a: V, b: V, start: V, count: number): V[] {
  const knee = a.clone().addScaledVector(start, a.distanceTo(b) * 0.45)
  return Array.from({ length: count + 1 }, (_, k) => {
    const t = k / count
    return a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(knee, 2 * t * (1 - t)).addScaledVector(b, t * t)
  })
}

function growTree(kind: TreeKind, random: () => number, fine: boolean): Sprout {
  const sprout = new Sprout()
  const { crown, trunk, clumps } = kind
  const bush = kind.form === 'bush'
  const middle = v(0, crown.y, 0)
  const radii = v(crown.rx, crown.ry, crown.rx)

  // Clumps of leaves spread over the crown, a little uneven, one or two inside.
  const turn = random() * 6.3
  const count = clumps.count
  const masses = Array.from({ length: count }, (_, index) => {
    const inner = !bush && index >= count - 2
    const y = inner ? 0.15 : mix(clumps.low, 0.98, (index + 0.5) / (count - (bush ? 0 : 2)))
    const ring = Math.sqrt(Math.max(0, 1 - y * y))
    const a = turn + index * 2.39996 + (random() - 0.5) * 0.7
    // The clump's own radius reaches the edge of the crown from here.
    const deep = inner ? 0.25 : (0.98 + (random() - 0.5) * 0.3)
    const reach = (radius: number) => Math.max(radius - clumps.r * 0.92, radius * 0.28) * deep
    const centre = v(Math.cos(a) * ring * reach(radii.x), y * reach(radii.y), Math.sin(a) * ring * reach(radii.z)).add(middle)
    return { centre, r: clumps.r * (0.82 + random() * 0.4), turn: Math.atan2(centre.z, centre.x) }
  })

  const top = crown.y + crown.ry
  const swayAt = (p: V) => (p.y / top) ** 1.6
  if (!bush) {
    const bark = { part: PART.bark, open: 0.8, sway: 0, phase: 0 }
    const lean = v((random() - 0.5) * trunk.lean, 0, (random() - 0.5) * trunk.lean)
    const fork = v(lean.x, trunk.fork, lean.z)
    const sides = fine ? 12 : 8
    const mid = v(lean.x * 0.25 + (random() - 0.5) * 0.08, trunk.fork * 0.5, lean.z * 0.25 + (random() - 0.5) * 0.08)
    sprout.tube(
      [
        { p: v(0, -0.05, 0), r: trunk.r * 2.1, root: 0.34 },
        { p: v(lean.x * 0.02, trunk.r * 0.7, lean.z * 0.02), r: trunk.r * 1.45, root: 0.24 },
        { p: v(lean.x * 0.05, trunk.r * 2.4, lean.z * 0.05), r: trunk.r * 1.12, root: 0.09 },
        { p: mid, r: trunk.r, sway: 0.03 },
        { p: fork.clone().addScaledVector(UP, -trunk.r * 0.9), r: trunk.r * 0.97, sway: swayAt(fork) },
        // Rounded off above the fork, so that no rim shows between the limbs.
        { p: fork.clone().addScaledVector(UP, trunk.r * 0.5), r: trunk.r * 0.84, sway: swayAt(fork) },
        { p: fork.clone().addScaledVector(UP, trunk.r * 1.9), r: trunk.r * 0.3, sway: swayAt(fork) },
      ],
      sides,
      bark,
    )
    // Limbs share the clumps between them, going round the trunk.
    const sorted = [...masses].sort((a, b) => a.turn - b.turn)
    for (let limb = 0; limb < trunk.limbs; limb += 1) {
      const group = sorted.filter((_, index) => Math.floor((index * trunk.limbs) / count) === limb)
      if (!group.length) continue
      const mean = group.reduce((sum, mass) => sum.add(mass.centre), v()).multiplyScalar(1 / group.length)
      const end = fork.clone().lerp(mean, 0.5)
      const start = mean.clone().sub(fork).setY(Math.max(0.5, mean.y - fork.y) * 1.5).normalize()
      const r = trunk.r * mix(0.5, 0.64, random())
      const line = bow(fork.clone().addScaledVector(UP, -trunk.r * 0.6), end, start, 3)
      // Thick where it leaves the trunk: one grows out of the other.
      sprout.tube(line.map((p, k) => ({ p, r: r * [1.38, 0.96, 0.78, 0.62][k], sway: swayAt(p), open: mix(0.76, 0.52, k / 3) })), fine ? 6 : 5, bark)
      group.forEach((mass) => {
        const out = mass.centre.clone().sub(end)
        const path = bow(end, mass.centre, out.clone().normalize().add(UP.clone().multiplyScalar(0.35)).normalize(), 2)
        sprout.tube(path.map((p, k) => ({ p, r: r * mix(0.58, 0.16, k / 2), sway: swayAt(p) })), 4, { ...bark, open: 0.5 })
        // Twigs that end among the leaves.
        for (let twig = 0; fine && twig < 3; twig += 1) {
          const tip = mass.centre.clone().add(v(random() - 0.5, random() * 0.7 - 0.1, random() - 0.5).normalize().multiplyScalar(mass.r * 0.68))
          sprout.tube([{ p: path[1], r: r * 0.22, sway: swayAt(path[1]) }, { p: tip, r: r * 0.05, sway: swayAt(tip) }], 3, { ...bark, open: 0.6 })
        }
      })
    }
  }

  if (bush) {
    // Several thin stems from one foot, as far as they show between the leaves.
    masses.slice(0, fine ? 6 : 3).forEach((mass) => {
      const foot = v(mass.centre.x * 0.14, -0.05, mass.centre.z * 0.14)
      const line = bow(foot, mass.centre, UP, fine ? 2 : 1)
      sprout.tube(line.map((p, k) => ({ p, r: trunk.r * mix(1, 0.45, k / (line.length - 1)), sway: swayAt(p) })), 3, { part: PART.bark, open: 0.45, sway: 0, phase: 0 })
    })
  }

  masses.forEach((mass, which) => {
    const sprays = clumps.sprays
    for (let index = 0; index < sprays; index += 1) {
      const y = 1 - (2 * (index + 0.5)) / sprays
      const ring = Math.sqrt(1 - y * y)
      const a = index * 2.39996 + which
      const way = v(Math.cos(a) * ring, y, Math.sin(a) * ring)
      const out = mass.centre.clone().sub(middle).divide(radii)
      // Little is seen of what faces into the crown.
      if (way.dot(out) < -0.45 && random() < 0.7) continue
      const p = mass.centre.clone().add(way.clone().multiplyScalar(mass.r * mix(0.45, 0.92, random())).multiply(v(1, 0.8, 1)))
      if (bush) p.y = Math.max(p.y, clumps.size * 0.2)
      const place = p.clone().sub(middle).divide(radii)
      const edge = place.length()
      const facing = way.clone().add(v(random() - 0.5, random() - 0.35, random() - 0.5).multiplyScalar(1.1)).normalize()
      const lit = way.clone().multiplyScalar(0.62).add(place.clone().normalize().multiplyScalar(0.62)).addScaledVector(UP, 0.16).normalize()
      const open = mix(0.3, 1, step(0.3, 1.02, edge)) * mix(0.62, 1, step(-1, 0.7, way.y * 0.6 + place.y * 0.7)) * (bush ? mix(0.55, 1, step(0, 0.7, p.y)) : 1)
      const look = { part: PART.leaf, open, sway: swayAt(p) + 0.08, phase: random() }
      const size = clumps.size * mix(0.82, 1.22, random())
      sprout.spray(p, facing, lit, random() * 6.3, size, kind.leaf, random(), look)
    }
  })

  if (bush) {
    // The outermost shoots hang down to the ground, so that a bush stands on it all round.
    const skirt = fine ? 10 : 6
    for (let shoot = 0; shoot < skirt; shoot += 1) {
      const a = turn + ((shoot + random() * 0.6) / skirt) * Math.PI * 2
      const way = v(Math.cos(a), 0, Math.sin(a))
      const p = way.clone().multiplyScalar(crown.rx * mix(0.62, 0.84, random())).setY(clumps.size * mix(0.2, 0.42, random()))
      const facing = way.clone().add(v(random() - 0.5, 0.25 + random() * 0.5, random() - 0.5)).normalize()
      const lit = way.clone().addScaledVector(UP, 0.25).normalize()
      sprout.spray(p, facing, lit, random() * 6.3, clumps.size * mix(0.9, 1.25, random()), kind.leaf, random(), { part: PART.leaf, open: mix(0.5, 0.72, random()), sway: swayAt(p) + 0.04, phase: random() })
    }
  }
  return sprout
}

/** Upright pictures of grass from one foot that cross each other and lean apart. */
function growTuft(kind: TuftKind, random: () => number, fine: boolean): Sprout {
  const sprout = new Sprout()
  const cards = fine ? kind.cards : Math.ceil(kind.cards * 0.65)
  const cells = PICTURE[kind.leaf]
  for (let card = 0; card < cards; card += 1) {
    const a = ((card + random() * 0.5) / cards) * Math.PI
    const along = v(Math.cos(a), 0, Math.sin(a))
    const across = v(-along.z, 0, along.x)
    const out = kind.spread * Math.sqrt((card + 0.5) / cards)
    const foot = v(Math.cos(card * 2.39996) * out, 0, Math.sin(card * 2.39996) * out)
    const lean = across.clone().multiplyScalar((random() - 0.5) * 0.7).add(UP)
    const [wide, tall] = [kind.size * mix(0.85, 1.2, random()), kind.size * mix(0.75, 1.15, random())]
    const [column, row] = cells[card % cells.length]
    const phase = random()
    const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => {
      const p = foot.clone().addScaledVector(along, (x * wide) / 2).addScaledVector(lean, y * tall).addScaledVector(UP, -0.03)
      const n = UP.clone().addScaledVector(along, x * 0.35).addScaledVector(across, 0.2).normalize()
      return sprout.vertex(p, n, (column + 0.5 + x * 0.492) / CELLS, (row + 0.996 - y * 0.98) / CELLS, { part: PART.leaf, open: mix(0.35, 1, y), sway: y, phase })
    })
    sprout.face(corners[0], corners[1], corners[2])
    sprout.face(corners[0], corners[2], corners[3])
  }
  return sprout
}

/** Sprays of blossom on the outside of a crown, for the plants that flower. */
function flower(sprout: Sprout, kind: TreeKind, random: () => number) {
  if (!kind.bloom) return
  const { crown, clumps } = kind
  const bush = kind.form === 'bush'
  const count = Math.round(clumps.count * (bush ? 6 : 4))
  // Some shoots flower, others do not.
  const phase = random() * 6.3
  for (let index = 0; index < count; index += 1) {
    const y = mix(bush ? -0.6 : -0.05, 0.97, (index + 0.5) / count)
    const ring = Math.sqrt(1 - y * y)
    const a = index * 2.39996 * 1.03
    if (Math.sin(a * 2 + phase) + Math.sin(y * 7 + phase) * 0.7 + random() * 1.2 < 0.3) continue
    const way = v(Math.cos(a) * ring, y, Math.sin(a) * ring)
    const p = way.clone().multiplyScalar(mix(0.8, 0.99, random())).multiply(v(crown.rx, crown.ry, crown.rx)).add(v(0, crown.y, 0))
    const facing = way.clone().add(v(random() - 0.5, random() - 0.3, random() - 0.5).multiplyScalar(1.3)).normalize()
    const size = clumps.size * mix(0.7, 1, random()) * (bush ? 0.95 : 0.7)
    sprout.spray(p, facing, way, random() * 6.3, size, kind.bloom, random(), { part: PART.bloom, open: 0.95, sway: (p.y / (crown.y + crown.ry)) ** 1.6, phase: random() })
  }
}

function growPalm(kind: PalmKind, random: () => number, fine: boolean): Sprout {
  const sprout = new Sprout()
  const { trunk, fronds } = kind
  const way = random() * 6.3
  const lean = trunk.bend * mix(0.7, 1.2, random())
  /** The trunk leaves the ground at a slant and straightens. */
  const at = (t: number) => {
    const out = lean * (1 - (1 - t) ** 2)
    return v(Math.cos(way) * out, trunk.tall * t, Math.sin(way) * out)
  }
  const rows = fine ? 9 : 5
  const line = Array.from({ length: rows }, (_, k) => {
    const t = k / (rows - 1)
    // Royal palms swell a little halfway up.
    const swell = trunk.shaft ? 1 + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.25)) : 1
    return { p: at(t).setY(trunk.tall * t - (k ? 0 : 0.05)), r: mix(trunk.foot, trunk.r, Math.min(1, t * 5)) * swell * mix(1, 0.82, t), sway: t ** 2 * 0.55 }
  })
  sprout.tube(line, fine ? 10 : 6, { part: PART.bark, open: 0.95, sway: 0, phase: 0 })
  const head = at(1)
  if (trunk.shaft) {
    const tip = head.clone().setY(trunk.tall + trunk.shaft)
    sprout.tube(
      [{ p: head, r: trunk.r * 0.98 }, { p: head.clone().lerp(tip, 0.3), r: trunk.r * 1.02 }, { p: tip, r: trunk.r * 0.42 }],
      fine ? 10 : 6,
      { part: PART.smooth, open: 0.85, sway: 0.56, phase: 0 },
    )
    head.copy(tip)
  }
  if (kind.nuts) {
    for (let nut = 0; nut < 6; nut += 1) {
      const a = nut * 1.05 + random() * 0.4
      const c = head.clone().add(v(Math.cos(a) * 0.24, -0.14 - random() * 0.12, Math.sin(a) * 0.24))
      sprout.tube([{ p: c.clone().setY(c.y + 0.13), r: 0.04 }, { p: c, r: 0.115 }, { p: c.clone().setY(c.y - 0.13), r: 0.03 }], 5, { part: PART.smooth, open: 0.5, sway: 0.56, phase: 0 })
    }
  }

  const [column, row] = PICTURE.frond[0]
  const cells = fine ? 6 : 4
  for (let index = 0; index < fronds.count; index += 1) {
    // From upright young fronds in the middle to old ones that hang.
    const age = (index + 0.5) / fronds.count
    const a = index * 2.39996 + random() * 0.35
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const lift = mix(1.25, -0.35, age ** 0.9) * fronds.rise
    const length = fronds.length * mix(0.78, 1.06, Math.sin(Math.PI * Math.min(1, 0.25 + age * 0.8))) * mix(0.94, 1.06, random())
    const twist = (random() - 0.5) * 0.7
    const phase = random()
    // The stalk bends under its own weight as it reaches out.
    const spine: V[] = [head.clone()]
    let rise = Math.atan(lift)
    for (let k = 1; k <= cells; k += 1) {
      const last = spine[k - 1]
      const piece = length / cells
      spine.push(last.clone().add(v(c * Math.cos(rise) * piece, Math.sin(rise) * piece, s * Math.cos(rise) * piece)))
      rise -= (fronds.droop / cells) * mix(0.55, 1.25, k / cells)
    }
    let previous: number[] = []
    spine.forEach((p, k) => {
      const t = k / cells
      const along = spine[Math.min(cells, k + 1)].clone().sub(spine[Math.max(0, k - 1)]).normalize()
      const level = v(-s, 0, c).applyAxisAngle(along, twist * t)
      const face = v().crossVectors(level, along)
      if (face.y < 0) face.negate()
      // Leaflets hang to both sides of the stalk like a roof.
      const half = fronds.width / 2
      const look = { part: PART.leaf, open: mix(0.62, 1, t) * mix(1, 0.72, age), sway: 0.56 + 0.44 * t, phase }
      const side = (sign: number) => {
        const edge = p.clone().addScaledVector(level, sign * half * 0.9).addScaledVector(face, -half * mix(0.25, 0.75, age))
        return this_(edge, face.clone().addScaledVector(level, sign * 0.45).normalize(), sign)
      }
      const this_ = (q: V, n: V, sign: number) => sprout.vertex(q, n, (column + 0.012 + t * 1.976) / CELLS, (row + 0.5 + sign * 0.488) / CELLS, look)
      const now = [side(-1), this_(p, face, 0), side(1)]
      if (k) {
        for (let w = 0; w < 2; w += 1) {
          sprout.face(previous[w], now[w], now[w + 1])
          sprout.face(previous[w], now[w + 1], previous[w + 1])
        }
      }
      previous = now
    })
  }
  return sprout
}

/** Grows one variant. `fine` for desktop, otherwise with fewer triangles for phones. */
export function grow(kind: PlantKind, variant: number, fine: boolean, seed: number): Sprout {
  const random = dice(seed * 31 + variant * 7 + 3)
  if (kind.form === 'palm') return growPalm(kind, random, fine)
  if (kind.form === 'tuft') return growTuft(kind, random, fine)
  // Phones get fewer, larger sprays of the same clumps.
  const { clumps } = kind
  const plain = fine ? kind : { ...kind, clumps: { ...clumps, sprays: Math.round(clumps.sprays * 0.45), size: clumps.size * 1.32 } }
  const sprout = growTree(plain, random, fine)
  flower(sprout, plain, random)
  return sprout
}
