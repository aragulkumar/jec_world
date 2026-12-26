/**
 * The shapes of people: bodies in the clothes students wear, hair, bags and what they carry, each in
 * several levels of detail. All are own shapes built from rings around the bones; nobody in
 * particular is shown, and faces are the same plain one for everybody.
 *
 * Every point is stored from the joint it bends about, so that the shader can pose it with two turns.
 */
import * as THREE from 'three'
import { BONE, JOINTS, type Build } from './skeleton'

/** What a surface is made of; the first seven take a colour from the person's look. */
export const SLOT = { top: 0, trousers: 1, skin: 2, hair: 3, bag: 4, shoes: 5, trim: 6, dark: 7, pale: 8, screen: 9, face: 10 } as const

/** 0 for people beside the viewer, then nearby, further off, and far away. */
export type Detail = 0 | 1 | 2 | 3
export const DETAILS: Detail[] = [0, 1, 2, 3]

/** Bone, the next bone, and the share of the next one. */
type Skin = readonly [bone: number, next: number, share: number]
/** Kept up to this detail; then the height (or place along) and half width, depth to the front and to the back; middle. */
type Ring = readonly [keep: Detail, at: number, w: number, f: number, b: number, x?: number, z?: number]

const smooth = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, share: number) => a + (b - a) * share

interface Cover {
  slot: number | ((x: number, y: number, z: number, around: number) => number)
  skin: Skin | ((x: number, y: number, z: number) => Skin)
  /** 1 open to the sky, less in folds and under things; `out` is the way the surface faces */
  shade?: (x: number, y: number, z: number, outX: number, outZ: number) => number
  /** moves a point of the plain shape */
  shape?: (point: THREE.Vector3, around: number) => void
  /** 1 a plain ellipse, below it squarer */
  round?: number
  /** radius on which the pattern of the cloth is laid out */
  roll?: number
  /** no point right in the middle of front and back, so that either half can go with its own leg */
  parted?: boolean
}

/** Collects the rings, ribbons and boxes of one shape. */
class Weave {
  private readonly points: number[] = []
  private readonly bones: number[] = []
  private readonly cloth: number[] = []
  private readonly index: number[] = []
  /** points in the same place on both sides of a seam */
  private readonly seams: number[] = []
  private readonly joints: readonly (readonly number[])[]

  constructor(build: Build) {
    this.joints = JOINTS[build]
  }

  private point(p: THREE.Vector3, skin: Skin, slot: number, u: number, v: number, shade: number): number {
    this.points.push(p.x, p.y, p.z)
    this.bones.push(skin[0], skin[1], Math.round(skin[2] * 255), slot)
    this.cloth.push(u, v, shade)
    return this.points.length / 3 - 1
  }

  /** A closed skin over rings that lie one above the other ('y', bottom first) or one before the other ('z', heel first). */
  tube(rings: readonly Ring[], sides: number, cover: Cover, axis: 'y' | 'z' = 'y') {
    const { slot, skin, shade, shape, round = 1, roll = 0.14, parted = false } = cover
    const p = new THREE.Vector3()
    const rows = rings.map(([, at, w, f, b, x = 0, z = 0]) => {
      const tip = w < 1e-4
      // From the middle of the back round to it again, where the pattern of the cloth has its seam.
      const row = Array.from({ length: tip ? 1 : sides + 1 }, (_, k) => {
        const angle = ((k + (parted ? 0.5 : 0)) / sides) * Math.PI * 2 - Math.PI
        const [s, c] = [Math.sin(angle), Math.cos(angle)]
        const [across, deep] = [Math.sign(s) * Math.abs(s) ** round, Math.sign(c) * Math.abs(c) ** round]
        const half = c > 0 ? f : b
        if (axis === 'y') p.set(x + w * across, at, z + half * deep)
        else p.set(x + w * across, z + half * deep, at)
        shape?.(p, angle)
        return this.point(
          p,
          typeof skin === 'function' ? skin(p.x, p.y, p.z) : skin,
          typeof slot === 'function' ? slot(p.x, p.y, p.z, angle) : slot,
          angle * roll,
          axis === 'y' ? p.y : p.z,
          shade ? shade(p.x, p.y, p.z, s, c) : 1,
        )
      })
      if (!tip) this.seams.push(row[0], row[sides])
      return row
    })
    const flip = axis === 'z'
    const add = (a: number, b: number, c: number) => (flip ? this.index.push(a, c, b) : this.index.push(a, b, c))
    for (let row = 1; row < rows.length; row += 1) {
      const [low, high] = [rows[row - 1], rows[row]]
      for (let k = 0; k < sides; k += 1) {
        const next = k + 1
        if (low.length > 1 && high.length > 1) {
          add(low[k], low[next], high[next])
          add(low[k], high[next], high[k])
        } else if (high.length > 1) add(low[0], high[next], high[k])
        else if (low.length > 1) add(low[k], low[next], high[0])
      }
    }
  }

  /** A flat band along a path, seen from outside only. `across` is half its width; `lay` puts each edge onto what is below. */
  ribbon(path: readonly THREE.Vector3Like[], across: THREE.Vector3Like, cover: Cover, lay?: (point: THREE.Vector3, step: number) => void) {
    const p = new THREE.Vector3()
    let last: number[] | null = null
    let along = 0
    path.forEach((at, step) => {
      if (step) along += p.set(at.x, at.y, at.z).distanceTo(path[step - 1] as THREE.Vector3)
      const row = [-1, 1].map((side) => {
        p.set(at.x + across.x * side, at.y + across.y * side, at.z + across.z * side)
        lay?.(p, step)
        return this.point(
          p,
          typeof cover.skin === 'function' ? cover.skin(p.x, p.y, p.z) : cover.skin,
          typeof cover.slot === 'function' ? cover.slot(p.x, p.y, p.z, 0) : cover.slot,
          side * 0.02,
          along,
          cover.shade ? cover.shade(p.x, p.y, p.z, 0, 1) : 1,
        )
      })
      if (last) this.index.push(last[0], row[0], row[1], last[0], row[1], last[1])
      last = row
    })
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, skin: Skin, slot: number, front = slot, shade = 1) {
    const source = new THREE.BoxGeometry(w, h, d).translate(x, y, z)
    const at = source.getAttribute('position')
    const p = new THREE.Vector3()
    const first = this.points.length / 3
    for (let i = 0; i < at.count; i += 1) this.point(p.fromBufferAttribute(at, i), skin, i >= 16 && i < 20 ? front : slot, 0, 0, shade)
    for (const i of (source.index as THREE.BufferAttribute).array) this.index.push(first + i)
    source.dispose()
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    const at = new THREE.Float32BufferAttribute(this.points, 3)
    geometry.setAttribute('position', at)
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    const facing = geometry.getAttribute('normal')
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < this.seams.length; i += 2) {
      const [one, other] = [this.seams[i], this.seams[i + 1]]
      a.fromBufferAttribute(facing, one).add(b.fromBufferAttribute(facing, other)).normalize()
      facing.setXYZ(one, a.x, a.y, a.z)
      facing.setXYZ(other, a.x, a.y, a.z)
    }
    // From here on each point is known by where it lies from its joint.
    for (let i = 0; i < at.count; i += 1) {
      const joint = this.joints[this.bones[i * 4 + 1]]
      at.setXYZ(i, at.getX(i) - joint[0], at.getY(i) - joint[1], at.getZ(i) - joint[2])
    }
    geometry.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(this.bones), 4))
    geometry.setAttribute('aCloth', new THREE.Float32BufferAttribute(this.cloth, 3))
    // Room for every posture; the points themselves say nothing about where the person is.
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1.1, -0.1, -1.1), new THREE.Vector3(1.1, 2.1, 1.1))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.15)
    return geometry
  }
}

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const kept = (detail: Detail, rings: readonly Ring[]) => rings.filter(([keep]) => keep >= detail)
const by = <T,>(detail: Detail, values: readonly [T, T, T, T]) => values[detail]

