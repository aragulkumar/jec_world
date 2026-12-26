/** The compound wall, street furniture and lamps as small merged meshes. Their shapes are estimates. */
import type * as THREE from 'three'
import type { CampusData } from '../data/campus'
import { COMPOUND_WALL_M, wallRuns } from './furniture'
import { Mesher, type Flat } from './landmarks/mesher'
import type { Finish } from './materials/kinds'

const FOOTING: Finish = { color: '#8d8478', surface: 'concrete', wear: 0.6 }
const WALL: Finish = { color: '#d8ceb6', wear: 0.6 }
const COPING: Finish = { color: '#a4553f', wear: 0.5 }
const PIER: Finish = { color: '#cdc1a5', wear: 0.55 }
const IRON: Finish = { color: '#2f3d42', surface: 'paint', wear: 0.4 }

/** Plastered compound wall with piers, and closed grille gates across the road openings. */
export function wallGeometry(campus: CampusData, detail: boolean): THREE.BufferGeometry {
  const mesh = new Mesher()
  for (const { a, b, gate } of wallRuns(campus)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    /** Footprint of a strip `thick` wide between two distances along the run. */
    const strip = (from: number, to: number, thick: number) =>
      ([[from, -1], [to, -1], [to, 1], [from, 1]] as const).map(([u, side]): Flat => [a[0] + ux * u - (uz * side * thick) / 2, a[1] + uz * u + (ux * side * thick) / 2])
    if (gate) {
      const at = (u: number, y: number): [number, number, number] => [a[0] + ux * u, y, a[1] + uz * u]
      for (const y of [0.4, 1.8]) mesh.bar(at(0, y), at(length, y), 0.09, IRON)
      for (let u = 0.25; u < length; u += 0.45) mesh.bar(at(u, 0.12), at(u, 2), detail ? 0.05 : 0.08, IRON)
      continue
    }
    mesh.prism(strip(0, length, 0.3), 0, 0.35, FOOTING)
    mesh.prism(strip(0, length, 0.22), 0.35, 1.8, WALL)
    mesh.prism(strip(0, length, 0.34), 1.8, COMPOUND_WALL_M, COPING)
    const piers = Math.max(1, Math.round(length / (detail ? 5 : 9)))
    for (let pier = 0; pier < piers; pier += 1) {
      const u = (pier / piers) * length
      if (!detail) {
        mesh.prism(strip(u - 0.22, u + 0.22, 0.44), 0, 2.15, PIER)
        continue
      }
      mesh.at(a[0] + ux * u, a[1] + uz * u, Math.atan2(ux, -uz), () => {
        mesh.block(0, 0, [[0.22, 0], [0.22, 2.03]], PIER)
        mesh.block(0, 0, [[0.22, 2.03], [0.28, 2.05], [0.28, 2.12], [0, 2.22]], COPING)
      })
    }
  }
  return mesh.geometry()
}

/** A slatted park bench facing local +Z. */
export function benchGeometry(detail: boolean): THREE.BufferGeometry {
  const wood: Finish = { color: '#8f6238', surface: 'wood', wear: 0.4 }
  const metal: Finish = { color: '#333c40', surface: 'paint', wear: 0.3 }
  const mesh = new Mesher()
  const board = (y: number, z: number, tall: number, deep: number) => mesh.box(-0.9, 0.9, y - tall / 2, y + tall / 2, z - deep / 2, z + deep / 2, wood, detail)
  // The frame of the mesher faces +Z when its heading is half a turn.
  mesh.at(0, 0, Math.PI, () => {
    if (!detail) {
      board(0.47, 0.02, 0.05, 0.54)
      board(0.78, -0.31, 0.42, 0.05)
      for (const x of [-0.72, 0.72]) mesh.box(x - 0.03, x + 0.03, 0, 0.44, -0.27, 0.24, metal)
      return
    }
    for (const z of [-0.19, -0.05, 0.09, 0.23]) board(0.467, z, 0.035, 0.11)
    for (const [y, z] of [[0.62, -0.27], [0.78, -0.31], [0.94, -0.35]]) board(y, z, 0.11, 0.036)
    for (const x of [-0.72, 0.72]) {
      mesh.bar([x, 0, 0.24], [x, 0.45, 0.2], 0.055, metal)
      mesh.bar([x, 0, -0.3], [x, 0.45, -0.22], 0.055, metal)
      mesh.bar([x, 0.43, -0.27], [x, 0.43, 0.29], 0.05, metal)
      mesh.bar([x, 0.43, -0.25], [x, 1.02, -0.4], 0.05, metal)
      mesh.bar([x, 0.68, -0.31], [x, 0.68, 0.2], 0.045, metal)
      mesh.bar([x, 0.45, 0.2], [x, 0.7, 0.2], 0.045, metal)
    }
  })
  return mesh.geometry()
}

