/** Draws any number of people in one draw call, each posed by its own figure and dressed by its look. */
import * as THREE from 'three'
import { lend } from '../lend'
import { patchMaterial } from '../materials/patch'
import { body, CUTS, DETAILS, hair, HAIR_STYLES, idCard, notebook, phone, rucksack, satchel, scarf, SLOT, type Detail } from './body'
import { posed, type Figure } from './figure'
import type { PersonLook } from './looks'
import { PARTS, peoplePatch, peopleShade, PER_ROW, POSE_WIDTH } from './peopleShader'
import { BONE_COUNT, type Build } from './skeleton'

/** Dark things, pale things and lit screens look the same on everybody. */
const FIXED = { [SLOT.dark]: 0x17181b, [SLOT.pale]: 0xf0efe8, [SLOT.screen]: 0x8fb4d8 }
const PATTERNS: PersonLook['pattern'][] = ['plain', 'stripes', 'checks', 'print', 'badge']
/** The bone whose fourth value tells the pattern. */
const PATTERN_COLUMN = 11
/** Numbers in a row of the pose texture. */
const ROW = POSE_WIDTH * PER_ROW * 4

const packed = (hex: string) => parseInt(hex.slice(1), 16)

/** The fourth values of a person's joints, one for each bone. */
const wears = new Map<PersonLook, number[]>()
function wearOf(look: PersonLook): number[] {
  let values = wears.get(look)
  if (!values) {
    values = Array.from({ length: BONE_COUNT }, () => 0)
    values[SLOT.top] = packed(look.top)
    values[SLOT.trousers] = packed(look.trousers)
    values[SLOT.skin] = packed(look.skin)
    values[SLOT.hair] = packed(look.hair)
    values[SLOT.bag] = packed(look.bag)
    values[SLOT.shoes] = packed(look.shoes)
    values[SLOT.trim] = packed(look.trim)
    for (const [slot, color] of Object.entries(FIXED)) values[Number(slot)] = color
    values[PATTERN_COLUMN] = PATTERNS.indexOf(look.pattern)
    wears.set(look, values)
  }
  return values
}

type Shapes = ReturnType<typeof shapes>
/** Every shape once, with its number in the mesh. */
function shapes(add: (geometry: THREE.BufferGeometry) => number) {
  const builds: Build[] = ['broad', 'slight']
  const each = <T,>(make: (detail: Detail) => T) => DETAILS.map(make)
  const both = <T,>(make: (build: Build) => T) => Object.fromEntries(builds.map((build) => [build, make(build)])) as Record<Build, T>
  return {
    body: CUTS.map((cut) => each((detail) => add(body(cut, detail)))),
    hair: Object.fromEntries(HAIR_STYLES.map((style) => [style, each((detail) => (detail < 3 ? add(hair(style, detail)) : -1))])),
    rucksack: both((build) => each((detail) => (detail < 3 ? add(rucksack(build, detail)) : -1))),
    satchel: both((build) => each((detail) => (detail < 3 ? add(satchel(build, detail)) : -1))),
    scarf: each((detail) => (detail < 3 ? add(scarf(detail)) : -1)),
    card: both((build) => add(idCard(build))),
    phone: both((build) => [add(phone(build, 1)), add(phone(build, -1))]),
    book: both((build) => [add(notebook(build, 1)), add(notebook(build, -1))]),
  }
}

const matrix = new THREE.Matrix4()
const place = new THREE.Vector3()
const scale = new THREE.Vector3()
const turn = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

/** The joints of everybody are in the texture `pose`. */
export const peopleMaterials = (pose: THREE.IUniform) => ({
  seen: patchMaterial(new THREE.MeshStandardMaterial(), peoplePatch(pose)),
  shade: patchMaterial(new THREE.MeshDepthMaterial(), peopleShade(pose)),
})

export class People {
  readonly mesh: THREE.BatchedMesh
  /** triangles drawn since the last `reset`, shadows not counted */
  triangles = 0
  private readonly shapes: Shapes
  private readonly data: Float32Array
  private readonly pose: THREE.DataTexture
  private readonly capacity: number
  private readonly sizes: number[]
  private readonly material: THREE.MeshStandardMaterial
  private readonly shade: THREE.MeshDepthMaterial
  private count = 0
  private shown = 0

  constructor(capacity: number) {
    this.capacity = capacity
    const rows = Math.ceil(capacity / PER_ROW)
    this.data = new Float32Array(ROW * rows)
    this.pose = new THREE.DataTexture(this.data, POSE_WIDTH * PER_ROW, rows, THREE.RGBAFormat, THREE.FloatType)
    this.pose.needsUpdate = true
    const { seen, shade } = peopleMaterials({ value: this.pose })
    this.material = seen
    this.shade = shade
    const { mesh, shapes, sizes } = this.pack()
    this.shapes = shapes
    this.sizes = sizes
    // A batch looks at its index in every picture, for the size of one number.
    lend(() => ({ people: this.pack().mesh.geometry }), ['index'], { people: mesh.geometry })
    for (let id = 0; id < capacity * PARTS; id += 1) {
      mesh.addInstance(0)
      mesh.setVisibleAt(id, false)
    }
    mesh.name = 'people'
    mesh.customDepthMaterial = this.shade
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.moves = true
    // They are added nearest first.
    mesh.sortObjects = false
    mesh.frustumCulled = false
    mesh.visible = false
    this.mesh = mesh
  }