/* ---- head ---- */

/** Height, half width, depth to the front and to the back of a bare head. */
const HEAD: Ring[] = [
  [2, 1.492, 0.0, 0.0, 0.0, 0, 0.045],
  [1, 1.497, 0.028, 0.074, -0.02],
  [0, 1.511, 0.044, 0.087, 0.008],
  [3, 1.533, 0.0545, 0.0895, 0.044],
  [0, 1.552, 0.06, 0.0885, 0.066],
  [1, 1.572, 0.065, 0.0885, 0.08],
  [0, 1.592, 0.069, 0.089, 0.09],
  [2, 1.612, 0.0725, 0.0885, 0.096],
  [0, 1.63, 0.0745, 0.09, 0.0985],
  [1, 1.65, 0.0755, 0.0905, 0.099],
  [2, 1.678, 0.073, 0.084, 0.0945],
  [0, 1.7, 0.063, 0.068, 0.082],
  [1, 1.718, 0.046, 0.045, 0.06],
  [2, 1.73, 0.0, 0.0, 0.0, 0, -0.008],
]
/** The far head: a lozenge whose upper half is hair. */
const FAR_HEAD: Ring[] = [
  [3, 1.45, 0, 0, 0, 0, 0.0],
  [3, 1.575, 0.077, 0.088, 0.095],
  [3, 1.665, 0.08, 0.088, 0.1],
  [3, 1.742, 0, 0, 0, 0, -0.01],
]

/** Half width and depths of the head at a height, for hair to lie on. */
function headAt(y: number): [w: number, f: number, b: number] {
  const rows = HEAD.filter(([, , w], index) => w > 0 || index === HEAD.length - 1)
  let i = 1
  while (i < rows.length - 1 && rows[i][1] < y) i += 1
  const [low, high] = [rows[i - 1], rows[i]]
  const t = Math.max(0, Math.min(1, (y - low[1]) / (high[1] - low[1])))
  // The crown is round, not pointed.
  const bend = i === rows.length - 1 ? 1 - Math.sqrt(1 - t * t) : t
  return [mix(low[2], high[2], bend), mix(low[3], high[3], bend), mix(low[4], high[4], bend)]
}

const bump = (value: number, wide: number) => Math.exp(-(value * value) / (wide * wide))

/** Brow, eye sockets, nose, lips and chin of a face that is nobody's in particular. */
function faceShape(p: THREE.Vector3, detail: Detail) {
  if (p.z < 0.02) return
  const { x, y } = p
  if (detail === 0) {
    p.z -= 0.0095 * (bump(x - 0.031, 0.016) + bump(x + 0.031, 0.016)) * bump(y - 1.618, 0.013)
    p.z += 0.004 * bump(y - 1.643, 0.009) * bump(x, 0.05)
    p.z += 0.0055 * bump(y - 1.541, 0.011) * bump(x, 0.021)
    p.z -= 0.004 * bump(y - 1.523, 0.006) * bump(x, 0.02)
    p.z += 0.004 * bump(y - 1.503, 0.009) * bump(x, 0.018)
  }
  const ridge = smooth(1.638, 1.578, y) * smooth(1.555, 1.569, y)
  p.z += (detail === 0 ? 0.0245 : 0.02) * ridge * bump(x, detail === 0 ? 0.0125 : 0.02)
}

function head(weave: Weave, detail: Detail) {
  const neckSkin = (_: number, y: number): Skin => [BONE.chest, BONE.head, smooth(1.44, 1.53, y)]
  if (detail === 3) {
    weave.tube(FAR_HEAD, 5, { slot: (_x, y, z) => (y > 1.62 || z < -0.02 ? SLOT.hair : SLOT.skin), skin: [BONE.head, BONE.head, 0] })
    return
  }
  weave.tube(kept(detail, HEAD), by(detail, [24, 12, 6, 5]), {
    slot: SLOT.face,
    skin: [BONE.head, BONE.head, 0],
    roll: 0.082,
    shape: (p) => faceShape(p, detail),
    shade: (_x, y, z) => 0.72 + 0.28 * smooth(1.49, 1.54, y) * (z > 0 ? 1 : 0.9),
  })
  weave.tube(
    kept(detail, [[1, 1.43, 0.11, 0.052, 0.076, 0, -0.012], [2, 1.455, 0.076, 0.052, 0.069, 0, -0.01], [0, 1.478, 0.058, 0.049, 0.061, 0, -0.008], [2, 1.545, 0.0525, 0.05, 0.056, 0, -0.004]]),
    by(detail, [12, 8, 5, 3]),
    { slot: SLOT.skin, skin: neckSkin, shade: (_x, y, z) => (z > 0 ? 0.62 : 0.8) - 0.15 * smooth(1.48, 1.53, y) },
  )
  if (detail > 1) return
  for (const side of [1, -1]) {
    weave.tube(
      detail === 0
        ? [[0, 1.576, 0, 0, 0, side * 0.071, -0.004], [0, 1.585, 0.008, 0.009, 0.01, side * 0.0725, -0.003], [0, 1.605, 0.011, 0.016, 0.016, side * 0.076, -0.006], [0, 1.626, 0.0125, 0.018, 0.019, side * 0.0785, -0.01], [0, 1.638, 0, 0, 0, side * 0.079, -0.012]]
        : [[1, 1.576, 0, 0, 0, side * 0.071, -0.004], [1, 1.61, 0.012, 0.017, 0.018, side * 0.076, -0.007], [1, 1.638, 0, 0, 0, side * 0.078, -0.012]],
      detail === 0 ? 8 : 4,
      { slot: SLOT.skin, skin: [BONE.head, BONE.head, 0], shade: () => 0.85 },
    )
  }
}