/** A round litter bin with a domed lid. */
export function binGeometry(detail: boolean): THREE.BufferGeometry {
  const body: Finish = { color: '#2f6f52', surface: 'paint', wear: 0.5 }
  const lid: Finish = { color: '#c9b13a', surface: 'paint', wear: 0.4 }
  const mesh = new Mesher()
  if (!detail) return mesh.lathe(0, 0, [[0.21, 0], [0.29, 0.86]], 6, body).lathe(0, 0, [[0.31, 0.86], [0.2, 1.03], [0, 1.06]], 6, lid).geometry()
  mesh.lathe(0, 0, [[0.2, 0.02], [0.22, 0.04], [0.28, 0.82], [0.3, 0.84], [0.3, 0.88], [0.27, 0.88]], 14, body)
  mesh.lathe(0, 0, [[0.31, 0.88], [0.3, 0.95], [0.21, 1.03], [0.09, 1.06], [0, 1.06]], 14, lid, true)
  return mesh.geometry()
}

const LAMP_STEEL: Finish = { color: '#46535a', surface: 'paint', wear: 0.35 }
const LAMP_LENS: Finish = { color: '#e8e4d4', surface: 'tile' }

/** A tapered post on a flange, as tall as its light. */
export function lampPostGeometry(tall: number, detail: boolean): THREE.BufferGeometry {
  const mesh = new Mesher()
  if (!detail) return mesh.cylinder(0, 0, 0, tall, 0.12, 0.07, 5, LAMP_STEEL, false).geometry()
  mesh.block(0, 0, [[0.21, 0], [0.21, 0.07], [0.12, 0.075]], { color: '#a8a59c', surface: 'concrete', wear: 0.5 })
  mesh.lathe(0, 0, [[0.14, 0.07], [0.092, 0.12], [0.088, 0.98], [0.108, 1], [0.07, 1.06], [0.045, tall]], 8, LAMP_STEEL)
  return mesh.geometry()
}

/** The flat lantern on a plain post, with its lens round the middle. */
export function lampHeadGeometry(tall: number, detail: boolean): THREE.BufferGeometry {
  const mesh = new Mesher()
  if (!detail) return mesh.lathe(0, 0, [[0.07, tall - 0.24], [0.26, tall - 0.1], [0.26, tall + 0.04]], 5, LAMP_LENS).lathe(0, 0, [[0.34, tall + 0.04], [0, tall + 0.2]], 5, LAMP_STEEL).geometry()
  mesh.lathe(0, 0, [[0.06, tall - 0.24], [0.2, tall - 0.12]], 8, LAMP_STEEL)
  mesh.lathe(0, 0, [[0.2, tall - 0.12], [0.27, tall - 0.08], [0.27, tall + 0.04]], 8, LAMP_LENS)
  mesh.lathe(0, 0, [[0.27, tall + 0.04], [0.34, tall + 0.05], [0.33, tall + 0.08], [0.2, tall + 0.17], [0, tall + 0.21]], 8, LAMP_STEEL)
  return mesh.geometry()
}
