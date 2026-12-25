/**
 * Geometry helpers for vehicles. A part made without a colour is paint: it takes the vehicle's
 * body colour. A part made with one keeps it, and can be made matte. All live in one mesh.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const color = new THREE.Color()

export function colored(source: THREE.BufferGeometry, hex?: string): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  geometry.deleteAttribute('uv')
  geometry.clearGroups()
  color.set(hex ?? '#ffffff')
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let index = 0; index < colors.length; index += 3) color.toArray(colors, index)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(count).fill(hex ? 0 : 1), 1))
  return geometry
}

/** Takes the shine off a coloured part, for canvas. */
export function matte(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  ;(geometry.getAttribute('aPaint').array as Float32Array).fill(-1)
  return geometry
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  return merged
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex?: string) =>
  colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex)

/** A side outline in (z, y), extruded across the width with rounded edges. */
export function slab(outline: (shape: THREE.Shape) => void, width: number, round: number, hex?: string) {
  const shape = new THREE.Shape()
  outline(shape)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - round * 2,
    bevelThickness: round,
    bevelSize: round,
    bevelOffset: -round,
    bevelSegments: 2,
    curveSegments: 5,
  })
  // Shape x becomes forward (+Z) and the extrusion runs across the vehicle.
  geometry.translate(0, 0, -(width - round * 2) / 2).rotateY(-Math.PI / 2)
  return colored(geometry, hex)
}

export const polygon = (points: [number, number][]) => (shape: THREE.Shape) => {
  shape.moveTo(...points[0])
  for (const point of points.slice(1)) shape.lineTo(...point)
}

/** A bent tube through the given points. */
export function tube(points: [number, number, number][], radius: number, hex?: string, segments = 6, sides = 4) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
  return colored(new THREE.TubeGeometry(curve, segments, radius, sides), hex)
}

/** The one material for all vehicle bodies and wheels: instance colour reaches only the paint. */
export function vehicleMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.12 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPaint;\nvarying float vMatte;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = color * mix(vec3(1.0), instanceColor.rgb, max(aPaint, 0.0));
        #endif
        vMatte = step(aPaint, -0.5);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMatte;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.97, vMatte);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - vMatte;')
  }
  material.customProgramCacheKey = () => 'vehicle'
  return material
}