/* ---- clothes ---- */

export interface Cut {
  build: Build
  /** a shirt hanging over the trousers or tucked in, a T-shirt, or a long kurta */
  top: 'shirt' | 'tucked' | 'tee' | 'kurta'
  sleeves: 'half' | 'long' | 'rolled'
  legs: 'straight' | 'slim' | 'loose'
}

/** What students wear, and at the end what the guards do. */
export const CUTS: Cut[] = [
  { build: 'broad', top: 'shirt', sleeves: 'half', legs: 'straight' },
  { build: 'broad', top: 'tucked', sleeves: 'long', legs: 'straight' },
  { build: 'broad', top: 'shirt', sleeves: 'rolled', legs: 'slim' },
  { build: 'broad', top: 'tee', sleeves: 'half', legs: 'slim' },
  { build: 'slight', top: 'kurta', sleeves: 'rolled', legs: 'slim' },
  { build: 'slight', top: 'kurta', sleeves: 'half', legs: 'loose' },
  { build: 'slight', top: 'tee', sleeves: 'half', legs: 'slim' },
  // The guards at the gate.
  { build: 'broad', top: 'tucked', sleeves: 'half', legs: 'straight' },
]

/** Upper body in a shirt, from the waist to the neck: chest and back of a man and of a woman. */
const TORSO: Record<Build, Ring[]> = {
  broad: [
    [2, 1.05, 0.159, 0.104, 0.095],
    [0, 1.14, 0.162, 0.108, 0.101],
    [2, 1.235, 0.17, 0.114, 0.113],
    [1, 1.315, 0.178, 0.111, 0.119],
    [3, 1.362, 0.187, 0.097, 0.114],
    [1, 1.402, 0.184, 0.081, 0.102],
    [0, 1.427, 0.164, 0.069, 0.092],
    [2, 1.449, 0.123, 0.059, 0.083],
    [3, 1.47, 0.076, 0.053, 0.071],
  ],
  slight: [
    [2, 1.05, 0.134, 0.093, 0.085],
    [0, 1.13, 0.137, 0.1, 0.089],
    [1, 1.215, 0.146, 0.121, 0.098],
    [2, 1.262, 0.151, 0.123, 0.104],
    [0, 1.32, 0.155, 0.106, 0.107],
    [3, 1.36, 0.163, 0.088, 0.103],
    [1, 1.399, 0.16, 0.074, 0.093],
    [0, 1.423, 0.142, 0.063, 0.084],
    [2, 1.445, 0.106, 0.055, 0.077],
    [3, 1.466, 0.068, 0.049, 0.066],
  ],
}
/** What hangs below the waist. */
const SKIRT: Record<Cut['top'], Record<Build, Ring[]>> = {
  shirt: {
    broad: [[3, 0.834, 0.194, 0.127, 0.143], [0, 0.9, 0.187, 0.119, 0.138], [1, 0.968, 0.174, 0.11, 0.119]],
    slight: [[3, 0.84, 0.192, 0.125, 0.141], [0, 0.9, 0.185, 0.115, 0.135], [1, 0.968, 0.162, 0.103, 0.113]],
  },
  tee: {
    broad: [[3, 0.862, 0.187, 0.119, 0.138], [1, 0.95, 0.174, 0.11, 0.12]],
    slight: [[3, 0.878, 0.184, 0.115, 0.136], [1, 0.965, 0.158, 0.101, 0.11]],
  },
  tucked: { broad: [[3, 0.985, 0.163, 0.106, 0.105]], slight: [[3, 0.985, 0.15, 0.1, 0.1]] },
  kurta: {
    broad: [[3, 0.54, 0.232, 0.158, 0.16], [2, 0.7, 0.215, 0.145, 0.152], [2, 0.86, 0.194, 0.12, 0.138], [1, 0.96, 0.17, 0.106, 0.112]],
    slight: [[3, 0.53, 0.226, 0.16, 0.162], [0, 0.61, 0.216, 0.15, 0.156], [2, 0.7, 0.206, 0.138, 0.15], [0, 0.78, 0.202, 0.134, 0.146], [2, 0.87, 0.193, 0.123, 0.14], [1, 0.965, 0.161, 0.102, 0.11]],
  },
}

const torsoRings = (cut: Cut) => [...SKIRT[cut.top][cut.build], ...TORSO[cut.build]]

/** How square the body is: 1 a plain ellipse. */
const SQUARE = 0.88

/** Depth of the clothed chest or back at a place, for what is worn on top of it. */
function torsoFace(cut: Cut, x: number, y: number, side: 1 | -1): number {
  const rings = torsoRings(cut)
  let i = 1
  while (i < rings.length - 1 && rings[i][1] < y) i += 1
  const [low, high] = [rings[i - 1], rings[i]]
  const t = Math.max(0, Math.min(1, (y - low[1]) / (high[1] - low[1])))
  const w = mix(low[2], high[2], t)
  const deep = side > 0 ? mix(low[3], high[3], t) : mix(low[4], high[4], t)
  return side * deep * Math.max(0.05, 1 - Math.min(1, Math.abs(x) / w) ** (2 / SQUARE)) ** (SQUARE / 2)
}

/** Height of the clothed shoulder at a distance from the middle. */
function shoulderTop(cut: Cut, x: number): number {
  const rings = TORSO[cut.build]
  let i = rings.length - 1
  while (i > 1 && rings[i - 1][2] < Math.abs(x)) i -= 1
  const [low, high] = [rings[i - 1], rings[i]]
  return mix(low[1], high[1], Math.max(0, Math.min(1, (low[2] - Math.abs(x)) / (low[2] - high[2]))))
}

/** The upper body bends at the waist; what hangs below goes along with the thighs, and lies on them when sitting (see peopleShader.ts). */
function torsoSkin(x: number, y: number): Skin {
  if (y > 0.97) return [BONE.hips, BONE.chest, smooth(0.98, 1.15, y)]
  const leg = x > 0 ? BONE.thighL : BONE.thighR
  return [BONE.hips, leg, 0.92 * smooth(0.95, 0.76, y) * smooth(0.0, 0.03, Math.abs(x))]
}

