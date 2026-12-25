/** Kerbs, road markings, the compound wall and street furniture as small merged meshes. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CampusData, Vec2 } from '../data/campus'
import { ROAD_LAYER_Y } from './config'
import { roadClearance, roadWidth, wallRuns } from './furniture'

const KERB_WIDTH_M = 0.28
const KERB_TOP_Y = ROAD_LAYER_Y.service + 0.16
/** Length of one painted kerb block. */
const BLOCK_M = 1.2

function geometryFrom(positions: number[], colors: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (colors.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

/** Two triangles, wound so the face points towards `out`. */
function quad(positions: number[], a: number[], b: number[], c: number[], d: number[], out: number[]) {
  const [abx, aby, abz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const [acx, acy, acz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const facing = (aby * acz - abz * acy) * out[0] + (abz * acx - abx * acz) * out[1] + (abx * acy - aby * acx) * out[2]
  const corners = facing >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
  for (const corner of corners) positions.push(...corner)
}

/** Raised kerbs along both edges of the vehicle roads, broken where another road joins. */
export function kerbGeometry(campus: CampusData): THREE.BufferGeometry {
  const positions: number[] = []
  const distances: number[] = []
  for (const road of campus.roads) {
    if (road.kind !== 'service') continue
    const half = roadWidth(road.kind) / 2
    for (const side of [1, -1]) {
      let travelled = 0
      for (let index = 1; index < road.points.length; index += 1) {
        const [ax, az] = road.points[index - 1]
        const [bx, bz] = road.points[index]
        const length = Math.hypot(bx - ax, bz - az)
        if (length < 0.1) continue
        const [ux, uz] = [(bx - ax) / length, (bz - az) / length]
        const [nx, nz] = [-uz * side, ux * side]
        const point = (u: number, out: number, y: number) => [ax + ux * u + nx * out, y, az + uz * u + nz * out]
        const emit = (u0: number, u1: number) => {
          const before = positions.length / 3
          quad(positions, point(u0, half, KERB_TOP_Y), point(u1, half, KERB_TOP_Y), point(u1, half + KERB_WIDTH_M, KERB_TOP_Y), point(u0, half + KERB_WIDTH_M, KERB_TOP_Y), [0, 1, 0])
          quad(positions, point(u0, half, 0), point(u1, half, 0), point(u1, half, KERB_TOP_Y), point(u0, half, KERB_TOP_Y), [-nx, 0, -nz])
          for (let vertex = before; vertex < positions.length / 3; vertex += 1) {
            const u = (positions[vertex * 3] - ax) * ux + (positions[vertex * 3 + 2] - az) * uz
            distances.push(travelled + u)
          }
        }
        let start: number | null = null
        const steps = Math.max(1, Math.ceil(length / 0.8))
        for (let step = 0; step <= steps; step += 1) {
          const u = (step / steps) * length
          const [x, , z] = point(u, half + 0.1, 0)
          const kept = roadClearance(campus, x, z, road.id) > 0.05
          if (kept && start === null) start = u
          if (start !== null && (!kept || step === steps)) {
            const end = kept ? u : u - length / steps
            if (end > start) emit(start, end)
            start = null
          }
        }
        travelled += length
      }
    }
  }
  const geometry = geometryFrom(positions, [])
  geometry.setAttribute('along', new THREE.Float32BufferAttribute(distances, 1))
  return geometry
}

/** Yellow and black blocks painted by distance along the kerb, so no extra triangles are needed. */
export function kerbMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float along;\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = along;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlong;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float block = fract(vAlong / ${(BLOCK_M * 2).toFixed(2)});
        // Blend to the average far away, where the blocks would shimmer.
        float fade = clamp(fwidth(vAlong) / ${BLOCK_M.toFixed(2)} - 0.3, 0.0, 1.0);
        vec3 yellow = vec3(0.82, 0.55, 0.03);
        vec3 black = vec3(0.028, 0.028, 0.03);
        diffuseColor.rgb = mix(block < 0.5 ? yellow : black, mix(yellow, black, 0.5), fade);`,
      )
  }
  material.customProgramCacheKey = () => 'kerb'
  return material
}

/** A dashed white centre line on the vehicle roads. */
export function dashGeometry(campus: CampusData): THREE.BufferGeometry {
  const positions: number[] = []
  const y = ROAD_LAYER_Y.service + 0.012
  for (const road of campus.roads) {
    if (road.kind !== 'service') continue
    let phase = 1.5
    for (let index = 1; index < road.points.length; index += 1) {
      const [ax, az] = road.points[index - 1]
      const [bx, bz] = road.points[index]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.1) continue
      const [ux, uz] = [(bx - ax) / length, (bz - az) / length]
      const point = (u: number, v: number) => [ax + ux * u - uz * v, y, az + uz * u + ux * v]
      let u = phase
      for (; u < length; u += 6) {
        const end = Math.min(length, u + 2.6)
        const [x, , z] = point((u + end) / 2, 0)
        if (end - u < 0.6 || roadClearance(campus, x, z, road.id) < 0) continue
        quad(positions, point(u, -0.09), point(end, -0.09), point(end, 0.09), point(u, 0.09), [0, 1, 0])
      }
      phase = u - length
    }
  }
  return geometryFrom(positions, [])
}

class Painted {
  positions: number[] = []
  colors: number[] = []
  private readonly color = new THREE.Color()

  face(a: number[], b: number[], c: number[], d: number[], out: number[], color: string) {
    const before = this.positions.length / 3
    quad(this.positions, a, b, c, d, out)
    this.color.set(color)
    for (let vertex = before; vertex < this.positions.length / 3; vertex += 1) {
      this.colors.push(this.color.r, this.color.g, this.color.b)
    }
  }

  /** A box from `a` to `b` on the ground, `thick` wide, without its hidden bottom. */
  beam(a: Vec2, b: Vec2, thick: number, y0: number, y1: number, color: string, ends = true) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    const [nx, nz] = [-uz * (thick / 2), ux * (thick / 2)]
    const at = (p: Vec2, side: number, y: number) => [p[0] + nx * side, y, p[1] + nz * side]
    for (const side of [1, -1]) {
      this.face(at(a, side, y0), at(b, side, y0), at(b, side, y1), at(a, side, y1), [nx * side, 0, nz * side], color)
    }
    this.face(at(a, -1, y1), at(b, -1, y1), at(b, 1, y1), at(a, 1, y1), [0, 1, 0], color)
    if (!ends) return
    this.face(at(a, -1, y0), at(a, 1, y0), at(a, 1, y1), at(a, -1, y1), [-ux, 0, -uz], color)
    this.face(at(b, -1, y0), at(b, 1, y0), at(b, 1, y1), at(b, -1, y1), [ux, 0, uz], color)
  }

  build() {
    return geometryFrom(this.positions, this.colors)
  }
}

/** Plastered compound wall with piers, and closed grille gates across the road openings. */
export function wallGeometry(campus: CampusData, pierEveryM: number): THREE.BufferGeometry {
  const mesh = new Painted()
  for (const { a, b, gate } of wallRuns(campus)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const point = (u: number): Vec2 => [a[0] + ((b[0] - a[0]) * u) / length, a[1] + ((b[1] - a[1]) * u) / length]
    if (gate) {
      mesh.beam(a, b, 0.08, 1.75, 1.85, '#2f3d42', false)
      mesh.beam(a, b, 0.08, 0.35, 0.45, '#2f3d42', false)
      for (let u = 0.25; u < length; u += 0.45) mesh.beam(point(u), point(u + 0.07), 0.07, 0.15, 2, '#2f3d42', false)
    } else {
      mesh.beam(a, b, 0.3, 0, 0.35, '#8d8478', false)
      mesh.beam(a, b, 0.22, 0.35, 1.8, '#d8ceb6', false)
      mesh.beam(a, b, 0.34, 1.8, 1.94, '#a4553f', false)
    }
    const piers = Math.max(1, Math.round(length / pierEveryM))
    for (let pier = 0; pier <= (gate ? 0 : piers - 1); pier += 1) {
      const u = (pier / piers) * length
      mesh.beam(point(u - 0.22), point(u + 0.22), 0.44, 0, 2.15, '#c9bda1')
    }
  }
  return mesh.build()
}

function boxes(parts: [number, number, number, number, number, number, string][]): THREE.BufferGeometry {
  const color = new THREE.Color()
  const built = parts.map(([w, h, d, x, y, z, hex]) => {
    const box = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed()
    box.deleteAttribute('uv')
    color.set(hex)
    const colors = new Float32Array(box.getAttribute('position').count * 3)
    for (let index = 0; index < colors.length; index += 3) color.toArray(colors, index)
    box.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return box
  })
  const merged = mergeGeometries(built) as THREE.BufferGeometry
  for (const part of built) part.dispose()
  return merged
}

/** A slatted park bench facing local +Z. */
export function benchGeometry(): THREE.BufferGeometry {
  const wood = '#9a6b3c'
  const metal = '#333c40'
  return boxes([
    [1.8, 0.07, 0.2, 0, 0.5, 0.16, wood],
    [1.8, 0.07, 0.2, 0, 0.5, -0.08, wood],
    [1.8, 0.18, 0.06, 0, 0.74, -0.24, wood],
    [1.8, 0.18, 0.06, 0, 0.98, -0.27, wood],
    [0.09, 0.5, 0.48, -0.75, 0.25, 0.02, metal],
    [0.09, 0.5, 0.48, 0.75, 0.25, 0.02, metal],
    [0.07, 0.6, 0.07, -0.75, 0.78, -0.26, metal],
    [0.07, 0.6, 0.07, 0.75, 0.78, -0.26, metal],
  ])
}

export function binGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.28, 0.22, 0.85, 8, 1, true).translate(0, 0.46, 0).toNonIndexed()
  const lid = new THREE.CylinderGeometry(0.1, 0.32, 0.18, 8).translate(0, 0.97, 0).toNonIndexed()
  const color = new THREE.Color()
  const built = [
    [body, '#2f6f52'],
    [lid, '#c9b13a'],
  ].map(([source, hex]) => {
    const geometry = source as THREE.BufferGeometry
    geometry.deleteAttribute('uv')
    color.set(hex as string)
    const colors = new Float32Array(geometry.getAttribute('position').count * 3)
    for (let index = 0; index < colors.length; index += 3) color.toArray(colors, index)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geometry
  })
  const merged = mergeGeometries(built) as THREE.BufferGeometry
  for (const part of built) part.dispose()
  return merged
}
