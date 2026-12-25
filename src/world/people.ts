/**
 * Rounded little people. Every body part is in one geometry and is posed in the vertex shader, so
 * any number of them is one instanced draw call. Each faces local +Z with feet at y = 0.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export interface PersonLook {
  shirt: string
  trousers: string
  skin: string
  hair: string
  /** null for no bag */
  bag: string | null
  hairStyle: 'short' | 'long'
  /** a long kurta-style top over the trousers */
  longTop: boolean
  /** overall size, 1 is about 1.73 m */
  height: number
}

export type PoseKind = 'walk' | 'stand' | 'sit' | 'ride' | 'cycle'

export interface PersonPose {
  x: number
  z: number
  /** 0 faces -Z, positive turns east */
  heading: number
  /** stride angle in radians */
  phase: number
  /** 0 standing, 1 walking */
  amount: number
  /** ground height, or the seat height when riding or cycling */
  y?: number
  kind?: PoseKind
}

export const STUDENT_LOOK: PersonLook = {
  shirt: '#2f86c8',
  trousers: '#2b3a4d',
  skin: '#c68a62',
  hair: '#1e1714',
  bag: '#ee8a24',
  hairStyle: 'short',
  longTop: false,
  height: 1,
}

const SHIRTS = ['#f4f1ea', '#e8ecf2', '#2f86c8', '#c8413b', '#8fb3d9', '#f2b134', '#4c9f70', '#8e5aa8', '#d64f7f', '#2e9c9c', '#37424f']
const TROUSERS = ['#2b3a4d', '#20242a', '#5a4a3b', '#3f5f8a', '#33373b', '#8b7a5e']
const SKINS = ['#c68a62', '#a96f4b', '#8d5a3a', '#d9a47c', '#b57c55']
const HAIRS = ['#1e1714', '#120f0e', '#2c1f18', '#3a2a20']
const BAGS = ['#ee8a24', '#31415c', '#7a2e3a', '#2f6b4f', '#1f1f23', null]

/** A repeatable variant: the same index always dresses the same way. */
export function personLook(index: number): PersonLook {
  const roll = (salt: number) => {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const pick = <T,>(list: T[], salt: number) => list[Math.floor(roll(salt) * list.length)]
  const long = roll(6) < 0.45
  return {
    shirt: pick(SHIRTS, 1),
    trousers: pick(TROUSERS, 2),
    skin: pick(SKINS, 3),
    hair: pick(HAIRS, 4),
    bag: pick(BAGS, 5),
    hairStyle: long ? 'long' : 'short',
    longTop: long && roll(7) < 0.7,
    height: 0.93 + roll(8) * 0.11,
  }
}

/** `fine` for the one student beside the camera, `coarse` for people nearby, `far` for the rest. */
export type PeopleDetail = 'fine' | 'coarse' | 'far'

const HIP_Y = 0.8
const KNEE_Y = 0.43
const SHOULDER_Y = 1.31
const HIP_X = 0.1
const SHOULDER_X = 0.24

/** Body parts the shader moves or hides. Even limbs are on the left. */
const PART = { body: 0, longHair: 1, kurta: 2, bag: 3, thigh: 4, shin: 6, arm: 8 }
const SLOT = { shirt: 0, trousers: 1, skin: 2, hair: 3, bag: 4, dark: 5 }

function piece(source: THREE.BufferGeometry, part: number, slot: number): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  geometry.deleteAttribute('uv')
  geometry.clearGroups()
  const count = geometry.getAttribute('position').count
  const data = new Float32Array(count * 2)
  for (let index = 0; index < count; index += 1) data.set([part, slot], index * 2)
  geometry.setAttribute('aPart', new THREE.BufferAttribute(data, 2))
  return geometry
}

