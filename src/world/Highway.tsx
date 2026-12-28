/** Traffic and lamps on the main road outside, see ground/highway.ts: one draw call, moved by its shader alone. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import { boxesAndLamps, carriageways, highway, LAMP_EVERY_M, lengthOf, STOPS } from './ground/highway'
import { roadUniforms } from './ground/highwayShader'
import { trafficMaterial } from './materials/odds'
import { useDisposable } from './resources'

/** Metres from one vehicle to the next on a lane, and from lamp to lamp. */
const APART_M: Record<Quality, [number, number]> = { high: [118, LAMP_EVERY_M], low: [340, LAMP_EVERY_M * 2] }

function shape(): THREE.InstancedBufferGeometry {
  const { position, normal, part, index } = boxesAndLamps()
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  geometry.setIndex(index)
  return geometry
}

function build(quality: Quality) {
  const lines = carriageways()
  const items = highway(lines, ...APART_M[quality])
  roadUniforms.course.value = Array.from({ length: STOPS }, (_, stop) => new THREE.Vector4(...(lines[0]?.[stop] ?? [0, 0]), ...(lines[1]?.[stop] ?? [0, 0])))
  roadUniforms.courseM.value.set(...([0, 1].map((line) => (lines[line] ? lengthOf(lines[line]) : 1)) as [number, number]))
  const geometry = shape()
  const each = (name: string, values: number[][]) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(values.flat()), 4))
  each('drive', items.map(({ start, speed, aside, course }) => [start, speed, aside, course]))
  each('lower', items.map(({ lower }) => [...lower]))
  each('upper', items.map(({ upper }) => [...upper]))
  each('coat', items.map(({ coat, wide }) => [...coat, wide]))
  each('coatUpper', items.map(({ coatUpper, over }) => [...coatUpper, over]))
  geometry.instanceCount = items.length
  const material = trafficMaterial()
  const mesh = new THREE.InstancedMesh(geometry, material, 1)
  mesh.name = 'highway'
  mesh.count = items.length
  // One matrix for all: where each of them is only the shader knows, so it cannot be told whether it is in view either.
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(mesh.instanceMatrix.array, 16, false, items.length)
  mesh.boundingSphere = new THREE.Sphere()
  mesh.frustumCulled = false
  return { geometry, material, mesh }
}

export function Highway({ quality }: { quality: Quality }) {
  const { mesh } = useDisposable(useMemo(() => build(quality), [quality]))
  return <primitive object={mesh} dispose={null} />
}