function torso(weave: Weave, cut: Cut, detail: Detail) {
  const sides = by(detail, [20, 12, 7, 5])
  const rings = kept(detail, torsoRings(cut))
  const hem = rings[0]
  weave.tube(rings, sides, {
    slot: SLOT.top,
    skin: torsoSkin,
    round: SQUARE,
    parted: true,
    shape: cut.top === 'kurta' && detail < 2 ? (p, angle) => {
      const wave = 0.075 * smooth(0.9, 0.56, p.y) * Math.cos(angle * 5 + 0.6)
      p.x *= 1 + wave
      p.z *= 1 + wave
    } : undefined,
    shade: (_x, y, _z, outX) => {
      // Under the arms and below the collar it is darker.
      const arms = smooth(0.55, 0.95, Math.abs(outX)) * smooth(1.42, 1.34, y) * smooth(0.95, 1.12, y)
      return (1 - 0.42 * arms) * (0.78 + 0.22 * smooth(1.5, 1.44, y))
    },
  })
  if (detail > 1 || cut.top === 'tucked') return
  // The dark inside of the hem.
  const inside: Ring[] = [[0, hem[1] + 0.05, hem[2] - 0.05, hem[3] - 0.04, hem[4] - 0.04], [0, hem[1], hem[2], hem[3], hem[4]]]
  weave.tube(inside, sides, {
    slot: SLOT.dark,
    skin: torsoSkin,
    round: SQUARE,
    parted: true,
  })
}

/** A collar that stands off the neck, with two wings on a shirt; a ribbed band on a T-shirt. */
function collar(weave: Weave, cut: Cut) {
  const skin = [BONE.chest, BONE.chest, 0] as const
  const thin = cut.build === 'slight' ? 0.93 : 1
  const ring = (y: number, w: number, f: number, b: number): Ring => [0, y, w * thin, f * thin, b * thin, 0, -0.007]
  if (cut.top === 'tee') {
    weave.tube([ring(1.458, 0.096, 0.067, 0.078), ring(1.473, 0.082, 0.062, 0.073), ring(1.466, 0.074, 0.054, 0.066)], 20, { slot: SLOT.top, skin, shade: () => 0.82 })
    return
  }
  weave.tube([ring(1.452, 0.089, 0.067, 0.081), ring(1.478, 0.074, 0.066, 0.075), ring(1.504, 0.0665, 0.056, 0.074), ring(1.482, 0.06, 0.049, 0.063)], 20, {
    slot: SLOT.top,
    skin,
    shade: (_x, y) => 0.72 + 0.28 * smooth(1.47, 1.504, y),
  })
  if (cut.top === 'kurta') return
  for (const side of [1, -1]) {
    const wing = [point(side * 0.005, 1.472, 0.066), point(side * 0.034, 1.436, 0.087), point(side * 0.062, 1.462, 0.05)]
    weave.ribbon(side > 0 ? wing : wing.reverse(), point(0.0, 0.012, 0.002), { slot: SLOT.top, skin, shade: () => 0.95 })
  }
}

/** Arm with its sleeve; `y` counts from the shoulder joint. */
function arm(weave: Weave, cut: Cut, side: 1 | -1, detail: Detail) {
  const [upper, fore, hand] = side > 0 ? [BONE.armL, BONE.foreL, BONE.handL] : [BONE.armR, BONE.foreR, BONE.handR]
  const [x, y, z] = JOINTS[cut.build][upper]
  const thin = cut.build === 'slight' ? 0.86 : 1
  const place = (rings: readonly Ring[]) => rings.map(([keep, at, w, f, b, dx = 0, dz = 0]): Ring => [keep, y + at, w * thin, f * thin, b * thin, x + side * dx, z + dz])
  const elbow = y - 0.29
  const skin = (_x: number, at: number): Skin =>
    at > y - 0.42 ? [upper, fore, smooth(elbow + 0.05, elbow - 0.05, at)] : [fore, hand, 0.35 * smooth(y - 0.44, y - 0.53, at)]
  // The side towards the body gets less light.
  const shade = (_x: number, at: number, _z: number, outX: number) => 1 - 0.42 * smooth(0.1, 0.9, -outX * side) * smooth(y - 0.42, y - 0.2, at)
  const sides = by(detail, [12, 7, 4, 3])
  const long = cut.sleeves === 'long'
  const end = { half: -0.2, rolled: -0.33, long: -0.535 }[cut.sleeves]
  const cap: Ring[] = [[0, -0.07, 0.05, 0.053, 0.056], [2, 0, 0.0515, 0.053, 0.057], [0, 0.026, 0.0445, 0.046, 0.05], [1, 0.042, 0.028, 0.03, 0.032], [3, 0.05, 0, 0, 0]]
  const slack = cut.top === 'kurta' ? 0.006 : 0
  const cloth: Ring[] =
    cut.sleeves === 'half'
      ? [[3, end, 0.053 + slack, 0.057 + slack, 0.057 + slack], [1, -0.13, 0.05, 0.053, 0.055]]
      : cut.sleeves === 'rolled'
        ? [[3, end, 0.043 + slack, 0.047 + slack, 0.047 + slack], [1, -0.29, 0.044, 0.047, 0.05], [1, -0.17, 0.047, 0.051, 0.053]]
        : [[3, end, 0.034, 0.038, 0.036], [0, -0.49, 0.036, 0.04, 0.038], [1, -0.38, 0.041, 0.045, 0.043], [2, -0.29, 0.043, 0.046, 0.049], [1, -0.17, 0.047, 0.051, 0.053]]
  weave.tube(place(kept(detail, [...cloth, ...cap])), sides, { slot: SLOT.top, skin, shade, roll: 0.052 })
  if (detail < 2) weave.tube(place([[0, end + 0.03, 0.03, 0.032, 0.032], [0, end, cloth[0][2], cloth[0][3], cloth[0][4]]]).reverse(), sides, { slot: SLOT.dark, skin })
  if (!long) {
    const bare = kept(detail, [
      [2, -0.54, 0.0225, 0.028, 0.027], [1, -0.47, 0.029, 0.033, 0.032], [0, -0.4, 0.036, 0.0385, 0.037], [1, -0.34, 0.0385, 0.041, 0.0385],
      [0, -0.29, 0.0375, 0.0385, 0.042], [1, -0.24, 0.038, 0.041, 0.041], [2, -0.17, 0.041, 0.044, 0.044],
    ] as Ring[]).filter(([, at]) => at < end + 0.045 || detail > 1)
    weave.tube(place(detail === 3 ? [[3, -0.6, 0.02, 0.03, 0.03], [3, end, 0.035, 0.038, 0.038]] : bare), sides, { slot: SLOT.skin, skin, shade })
  }
  if (detail === 3) return
  // The hand hangs with its palm towards the thigh, fingers a little bent.
  const held = [hand, hand, 0] as const
  const fingers = side > 0 ? BONE.fingersL : BONE.fingersR
  const knuckles = y - 0.54 - 0.088
  weave.tube(
    place(kept(detail, [
      [1, -0.72, 0.0055, 0.016, 0.016, -0.012, 0.003], [2, -0.707, 0.0085, 0.0235, 0.024, -0.01, 0.003], [0, -0.677, 0.0095, 0.031, 0.03, -0.006, 0.002], [1, -0.647, 0.0115, 0.0355, 0.034, -0.003, 0.002],
      [0, -0.624, 0.0135, 0.037, 0.0345, -0.001, 0.002], [2, -0.598, 0.0155, 0.037, 0.034], [1, -0.565, 0.0165, 0.029, 0.028], [2, -0.535, 0.0205, 0.0265, 0.026],
    ])),
    by(detail, [10, 6, 4, 3]),
    { slot: SLOT.skin, skin: (_x, at) => (at > y - 0.57 ? [fore, hand, smooth(y - 0.525, y - 0.56, at)] : [hand, fingers, smooth(knuckles + 0.024, knuckles - 0.02, at)]), shade: (_x, _y, _z, outX) => 1 - 0.3 * smooth(0.2, 0.9, -outX * side) },
  )
  if (detail < 2) {
    weave.tube(
      place([[0, -0.655, 0, 0, 0, -0.012, 0.05], [0, -0.643, 0.0085, 0.009, 0.009, -0.011, 0.048], [0, -0.61, 0.0105, 0.012, 0.011, -0.006, 0.039], [0, -0.575, 0.0125, 0.014, 0.012, 0, 0.022]]),
      by(detail, [6, 4, 3, 3]),
      { slot: SLOT.skin, skin: held, shade: () => 0.92 },
    )
  }
}