/** Leaves out the triangles that lathes and spheres fold to a line at their poles. */
function trimmed(source: THREE.BufferGeometry, skip: (corner: number) => boolean = () => false): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const positions = geometry.getAttribute('position')
  const keep: number[] = []
  for (let corner = 0; corner < positions.count; corner += 3) {
    a.fromBufferAttribute(positions, corner)
    b.fromBufferAttribute(positions, corner + 1)
    c.fromBufferAttribute(positions, corner + 2)
    if (!skip(corner) && new THREE.Triangle(a, b, c).getArea() > 1e-7) keep.push(corner, corner + 1, corner + 2)
  }
  for (const name of Object.keys(geometry.attributes)) {
    const { array, itemSize } = geometry.getAttribute(name)
    const data = new Float32Array(keep.length * itemSize)
    keep.forEach((from, to) => {
      for (let i = 0; i < itemSize; i += 1) data[to * itemSize + i] = array[from * itemSize + i]
    })
    geometry.setAttribute(name, new THREE.BufferAttribute(data, itemSize))
  }
  return geometry
}

const lathe = (profile: [number, number][], segments: number, depth: number) =>
  trimmed(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments).scale(1, 1, depth))

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

/** A box without its front face, which lies against the body. */
const onBack = (w: number, h: number, d: number, y: number, z: number) =>
  trimmed(box(w, h, d, 0, y, z), (corner) => corner >= 24 && corner < 30)

/** A limb piece standing between two heights: a capsule up close, a plain tube further off. */
function limb(top: number, bottom: number, x: number, radius: number, fine: boolean, sides = 5): THREE.BufferGeometry {
  const middle = (top + bottom) / 2
  const length = top - bottom
  const geometry = fine
    ? new THREE.CapsuleGeometry(radius, Math.max(0.02, length - radius), 2, 7)
    : new THREE.CylinderGeometry(radius * 1.05, radius * 0.85, length, sides, 1, true)
  return geometry.translate(x, middle, 0)
}

function figure(detail: 'fine' | 'coarse'): THREE.BufferGeometry[] {
  const fine = detail === 'fine'
  const around = fine ? 12 : 6
  const head = trimmed(new THREE.SphereGeometry(0.138, fine ? 14 : 7, fine ? 10 : 5).scale(0.98, 1.03, 0.98))
  const cap = trimmed(
    new THREE.SphereGeometry(0.149, fine ? 14 : 7, fine ? 6 : 3, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.45),
  ).translate(0, 1.582, -0.01)
  const parts = [
    piece(lathe([[0, 0.7], [0.17, 0.76], [0.17, 0.87]], around, 0.72), PART.body, SLOT.trousers),
    piece(
      lathe(
        fine
          ? [[0.17, 0.87], [0.164, 0.98], [0.2, 1.18], [0.205, 1.29], [0.15, 1.38], [0.07, 1.42], [0, 1.43]]
          : [[0.17, 0.87], [0.165, 1], [0.205, 1.25], [0.13, 1.39], [0, 1.43]],
        around,
        0.72,
      ),
      PART.body,
      SLOT.shirt,
    ),
    piece(head.translate(0, 1.57, 0), PART.body, SLOT.skin),
    piece(cap, PART.body, SLOT.hair),
    piece(
      fine
        ? new THREE.CapsuleGeometry(0.084, 0.22, 2, 8).scale(1.25, 1, 0.6).translate(0, 1.43, -0.1)
        : onBack(0.21, 0.3, 0.08, 1.44, -0.105),
      PART.longHair,
      SLOT.hair,
    ),
    piece(
      lathe(fine ? [[0.255, 0.52], [0.2, 0.72], [0.178, 0.9], [0.174, 0.96]] : [[0.25, 0.52], [0.176, 0.95]], around, 0.75),
      PART.kurta,
      SLOT.shirt,
    ),
    piece(
      fine
        ? new THREE.CapsuleGeometry(0.12, 0.16, 2, 8).scale(1.3, 1, 0.7).translate(0, 1.1, -0.21)
        : onBack(0.31, 0.38, 0.15, 1.1, -0.21),
      PART.bag,
      SLOT.bag,
    ),
  ]
  if (fine) {
    parts.push(piece(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 8, 1, true).translate(0, 1.43, 0), PART.body, SLOT.skin))
    for (const x of [-0.046, 0.046]) {
      parts.push(piece(new THREE.SphereGeometry(0.017, 6, 4).translate(x, 1.585, 0.127), PART.body, SLOT.dark))
    }
  }
  for (const side of [-1, 1]) {
    const right = side > 0 ? 1 : 0
    const hip = side * HIP_X
    const shoulder = side * SHOULDER_X
    parts.push(
      piece(limb(HIP_Y + 0.02, KNEE_Y, hip, 0.082, fine), PART.thigh + right, SLOT.trousers),
      piece(limb(KNEE_Y + 0.02, 0.07, hip, 0.068, fine), PART.shin + right, SLOT.trousers),
      piece(
        fine
          ? new THREE.SphereGeometry(0.09, 8, 6).scale(0.95, 0.68, 1.55).translate(hip, 0.062, 0.05)
          : box(0.13, 0.1, 0.25, hip, 0.052, 0.045),
        PART.shin + right,
        SLOT.dark,
      ),
      piece(limb(SHOULDER_Y + 0.05, SHOULDER_Y - 0.24, shoulder, 0.064, fine), PART.arm + right, SLOT.shirt),
      piece(limb(SHOULDER_Y - 0.22, SHOULDER_Y - 0.55, shoulder, 0.048, fine, 4), PART.arm + right, SLOT.skin),
    )
    // A flat palm: wider front to back than side to side, as a hanging hand is.
    const hand = fine ? new THREE.SphereGeometry(0.05, 6, 5) : new THREE.OctahedronGeometry(0.052)
    parts.push(piece(hand.scale(0.6, 1.25, 0.95).translate(shoulder, SHOULDER_Y - 0.59, 0), PART.arm + right, SLOT.skin))
  }
  return parts
}

