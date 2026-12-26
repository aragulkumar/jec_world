/**
 * Soft shade on the ground where a plant stands: leaves close to the soil keep the sky from it, which
 * the shadow of the sun does not show. One flat patch for each plant, all in one draw call.
 */
import * as THREE from 'three'
import { contactShade } from '../textures'
import type { Plant } from './plants'
import { SHAPES } from './species'

/** Nothing darkens the marsh under reeds any further. On the campus they stand at open water, which their foot darkens. */
const SHADED = (plant: Plant) => SHAPES[plant.shape].name !== 'reed' || plant.base === 0
/** Above the ground, clear of the layers that lie on it. */
const LIFT_M = 0.03

export const footMaterial = (map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -4 })

export function footShade(all: Plant[]): THREE.Mesh {
  const plants = all.filter(SHADED)
  const position = new Float32Array(plants.length * 12)
  const uv = new Uint8Array(plants.length * 8)
  const index = new Uint16Array(plants.length * 6)
  plants.forEach(({ x, z, base, rx, cover }, at) => {
    // Bushes rest on the ground with their whole width, trees only with their foot.
    const reach = cover > 0 ? Math.min(1.1, 0.35 + rx * 0.16) : rx * 1.3
    ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], corner) => {
      position.set([x + a * reach, base + LIFT_M, z + b * reach], (at * 4 + corner) * 3)
      uv.set([a > 0 ? 255 : 0, b > 0 ? 255 : 0], (at * 4 + corner) * 2)
    })
    index.set([0, 2, 1, 0, 3, 2].map((corner) => at * 4 + corner), at * 6)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  const mesh = new THREE.Mesh(geometry, footMaterial(contactShade()))
  mesh.name = 'plants-foot'
  mesh.frustumCulled = false
  return mesh
}