/** Trousers from the waist to the ankle; the thigh turns in the hip like a ball. */
function legs(weave: Weave, cut: Cut, detail: Detail) {
  const joints = JOINTS[cut.build]
  const slim = cut.legs === 'slim'
  const loose = cut.legs === 'loose'
  const waist = cut.top === 'tucked' ? 1.0 : 0.95
  if (detail < 3) {
    const wide = 0.16
    weave.tube(
      kept(detail, [[1, 0.79, 0.06, 0.04, 0.06], [2, 0.835, 0.13, 0.075, 0.098], [0, 0.88, 0.158, 0.09, 0.114], [1, 0.93, wide, 0.096, 0.112], [2, waist, waist > 0.98 ? 0.158 : 0.152, 0.099, 0.1]]),
      by(detail, [18, 10, 6, 5]),
      { slot: SLOT.trousers, skin: torsoSkinLow, round: 0.9, shade: (_x, y) => 0.55 + 0.45 * smooth(0.82, 0.9, y) },
    )
    if (cut.top === 'tucked' && detail < 2) {
      weave.tube([[0, 0.975, 0.166, 0.109, 0.111], [0, 1.008, 0.1655, 0.109, 0.108]], by(detail, [20, 12, 7, 5]), { slot: SLOT.shoes, skin: torsoSkin, round: SQUARE })
    }
  }
  for (const side of [1, -1] as const) {
    const [thigh, shin] = side > 0 ? [BONE.thighL, BONE.shinL] : [BONE.thighR, BONE.shinR]
    const [x, y] = joints[thigh]
    const knee = joints[shin][1]
    const calf = slim ? 0.046 : loose ? 0.074 : 0.058
    const hem = slim ? 0.041 : loose ? 0.08 : 0.061
    const rings: Ring[] = [
      [3, 0.086, hem, hem + 0.008, hem + 0.01, 0, -0.006],
      [0, 0.15, hem - 0.001, hem + 0.006, hem + 0.01, 0, -0.008],
      [1, 0.27, calf - 0.004, calf + 0.002, calf + 0.014, 0, -0.006],
      [0, 0.37, calf, calf + 0.003, calf + 0.02, 0, -0.004],
      [1, knee - 0.035, calf + 0.003, calf + 0.007, calf + 0.01],
      [2, knee + 0.02, mix(calf, 0.066, 0.7), mix(calf, 0.074, 0.8), mix(calf, 0.066, 0.7), 0, 0.004],
      [0, knee + 0.1, 0.0665, 0.074, 0.07, 0, 0.004],
      [1, y - 0.22, 0.0755, 0.083, 0.082, 0, 0.002],
      [2, y - 0.09, 0.084, 0.089, 0.098, 0, -0.002],
      [0, y, 0.082, 0.085, 0.103, 0, -0.004],
      [1, y + 0.05, 0.062, 0.066, 0.08, 0, -0.004],
      [2, y + 0.08, 0, 0, 0],
    ]
    const seen: readonly Ring[] = detail === 3 ? [rings[0], [3, y, 0.08, 0.085, 0.1]] : kept(detail, rings)
    weave.tube(
      seen.map(([keep, at, w, f, b, dx = 0, dz = 0]): Ring => [keep, at, w, f, b, x + side * dx, dz]),
      by(detail, [14, 8, 5, 3]),
      {
        slot: SLOT.trousers,
        skin: (_x, at) => [thigh, shin, smooth(knee + 0.065, knee - 0.055, at)],
        shade: (_x, at, _z, outX) => (1 - 0.5 * smooth(0.1, 0.95, -outX * side) * smooth(0.35, 0.8, at)) * (cut.top === 'tucked' ? 1 : 0.8 + 0.2 * smooth(0.86, 0.78, at)) * (0.8 + 0.2 * smooth(0.08, 0.14, at)),
      },
    )
    foot(weave, cut, side, detail)
  }
}

function torsoSkinLow(_x: number, y: number): Skin {
  return y > 0.965 ? [BONE.hips, BONE.chest, smooth(0.98, 1.15, y)] : [BONE.hips, BONE.hips, 0]
}