/** Forty-four triangles: legs that still swing, a body and a head. */
function silhouette(): THREE.BufferGeometry[] {
  return [
    piece(box(0.13, HIP_Y, 0.16, -HIP_X, HIP_Y / 2, 0), PART.thigh, SLOT.trousers),
    piece(box(0.13, HIP_Y, 0.16, HIP_X, HIP_Y / 2, 0), PART.thigh + 1, SLOT.trousers),
    piece(box(0.4, 0.62, 0.23, 0, 1.11, 0), PART.body, SLOT.shirt),
    piece(new THREE.OctahedronGeometry(0.15).translate(0, 1.58, 0), PART.body, SLOT.skin),
  ]
}

const number = (value: number) => value.toFixed(3)

function peopleMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aPart;
        attribute vec4 aPose; // hips left and right, knees left and right
        attribute vec4 aArms; // arms left and right, extras worn, bag colour
        attribute vec4 aTints; // shirt, trousers, skin, hair
        varying vec3 vTint;
        vec3 turnX(vec3 v, float a) {
          float c = cos(a);
          float s = sin(a);
          return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
        }
        vec3 unpackTint(float packed) {
          float r = floor(packed / 65536.0);
          float g = floor((packed - r * 65536.0) / 256.0);
          float b = packed - r * 65536.0 - g * 256.0;
          return pow(vec3(r, g, b) / 255.0, vec3(2.2));
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float part = aPart.x;
        float swing = 0.0;
        float bend = 0.0;
        vec3 pivot = vec3(0.0);
        if (part > 3.5) {
          bool right = mod(part, 2.0) > 0.5;
          if (part < 7.5) {
            swing = right ? aPose.y : aPose.x;
            if (part > 5.5) bend = right ? aPose.w : aPose.z;
            pivot = vec3(right ? ${number(HIP_X)} : -${number(HIP_X)}, ${number(HIP_Y)}, 0.0);
          } else {
            swing = right ? aArms.y : aArms.x;
            pivot = vec3(right ? ${number(SHOULDER_X)} : -${number(SHOULDER_X)}, ${number(SHOULDER_Y)}, 0.0);
          }
          objectNormal = turnX(turnX(objectNormal, bend), swing);
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (part > 3.5) {
          if (bend != 0.0) {
            vec3 kneeAt = vec3(pivot.x, ${number(KNEE_Y)}, 0.0);
            transformed = kneeAt + turnX(transformed - kneeAt, bend);
          }
          transformed = pivot + turnX(transformed - pivot, swing);
        } else if (part > 0.5) {
          // Long hair, kurta and bag are only worn by some; the rest fold to a point.
          float worn = part < 1.5 ? 1.0 : part < 2.5 ? 2.0 : 4.0;
          if (mod(floor(aArms.z / worn), 2.0) < 0.5) transformed = vec3(0.0, 1.0, 0.0);
        }
        float slot = aPart.y;
        vTint = slot < 0.5 ? unpackTint(aTints.x) : slot < 1.5 ? unpackTint(aTints.y) : slot < 2.5 ? unpackTint(aTints.z)
          : slot < 3.5 ? unpackTint(aTints.w) : slot < 4.5 ? unpackTint(aArms.w) : vec3(0.012);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;')
  }
  material.customProgramCacheKey = () => 'people'
  return material
}