  /** All shapes in one mesh, with the number of triangles in each. */
  private pack() {
    const all: THREE.BufferGeometry[] = []
    const numbers = shapes((geometry) => all.push(geometry) - 1)
    const sum = (read: (geometry: THREE.BufferGeometry) => number) => all.reduce((total, geometry) => total + read(geometry), 0)
    const mesh = new THREE.BatchedMesh(this.capacity * PARTS, sum((g) => g.getAttribute('position').count), sum((g) => g.index?.count ?? 0), this.material)
    for (const geometry of all) mesh.addGeometry(geometry)
    return { mesh, shapes: numbers, sizes: all.map((geometry) => (geometry.index?.count ?? 0) / 3) }
  }

  /** Forgets everyone before this picture's people are added. */
  reset() {
    this.count = 0
    this.triangles = 0
  }

  /** Triangles of a person at a level of detail. */
  cost(look: PersonLook, detail: Detail): number {
    let sum = this.sizes[this.shapes.body[look.cut][detail]]
    if (detail < 3) {
      sum += this.sizes[this.shapes.hair[look.hairStyle][detail]]
      if (look.bagKind !== 'none') sum += this.sizes[this.shapes[look.bagKind].broad[detail]]
    }
    return sum
  }

  /** Adds a person standing at a place and facing `heading`; the figure must have been moved there. */
  add(figure: Figure, look: PersonLook, x: number, y: number, z: number, heading: number, detail: Detail) {
    figure.pose()
    turn.setFromAxisAngle(UP, Math.PI - heading)
    this.put(figure, look, matrix.compose(place.set(x, y, z), turn, scale.setScalar(figure.size)), detail)
  }

  /** Adds someone on or in a vehicle whose transform is `frame`; the figure must have been seated there. */
  ride(figure: Figure, look: PersonLook, frame: THREE.Matrix4, detail: Detail) {
    this.put(figure, look, matrix.copy(frame).scale(scale.setScalar(figure.size)), detail)
  }

  /** Adds a person whose joints are in `posed`. */
  private put(figure: Figure, look: PersonLook, frame: THREE.Matrix4, detail: Detail) {
    if (this.count >= this.capacity) return
    const { data, shapes } = this
    const wear = wearOf(look)
    let at = this.count * POSE_WIDTH * 4
    for (let bone = 0; bone < BONE_COUNT; bone += 1, at += 8) {
      const turned = posed.turns[bone]
      const joint = posed.joints[bone]
      data[at] = turned.x
      data[at + 1] = turned.y
      data[at + 2] = turned.z
      data[at + 3] = turned.w
      data[at + 4] = joint.x
      data[at + 5] = joint.y
      data[at + 6] = joint.z
      data[at + 7] = wear[bone]
    }
    const { build } = figure
    const near = detail < 2
    const hand = figure.busyHand
    const first = this.count * PARTS
    this.part(first, shapes.body[look.cut][detail], frame)
    this.part(first + 1, detail < 3 ? shapes.hair[look.hairStyle][detail] : -1, frame)
    this.part(first + 2, look.bagKind === 'none' ? -1 : shapes[look.bagKind][build][detail], frame)
    this.part(first + 3, near && look.card ? shapes.card[build] : look.scarf ? shapes.scarf[detail] : -1, frame)
    this.part(first + 4, near && hand ? shapes[hand.thing][build][hand.side > 0 ? 0 : 1] : -1, frame)
    this.count += 1
  }

  /** One of the `PARTS` of somebody; -1 for nothing. */
  private part(id: number, shape: number, frame: THREE.Matrix4) {
    const { mesh } = this
    mesh.setVisibleAt(id, shape >= 0)
    if (shape < 0) return
    mesh.setGeometryIdAt(id, shape)
    mesh.setMatrixAt(id, frame)
    this.triangles += this.sizes[shape]
  }

  commit() {
    const { mesh, count } = this
    for (let id = count * PARTS; id < this.shown * PARTS; id += 1) mesh.setVisibleAt(id, false)
    this.shown = count
    mesh.visible = count > 0
    if (count === 0) return
    // Only the rows in use travel to the graphics card, each in one go.
    this.pose.clearUpdateRanges()
    for (let at = 0; at < count * POSE_WIDTH * 4; at += ROW) this.pose.addUpdateRange(at, Math.min(ROW, count * POSE_WIDTH * 4 - at))
    this.pose.needsUpdate = true
  }

  dispose() {
    this.mesh.dispose()
    this.pose.dispose()
    this.material.dispose()
    this.shade.dispose()
  }
}