function foot(weave: Weave, cut: Cut, side: 1 | -1, detail: Detail) {
  const [ankle, toes] = side > 0 ? [BONE.footL, BONE.toesL] : [BONE.footR, BONE.toesR]
  const x = JOINTS[cut.build][ankle][0]
  const small = cut.build === 'slight' ? 0.9 : 1
  const skin = (_x: number, _y: number, z: number): Skin => [ankle, toes, smooth(0.1, 0.15, z)]
  // Rings stand upright here: half width, height above the middle, depth below it, and the middle's height.
  const ring = (keep: Detail, z: number, w: number, top: number, dx = 0): Ring => [keep, z, w * small, top - 0.028, 0.028, x + side * dx, 0.028]
  const rings = kept(detail, [
    [2, -0.068, 0, 0, 0, x, 0.04],
    ring(1, -0.062, 0.02, 0.066),
    ring(2, -0.04, 0.032, 0.09),
    ring(0, 0, 0.036, 0.1),
    ring(1, 0.035, 0.037, 0.09, 0.001),
    ring(0, 0.075, 0.04, 0.07, 0.003),
    ring(2, 0.12, 0.045, 0.055, 0.004),
    ring(1, 0.165, 0.039, 0.046, 0.001),
    ring(0, 0.188, 0.024, 0.04, -0.003),
    [2, 0.2, 0, 0, 0, x - side * 0.004, 0.022],
  ])
  if (detail === 3) {
    weave.tube([[3, -0.06, 0.04, 0.03, 0.03, x, 0.03], [3, 0.19, 0.04, 0.015, 0.02, x, 0.02]], 4, { slot: SLOT.shoes, skin: [ankle, ankle, 0] }, 'z')
    return
  }
  weave.tube(rings, by(detail, [12, 7, 4, 4]), { slot: SLOT.shoes, skin, round: 0.72, shade: (_x, y) => 0.7 + 0.3 * smooth(0.01, 0.05, y) }, 'z')
  if (detail === 0) {
    weave.tube(
      [[0, -0.071, 0.012 * small, 0.009, 0.009, x, 0.0095], [0, -0.05, 0.033 * small, 0.009, 0.009, x, 0.0095], [0, 0.02, 0.0385 * small, 0.009, 0.009, x, 0.0095], [0, 0.12, 0.0475 * small, 0.009, 0.009, x + side * 0.004, 0.0095], [0, 0.17, 0.04 * small, 0.009, 0.009, x, 0.0095], [0, 0.203, 0.012 * small, 0.009, 0.009, x - side * 0.004, 0.0095]],
      8,
      { slot: SLOT.dark, skin, round: 0.4 },
      'z',
    )
  }
}

export function body(cut: Cut, detail: Detail): THREE.BufferGeometry {
  const weave = new Weave(cut.build)
  torso(weave, cut, detail)
  legs(weave, cut, detail)
  for (const side of [1, -1] as const) arm(weave, cut, side, detail)
  if (detail === 0) collar(weave, cut)
  head(weave, detail)
  return weave.geometry()
}

/* ---- hair ---- */

export type HairStyle = 'crop' | 'swept' | 'tail' | 'plait' | 'loose' | 'bun' | 'cap'
export const HAIR_STYLES: HairStyle[] = ['crop', 'swept', 'tail', 'plait', 'loose', 'bun', 'cap']

/** Where hair ends on the forehead, before the ear and in the neck. */
const HAIRLINE: Record<HairStyle, [front: number, side: number, back: number, thick: number]> = {
  crop: [1.683, 1.622, 1.548, 0.014],
  swept: [1.688, 1.614, 1.54, 0.021],
  tail: [1.69, 1.6, 1.552, 0.013],
  plait: [1.69, 1.598, 1.535, 0.014],
  loose: [1.69, 1.585, 1.5, 0.02],
  bun: [1.69, 1.6, 1.552, 0.013],
  cap: [1.665, 1.622, 1.552, 0.007],
}

/** A peaked cap over short hair, in the colour of the bag: nobody who wears one carries any. */
function cap(weave: Weave, detail: Detail) {
  const rigid = [BONE.head, BONE.head, 0] as const
  weave.tube(
    kept(detail, [
      [2, 1.644, 0.0815, 0.097, 0.1065], [1, 1.672, 0.0825, 0.0965, 0.1065], [0, 1.7, 0.0775, 0.0885, 0.0985],
      [1, 1.727, 0.0645, 0.07, 0.08], [0, 1.747, 0.042, 0.044, 0.053], [2, 1.758, 0, 0, 0, 0, -0.008],
    ]),
    by(detail, [22, 12, 7, 5]),
    { slot: SLOT.bag, skin: rigid, shade: (_x, y) => 0.8 + 0.2 * smooth(1.644, 1.69, y) },
  )
  // The peak bends down at both sides; it is seen from above and from below.
  const steps = by(detail, [10, 6, 3, 2])
  const wide = 1.02
  for (const side of [1, -1]) {
    const angles = Array.from({ length: steps + 1 }, (_, step) => side * wide * (1 - (2 * step) / steps))
    weave.ribbon(angles.map(() => point(0, 0, 0)), point(0, 0, 1), { slot: SLOT.bag, skin: rigid, shade: () => (side > 0 ? 1 : 0.55) }, (p, step) => {
      const angle = angles[step]
      const front = p.z > 0
      const bow = (angle / wide) ** 2
      p.set(
        Math.sin(angle) * (front ? 0.086 : 0.0815),
        1.65 - 0.017 * bow - (front ? 0.014 : 0) - (side > 0 ? 0 : 0.003),
        Math.cos(angle) * 0.0965 + (front ? 0.07 * (1 - bow) ** 0.6 : 0),
      )
    })
  }
}

