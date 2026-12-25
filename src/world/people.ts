/**
 * Rounded little people, drawn as one instanced mesh per body part so that a whole crowd costs the
 * same draw calls as one student. Each faces local +Z with feet at y = 0.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { contactShade } from './textures'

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
  /** overall size, 1 is about 1.7 m */
  height: number
}

export interface PersonPose {
  x: number
  z: number
  /** 0 faces -Z, positive turns east */
  heading: number
  /** stride angle in radians */
  phase: number
  /** 0 standing, 1 walking */
  amount: number
  y?: number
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

const SHIRTS = ['#2f86c8', '#e4572e', '#f2b134', '#4c9f70', '#8e5aa8', '#f4f1ea', '#d64f7f', '#2e9c9c', '#c8413b', '#6c7fd1']
const TROUSERS = ['#2b3a4d', '#20242a', '#5a4a3b', '#3f5f8a', '#6b6f63', '#8b7a5e']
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
    longTop: long && roll(7) < 0.6,
    height: 0.93 + roll(8) * 0.13,
  }
}

/** Gives a geometry a flat vertex colour: white takes the person's colour, grey darkens it. */
function shaded(source: THREE.BufferGeometry, value: number): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  geometry.deleteAttribute('uv')
  const colors = new Float32Array(geometry.getAttribute('position').count * 3).fill(value)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  return merged
}


const HIP_Y = 0.78
const SHOULDER_Y = 1.3

/** `fine` for the one student close to the camera; crowds use about half the triangles. */
function partGeometries(fine: boolean) {
  const capsule = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, fine ? 2 : 1, fine ? 7 : 4)
  const ball = (radius: number, width: number, height: number) =>
    new THREE.SphereGeometry(radius, fine ? width : Math.max(4, Math.round(width * 0.6)), fine ? height : Math.max(3, Math.round(height * 0.65)))
  const cap = () =>
    new THREE.SphereGeometry(0.19, fine ? 12 : 7, fine ? 6 : 3, 0, Math.PI * 2, 0, Math.PI * 0.55)
      .rotateX(-0.42)
      .translate(0, 1.585, -0.012)
  const lathe = (profile: [number, number][], depth: number) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), fine ? 10 : 6).scale(1, 1, depth)
  return {
    // Legs and arms hang from their joint at the origin.
    leg: merge([
      shaded(capsule(0.095, 0.56).translate(0, -0.36, 0), 1),
      shaded((fine ? ball(0.11, 7, 5) : new THREE.BoxGeometry(0.2, 0.16, 0.32)).scale(0.95, 0.65, 1.5).translate(0, -0.72, 0.05), 0.12),
    ]),
    sleeve: shaded(capsule(0.078, 0.17).translate(0, -0.11, 0), 1),
    arm: merge([
      shaded(capsule(0.053, 0.27).translate(0, -0.37, 0), 1),
      shaded((fine ? ball(0.067, 6, 5) : new THREE.BoxGeometry(0.11, 0.12, 0.11)).translate(0, -0.56, 0), 1),
    ]),
    torso: shaded(
      lathe(
        [[0, 0.7], [0.19, 0.74], [0.18, 0.92], [0.215, 1.14], [0.225, 1.27], [0.17, 1.37], [0.07, 1.41], [0, 1.42]],
        0.72,
      ),
      1,
    ),
    kurta: shaded(lathe([[0.275, 0.5], [0.22, 0.7], [0.19, 0.94], [0.2, 1.0]], 0.75), 0.9),
    head: merge([
      shaded(ball(0.175, 12, 9).scale(0.95, 1.05, 0.95).translate(0, 1.57, 0), 1),
      shaded(new THREE.CylinderGeometry(0.06, 0.065, 0.1, 7, 1, true).translate(0, 1.43, 0), 0.85),
    ]),
    eyes: merge(
      [-0.06, 0.06].map((x) => shaded(ball(0.022, 5, 4).translate(x, 1.585, 0.162), 1)),
    ),
    shortHair: shaded(cap(), 1),
    longHair: merge([
      shaded(cap().scale(1.012, 1.005, 1.012), 1),
      shaded(capsule(0.105, 0.24).scale(1.25, 1, 0.65).translate(0, 1.38, -0.13), 1),
    ]),
    bag: fine
      ? merge([
          shaded(capsule(0.13, 0.17).scale(1.3, 1, 0.75).translate(0, 1.09, -0.235), 1),
          shaded(capsule(0.085, 0.04).scale(1.3, 1, 0.6).translate(0, 1.02, -0.33), 0.7),
        ])
      : shaded(new THREE.BoxGeometry(0.34, 0.42, 0.18).translate(0, 1.09, -0.23), 1),
    blob: new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2),
  }
}