const tintCache = new Map<string, number>()
/** An sRGB hex colour as one whole number, which a float attribute holds exactly. */
function packed(hex: string): number {
  let value = tintCache.get(hex)
  if (value === undefined) tintCache.set(hex, (value = parseInt(hex.slice(1), 16)))
  return value
}

export interface People {
  mesh: THREE.InstancedMesh
  /** forget everyone before placing this frame's people */
  reset: () => void
  add: (look: PersonLook, pose: PersonPose) => void
  commit: () => void
  dispose: () => void
}

/** Room for `capacity` people. */
export function createPeople(capacity: number, detail: PeopleDetail): People {
  const parts = detail === 'far' ? silhouette() : figure(detail)
  const geometry = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  const attribute = (name: string) => {
    const data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    data.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, data)
    return data
  }
  const pose = attribute('aPose')
  const arms = attribute('aArms')
  const tints = attribute('aTints')
  const material = peopleMaterial()
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.name = `people-${detail}`
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false

  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  let count = 0

  return {
    mesh,
    reset() {
      count = 0
    },
    add(look, at) {
      if (count >= capacity) return
      const kind = at.kind ?? 'walk'
      const ground = at.y ?? 0
      let hipL = 0
      let hipR = 0
      let kneeL = 0
      let kneeR = 0
      let armL = 0
      let armR = 0
      let y = ground
      if (kind === 'walk') {
        const swing = Math.sin(at.phase) * 0.55 * at.amount
        hipL = -swing
        hipR = swing
        // A knee bends while its leg comes forward.
        kneeL = Math.max(0, Math.cos(at.phase)) * 0.9 * at.amount
        kneeR = Math.max(0, -Math.cos(at.phase)) * 0.9 * at.amount
        armL = swing * 0.75
        armR = -swing * 0.75
        y += Math.abs(Math.cos(at.phase)) * 0.045 * at.amount
      } else if (kind === 'sit') {
        // On the ground with knees drawn up, arms resting forward on them.
        hipL = hipR = -2.2
        kneeL = kneeR = 2.6
        armL = armR = -0.9
        y += 0.14 - HIP_Y * look.height
      } else if (kind === 'ride') {
        hipL = hipR = -1.4
        kneeL = kneeR = 1.3
        armL = armR = -0.95
        y += 0.07 - HIP_Y * look.height
      } else if (kind === 'cycle') {
        // Legs further down than on an engine seat, turning opposite each other.
        const turn = Math.sin(at.phase) * 0.28
        hipL = -0.95 + turn
        hipR = -0.95 - turn
        kneeL = 0.95 - turn * 1.3
        kneeR = 0.95 + turn * 1.3
        armL = armR = -0.8
        y += 0.07 - HIP_Y * look.height
      }
      rotation.setFromAxisAngle(up, Math.PI - at.heading)
      matrix.compose(position.set(at.x, y, at.z), rotation, scale.setScalar(look.height))
      mesh.setMatrixAt(count, matrix)
      pose.setXYZW(count, hipL, hipR, kneeL, kneeR)
      const worn = (look.hairStyle === 'long' ? 1 : 0) + (look.longTop ? 2 : 0) + (look.bag ? 4 : 0)
      arms.setXYZW(count, armL, armR, worn, packed(look.bag ?? look.shirt))
      tints.setXYZW(count, packed(look.shirt), packed(look.trousers), packed(look.skin), packed(look.hair))
      count += 1
    },
    commit() {
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      for (const data of [pose, arms, tints]) data.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}

/** Triangles each person of a level of detail costs, for the draw budget. */
export const triangles = (people: People) => (people.mesh.geometry.getAttribute('position').count / 3) * people.mesh.count