export function hair(style: HairStyle, detail: Detail): THREE.BufferGeometry {
  const weave = new Weave(style === 'crop' || style === 'swept' || style === 'cap' ? 'broad' : 'slight')
  const [front, beside, back, thick] = HAIRLINE[style]
  const sides = by(detail, [22, 10, 6, 5])
  const rows = by(detail, [8, 4, 2, 2])
  const rigid = [BONE.head, BONE.head, 0] as const
  const lineAt = (angle: number) => {
    const c = Math.cos(angle)
    return c > 0 ? mix(beside, front, smooth(0.15, 0.75, c)) : mix(beside, back, smooth(0.1, 0.7, -c))
  }
  // Rings from the hairline up to the crown; each follows the line at its own share of the way.
  const rings = Array.from({ length: rows + 1 }, (_, row): Ring => [detail, row / rows, row === rows ? 0 : 1, 1, 1])
  weave.tube(rings, sides, {
    slot: SLOT.hair,
    skin: rigid,
    shape: (p, angle) => {
      const share = p.y
      const line = lineAt(angle)
      const y = mix(line, 1.73, share ** 0.85)
      const [w, f, b] = headAt(y)
      const [s, c] = [Math.sin(angle), Math.cos(angle)]
      const full = thick * smooth(-0.15, 0.5, share)
      const puff = style === 'swept' ? 0.012 * smooth(0.2, 0.9, c) * smooth(0.1, 0.6, share) * (1 + 0.5 * s) : 0
      const strand = detail === 0 ? 0.0022 * Math.sin(angle * 9 + share * 5) * (1 - share) : 0
      const out = 0.0025 + full * (1 - 0.35 * share) + puff + strand
      if (share >= 1) p.set(0, 1.73 + thick * 0.8, -0.008)
      else p.set((w + out) * s, y + out * share * 0.9 + puff * 0.8, (c > 0 ? f : b) * c + out * c)
    },
    shade: (_x, y) => 0.7 + 0.3 * smooth(1.55, 1.68, y),
  })
  if (detail === 3) return weave.geometry()
  if (style === 'cap') cap(weave, detail)
  else if (style === 'tail' || style === 'plait') {
    const long = style === 'plait'
    const [top, end, z] = long ? [1.575, 1.12, -0.106] : [1.6, 1.27, -0.118]
    const steps = by(detail, [long ? 14 : 8, 4, 2, 1])
    const path = Array.from({ length: steps + 1 }, (_, step): Ring => {
      const t = step / steps
      const y = mix(end, top, t)
      // A plait is a row of knots; a tail swells below the band.
      const r = long ? (0.011 + 0.0135 * smooth(0, 0.35, t)) * (detail === 0 ? 1 + 0.16 * Math.cos(step * Math.PI) : 1.05) : 0.012 + 0.026 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86)) ** 0.8
      const away = long ? 0.008 * Math.sin(Math.PI * t) : 0.03 * Math.sin(Math.PI * Math.min(1, t * 1.15))
      return [detail, y, step === 0 ? 0 : r * 1.15, r, r, 0, z - away]
    })
    weave.tube([...path, [detail, top + 0.022, 0, 0, 0, 0, z + 0.02]], by(detail, [9, 6, 4, 3]), {
      slot: SLOT.hair,
      skin: (_x, y) => [BONE.head, BONE.tail, smooth(top + 0.01, top - 0.04, y)],
      shade: () => 0.85,
    })
  } else if (style === 'loose') {
    // Falls over the neck to the shoulder blades; lower down it lies on the back.
    weave.tube(
      kept(detail, [
        [2, 1.3, 0, 0, 0, 0, -0.128], [1, 1.315, 0.07, 0.006, 0.02, 0, -0.118], [0, 1.37, 0.092, 0.012, 0.034, 0, -0.112], [2, 1.44, 0.092, 0.018, 0.046, 0, -0.094],
        [0, 1.51, 0.088, 0.03, 0.05, 0, -0.078], [2, 1.58, 0.084, 0.04, 0.054, 0, -0.064], [1, 1.64, 0.05, 0.03, 0.03, 0, -0.06],
      ]),
      by(detail, [14, 8, 5, 3]),
      { slot: SLOT.hair, skin: (_x, y) => [BONE.chest, BONE.head, smooth(1.36, 1.56, y)], shade: (_x, y) => 0.75 + 0.25 * smooth(1.3, 1.5, y) },
    )
  } else if (style === 'bun') {
    weave.tube(
      kept(detail, [[2, 1.572, 0, 0, 0, 0, -0.125], [1, 1.584, 0.028, 0.026, 0.024, 0, -0.127], [2, 1.61, 0.039, 0.034, 0.034, 0, -0.13], [1, 1.636, 0.028, 0.026, 0.024, 0, -0.127], [2, 1.65, 0, 0, 0, 0, -0.12]]),
      by(detail, [10, 6, 4, 3]),
      { slot: SLOT.hair, skin: rigid },
    )
  }
  return weave.geometry()
}

/* ---- bags and what is carried ---- */

const onChest = [BONE.chest, BONE.chest, 0] as const

/** A rucksack with its straps over both shoulders. */
export function rucksack(build: Build, detail: Detail): THREE.BufferGeometry {
  const weave = new Weave(build)
  const cut: Cut = { build, top: 'shirt', sleeves: 'half', legs: 'straight' }
  const slim = build === 'slight' ? 0.9 : 1
  const z = -0.2
  weave.tube(
    kept(detail, [
      [2, 1.005, 0, 0, 0, 0, z], [1, 1.012, 0.1 * slim, 0.055, 0.05, 0, z], [2, 1.045, 0.135 * slim, 0.075, 0.075, 0, z], [0, 1.15, 0.143 * slim, 0.082, 0.09, 0, z],
      [1, 1.27, 0.14 * slim, 0.082, 0.085, 0, z], [2, 1.38, 0.122 * slim, 0.076, 0.062, 0, z], [1, 1.425, 0.085 * slim, 0.05, 0.035, 0, z + 0.006], [2, 1.437, 0, 0, 0, 0, z + 0.01],
    ]),
    by(detail, [16, 9, 5, 4]),
    { slot: SLOT.bag, skin: onChest, round: 0.62, shade: (_x, y) => 0.75 + 0.25 * smooth(1.0, 1.2, y) },
  )
  if (detail === 0) {
    // The outer pocket.
    weave.tube(
      [[0, 1.03, 0, 0, 0, 0, z - 0.07], [0, 1.04, 0.09 * slim, 0.02, 0.028, 0, z - 0.07], [0, 1.12, 0.105 * slim, 0.02, 0.038, 0, z - 0.07], [0, 1.2, 0.1 * slim, 0.02, 0.03, 0, z - 0.07], [0, 1.215, 0, 0, 0, 0, z - 0.07]],
      12,
      { slot: SLOT.bag, skin: onChest, round: 0.6, shade: (_x, y) => 0.7 + 0.3 * smooth(1.03, 1.2, y) },
    )
  }
  if (detail > 1) return weave.geometry()
  const over = 0.009
  const lay = (p: THREE.Vector3, step: number) => {
    // The first two and the last three steps are free of the body.
    if (step === 2) p.y = shoulderTop(cut, p.x) + over
    else if (step < 2) p.z = torsoFace(cut, p.x, p.y, -1) - over
    else if (step > 2 && step < 4 + heights.length) p.z = torsoFace(cut, p.x, Math.min(p.y, 1.45), 1) + over
  }
  const heights = detail === 0 ? [1.4, 1.355, 1.3, 1.24, 1.18, 1.12] : [1.38, 1.27, 1.14]
  for (const side of [1, -1]) {
    const x = side * 0.09 * slim
    weave.ribbon(
      [
        point(x * 0.92, 1.38, 0), point(x * 0.95, 1.435, 0), point(x, 1.475, -0.015), point(x * 1.02, 1.445, 0),
        ...heights.map((y, i) => point(x * (1.03 + 0.42 * (i / heights.length) ** 2), y, 0)),
        point(x * 1.78, 1.065, 0.05), point(x * 1.86, 1.045, -0.045), point(x * 1.45, 1.04, -0.125),
      ],
      point(0.021, 0, 0),
      { slot: SLOT.bag, skin: onChest, shade: () => 0.85 },
      lay,
    )
  }
  return weave.geometry()
}