type PartName = keyof ReturnType<typeof partGeometries>

export interface People {
  /** add to the scene */
  group: THREE.Group
  /** places one person; call `commit` after the last one */
  set: (index: number, look: PersonLook, pose: PersonPose) => void
  commit: (count: number) => void
  dispose: () => void
}

/** Room for `capacity` people: eleven draw calls when `fine`, otherwise ten and about a third of the triangles. */
export function createPeople(capacity: number, fine = false): People {
  const geometries = partGeometries(fine)
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  const eyes = new THREE.MeshBasicMaterial({ color: '#201614' })
  const shadeMap = contactShade()
  const blob = new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false })
  const group = new THREE.Group()
  group.name = 'people'
  const meshes = Object.fromEntries(
    (Object.keys(geometries) as PartName[]).map((name) => {
      const paired = name === 'leg' || name === 'arm' || name === 'sleeve'
      const material = name === 'blob' ? blob : name === 'eyes' ? eyes : cloth
      const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(geometries[name], material, capacity * (paired ? 2 : 1))
      mesh.name = `person-${name}`
      mesh.frustumCulled = false
      mesh.visible = fine || name !== 'eyes'
      group.add(mesh)
      return [name, mesh] as const
    }),
  ) as Record<PartName, THREE.InstancedMesh>

  const root = new THREE.Matrix4()
  const joint = new THREE.Matrix4()
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const up = new THREE.Vector3(0, 1, 0)
  const color = new THREE.Color()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)

  const put = (name: PartName, index: number, transform: THREE.Matrix4, paint?: string) => {
    meshes[name].setMatrixAt(index, transform)
    if (paint) meshes[name].setColorAt(index, color.set(paint))
  }

  return {
    group,
    set(index, look, pose) {
      const swing = Math.sin(pose.phase) * 0.6 * pose.amount
      const bob = Math.abs(Math.cos(pose.phase)) * 0.045 * pose.amount
      rotation.setFromAxisAngle(up, Math.PI - pose.heading)
      root.compose(position.set(pose.x, (pose.y ?? 0) + bob, pose.z), rotation, scale.setScalar(look.height))

      for (const side of [-1, 1]) {
        const slot = index * 2 + (side > 0 ? 1 : 0)
        joint.makeRotationX(swing * -side).setPosition(side * 0.11, HIP_Y, 0)
        put('leg', slot, matrix.multiplyMatrices(root, joint), look.trousers)
        joint.makeRotationFromEuler(euler.set(swing * side * 0.75, 0, side * 0.09)).setPosition(side * 0.25, SHOULDER_Y, 0)
        matrix.multiplyMatrices(root, joint)
        put('sleeve', slot, matrix, look.shirt)
        put('arm', slot, matrix, look.skin)
      }
      put('torso', index, root, look.shirt)
      put('kurta', index, look.longTop ? root : hidden, look.shirt)
      put('head', index, root, look.skin)
      put('eyes', index, root)
      put('shortHair', index, look.hairStyle === 'short' ? root : hidden, look.hair)
      put('longHair', index, look.hairStyle === 'long' ? root : hidden, look.hair)
      put('bag', index, look.bag ? root : hidden, look.bag ?? look.shirt)
      // The shade stays on the ground while the body bobs.
      matrix.makeTranslation(pose.x, (pose.y ?? 0) + 0.37, pose.z)
      put('blob', index, matrix)
    },
    commit(count) {
      for (const [name, mesh] of Object.entries(meshes)) {
        mesh.count = count * (name === 'leg' || name === 'arm' || name === 'sleeve' ? 2 : 1)
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      for (const mesh of Object.values(meshes)) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      cloth.dispose()
      eyes.dispose()
      blob.dispose()
      shadeMap.dispose()
    },
  }
}
