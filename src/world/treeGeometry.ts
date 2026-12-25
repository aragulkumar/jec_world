/** Close-up trees, bushes and grass tufts. Own procedural shapes. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { noise } from './foliage'

/** A tapered limb from `from` to `to`. */
function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides: number): THREE.BufferGeometry {
  const length = from.distanceTo(to)
  const geometry = new THREE.CylinderGeometry(r1, r0, length, sides, 1, true).translate(0, length / 2, 0)
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()),
  )
  return geometry.translate(from.x, from.y, from.z)
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  return merged
}

/** Trunk and limbs, one unit tall: scaled by (girth, height to the crown centre, girth). */
export function trunkGeometry(): THREE.BufferGeometry {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  return merge([
    limb(v(0, 0, 0), v(0, 0.12, 0), 0.46, 0.3, 7),
    limb(v(0, 0.08, 0), v(0.04, 0.66, 0.02), 0.32, 0.2, 7),
    limb(v(0.02, 0.5, 0), v(0.95, 0.96, 0.25), 0.16, 0.07, 5),
    limb(v(0.03, 0.56, 0), v(-0.8, 1.0, 0.45), 0.15, 0.06, 5),
    limb(v(0.03, 0.62, 0), v(-0.1, 1.08, -0.8), 0.15, 0.06, 5),
    limb(v(0.04, 0.66, 0.02), v(0.15, 1.22, 0.15), 0.18, 0.06, 5),
  ])
}

/**
 * A crown of crossed leaf cards inside a unit ellipsoid with a small solid core. Normals point
 * away from the centre so the whole crown shades as one soft mass.
 */
export function leafCrownGeometry(cards: number, core: THREE.BufferGeometry = new THREE.IcosahedronGeometry(0.4, 0)): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const centre = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const facing = new THREE.Vector3()
  const corner = new THREE.Vector3()
  const vertex = (position: THREE.Vector3, u: number, v: number) => {
    positions.push(position.x, position.y, position.z)
    const normal = corner.copy(position)
    normal.y += 0.35
    normal.normalize()
    normals.push(normal.x, normal.y, normal.z)
    uvs.push(u, v)
  }
  for (let index = 0; index < cards; index += 1) {
    // Spread evenly over a sphere, then jitter the depth.
    const y = 1 - (2 * (index + 0.5)) / cards
    const ring = Math.sqrt(1 - y * y)
    const angle = index * 2.39996
    const depth = 0.5 + noise(index, 1, 51) * 0.34
    centre.set(Math.cos(angle) * ring * depth, y * depth * 0.95, Math.sin(angle) * ring * depth)
    facing
      .copy(centre)
      .add(new THREE.Vector3(noise(index, 2, 51) - 0.5, noise(index, 3, 51) - 0.2, noise(index, 4, 51) - 0.5))
      .normalize()
    right.set(0, 1, 0).cross(facing)
    if (right.lengthSq() < 0.01) right.set(1, 0, 0)
    right.normalize().applyAxisAngle(facing, noise(index, 5, 51) * 6.3)
    up.crossVectors(facing, right)
    const size = 0.34 + noise(index, 6, 51) * 0.14
    const at = (a: number, b: number) =>
      new THREE.Vector3().copy(centre).addScaledVector(right, a * size).addScaledVector(up, b * size)
    const [p0, p1, p2, p3] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]
    for (const [p, u, v] of [[p0, 0, 0], [p1, 1, 0], [p2, 1, 1], [p0, 0, 0], [p2, 1, 1], [p3, 0, 1]] as const) vertex(p, u, v)
  }
  const points = core.getAttribute('position')
  for (let index = 0; index < points.count; index += 1) {
    vertex(new THREE.Vector3().fromBufferAttribute(points, index), 0.5, 0.5)
  }
  core.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return geometry
}

/** A palm head of drooping, pointed fronds, at the same size as the distant one. */
export function frondGeometry(fronds: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (let index = 0; index < fronds; index += 1) {
    const angle = (index / fronds) * Math.PI * 2 + noise(index, 1, 53) * 0.5
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const lift = 0.5 + noise(index, 2, 53) * 0.9
    const spine = [0, 0.3, 0.65, 1].map((t) => [
      c * t * 3.4,
      Math.sin(t * Math.PI * 0.85) * lift - t * t * 1.1,
      s * t * 3.4,
    ])
    const half = [0.12, 0.55, 0.42, 0]
    for (let step = 0; step < 3; step += 1) {
      const at = (row: number, side: number) => [
        spine[row][0] - s * half[row] * side,
        spine[row][1] - Math.abs(side) * half[row] * 0.45,
        spine[row][2] + c * half[row] * side,
      ]
      for (const side of [1, -1]) {
        for (const p of [at(step, 0), at(step + 1, 0), at(step + 1, side), at(step, 0), at(step + 1, side), at(step, side)]) {
          positions.push(...p)
          normals.push(c * 0.25, 0.97, s * 0.25)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

/** The distant palm head: each frond one bent diamond, the same reach as the near ones. */
export function farFrondGeometry(fronds: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (let index = 0; index < fronds; index += 1) {
    const angle = (index / fronds) * Math.PI * 2 + noise(index, 1, 53) * 0.5
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const lift = 0.5 + noise(index, 2, 53) * 0.9
    const root = [0, 0, 0]
    const [left, right] = [1, -1].map((side) => [c * 1.7 - s * 0.6 * side, lift * 0.9 - 0.25, s * 1.7 + c * 0.6 * side])
    const tip = [c * 3.4, lift * 0.45 - 1.1, s * 3.4]
    for (const p of [root, right, left, left, right, tip]) {
      positions.push(...p)
      normals.push(c * 0.25, 0.97, s * 0.25)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

/** Small five-sided flower heads scattered over the top of a unit dome. */
export function bloomGeometry(count: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (let index = 0; index < count; index += 1) {
    const y = 0.05 + 0.9 * noise(index, 1, 55)
    const angle = index * 2.39996
    const ring = Math.sqrt(1 - y * y)
    const normal = new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    const right = new THREE.Vector3(0, 1, 0).cross(normal).normalize()
    const up = new THREE.Vector3().crossVectors(normal, right)
    const centre = normal.clone().multiplyScalar(1.02)
    const size = 0.09 + noise(index, 2, 55) * 0.05
    const tip = (k: number) =>
      centre
        .clone()
        .addScaledVector(right, Math.cos((k / 5) * Math.PI * 2) * size)
        .addScaledVector(up, Math.sin((k / 5) * Math.PI * 2) * size)
    for (let k = 1; k < 4; k += 1) {
      for (const p of [tip(0), tip(k), tip(k + 1)]) {
        positions.push(p.x, p.y, p.z)
        normals.push(normal.x, normal.y, normal.z)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

/** A tuft of bent grass blades. */
export function tuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (let index = 0; index < 5; index += 1) {
    const angle = index * 1.26
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const out = 0.1 + noise(index, 1, 57) * 0.14
    const height = 0.14 + noise(index, 2, 57) * 0.14
    positions.push(c * 0.05 - s * 0.035, 0, s * 0.05 + c * 0.035, c * 0.05 + s * 0.035, 0, s * 0.05 - c * 0.035, c * out, height, s * out)
    for (let k = 0; k < 3; k += 1) normals.push(0, 1, 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}