/** A bag at the hip on a strap across the body. */
export function satchel(build: Build, detail: Detail): THREE.BufferGeometry {
  const weave = new Weave(build)
  const cut: Cut = { build, top: 'shirt', sleeves: 'half', legs: 'straight' }
  const hips = [BONE.hips, BONE.hips, 0] as const
  weave.tube(
    kept(detail, [[2, 0.78, 0, 0, 0, 0.225, -0.02], [1, 0.785, 0.03, 0.1, 0.1, 0.225, -0.02], [2, 0.82, 0.042, 0.128, 0.128, 0.225, -0.02], [1, 0.95, 0.04, 0.128, 0.128, 0.222, -0.02], [2, 1.0, 0.022, 0.118, 0.118, 0.215, -0.02], [2, 1.006, 0, 0, 0, 0.215, -0.02]]),
    by(detail, [14, 8, 4, 4]),
    { slot: SLOT.bag, skin: hips, round: 0.6, shade: (_x, y) => 0.75 + 0.25 * smooth(0.78, 0.92, y) },
  )
  if (detail > 1) return weave.geometry()
  const steps = detail === 0 ? 9 : 4
  const skin = (_x: number, y: number): Skin => [BONE.hips, BONE.chest, smooth(0.98, 1.15, y)]
  for (const side of [1, -1] as const) {
    // From the right shoulder down to the left hip, over the chest and again over the back.
    const path = Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps
      const [x, y] = [mix(-0.082, 0.19, t), mix(1.452, 1.0, t ** 0.94)]
      return point(x, y, 0)
    })
    weave.ribbon(side > 0 ? path : path.reverse(), point(0.014 * 0.86, 0.014 * 0.5, 0), { slot: SLOT.bag, skin, shade: () => 0.85 }, (p) => {
      p.z = torsoFace(cut, p.x, p.y, side) + side * 0.009
    })
  }
  weave.ribbon([point(-0.082, 1.452, torsoFace(cut, -0.082, 1.452, -1) - 0.007), point(-0.082, 1.474, -0.012), point(-0.082, 1.452, torsoFace(cut, -0.082, 1.452, 1) + 0.007)], point(0.014, 0, 0), { slot: SLOT.bag, skin: onChest })
  return weave.geometry()
}

/** A long scarf laid round the neck with both ends down the front. */
export function scarf(detail: Detail): THREE.BufferGeometry {
  const weave = new Weave('slight')
  const cut: Cut = { build: 'slight', top: 'kurta', sleeves: 'half', legs: 'slim' }
  const heights = by(detail, [[1.44, 1.38, 1.31, 1.24, 1.17, 1.1, 1.02, 0.94, 0.85], [1.43, 1.3, 1.15, 0.85], [1.4, 0.88], [1.4, 0.88]])
  for (const side of [1, -1]) {
    const x = (y: number) => side * mix(0.085, 0.062, smooth(1.0, 1.4, y))
    weave.ribbon(
      [
        point(side * 0.03, 1.44, -0.086), point(side * 0.075, 1.474, -0.03),
        ...heights.map((y) => point(x(y), y, 0)),
      ],
      point(0.036, 0, 0),
      { slot: SLOT.trim, skin: (_x, y) => torsoSkin(0, y), shade: (_x, y) => 0.8 + 0.2 * smooth(0.85, 1.2, y) },
      (p, step) => {
        // Hangs free from the bust down.
        if (step > 1) p.z = Math.max(torsoFace(cut, p.x, p.y, 1), torsoFace(cut, p.x, 1.24, 1) - 0.02 * smooth(1.2, 1.0, p.y) + (p.y > 1.24 ? -1 : 0)) + 0.015
      },
    )
  }
  return weave.geometry()
}

/** The card students wear on a band round the neck. */
export function idCard(build: Build): THREE.BufferGeometry {
  const weave = new Weave(build)
  const cut: Cut = { build, top: 'shirt', sleeves: 'half', legs: 'straight' }
  const heights = [1.455, 1.4, 1.33, 1.26, 1.2]
  for (const side of [1, -1]) {
    weave.ribbon(
      heights.map((y, i) => {
        const x = side * mix(0.066, 0.004, i / (heights.length - 1))
        return point(x, y, 0)
      }),
      point(0.006, 0, 0),
      { slot: SLOT.trim, skin: onChest },
      (p) => {
        p.z = torsoFace(cut, p.x, p.y, 1) + 0.011
      },
    )
  }
  const face = torsoFace(cut, 0, 1.15, 1) + 0.018
  weave.box(0.056, 0.086, 0.003, 0, 1.152, face, onChest, SLOT.pale)
  return weave.geometry()
}

/** A phone in the right or left hand. */
export function phone(build: Build, side: 1 | -1): THREE.BufferGeometry {
  const weave = new Weave(build)
  const hand = side > 0 ? BONE.handL : BONE.handR
  const [x, y, z] = JOINTS[build][hand]
  weave.box(0.0095, 0.148, 0.071, x - side * 0.026, y - 0.095, z + 0.012, [hand, hand, 0], SLOT.dark)
  weave.box(0.001, 0.136, 0.064, x - side * 0.0315, y - 0.095, z + 0.012, [hand, hand, 0], SLOT.screen)
  return weave.geometry()
}

/** A notebook held in one arm. */
export function notebook(build: Build, side: 1 | -1): THREE.BufferGeometry {
  const weave = new Weave(build)
  const hand = side > 0 ? BONE.handL : BONE.handR
  const [x, y, z] = JOINTS[build][hand]
  weave.box(0.024, 0.21, 0.29, x - side * 0.034, y - 0.02, z - 0.02, [hand, hand, 0], SLOT.bag, SLOT.bag)
  return weave.geometry()
}
