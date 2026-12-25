/**
 * Own procedural vehicle shapes. Each faces local +Z with the road at y = 0. `paint` takes the
 * body colour; `trim` carries its own vertex colours. Wheels and lamps are placed by the renderer.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { VehicleKind } from '../../contracts'

export interface WheelSpot {
  x: number
  y: number
  z: number
  radius: number
  width: number
  steers: boolean
}

export interface LampSpot {
  x: number
  y: number
  z: number
  w: number
  h: number
  kind: 'head' | 'tail'
}

export interface VehicleModel {
  paint: THREE.BufferGeometry
  trim: THREE.BufferGeometry
  wheels: WheelSpot[]
  lamps: LampSpot[]
}

const color = new THREE.Color()

function colored(source: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  geometry.deleteAttribute('uv')
  geometry.clearGroups()
  color.set(hex)
  const colors = new Float32Array(geometry.getAttribute('position').count * 3)
  for (let index = 0; index < colors.length; index += 3) color.toArray(colors, index)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  return merged
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex = '#ffffff') =>
  colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex)

/** A side outline in (z, y), extruded across the width with rounded edges. */
export function slab(outline: (shape: THREE.Shape) => void, width: number, round: number, hex = '#ffffff') {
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
  // Shape x becomes forward (+Z) and the extrusion runs across the car.
  geometry.translate(0, 0, -(width - round * 2) / 2).rotateY(-Math.PI / 2)
  return colored(geometry, hex)
}

const polygon = (points: [number, number][]) => (shape: THREE.Shape) => {
  shape.moveTo(...points[0])
  for (const point of points.slice(1)) shape.lineTo(...point)
}

const GLASS = '#1b2730'
const DARK = '#22262a'

/** A rounded five-door hatchback. */
function car(): VehicleModel {
  const axle = 1.275
  const radius = 0.33
  const body = slab(
    (shape) => {
      shape.moveTo(-1.98, 0.34)
      // Sill, with a notch over each wheel.
      shape.lineTo(-axle - 0.42, 0.3)
      shape.absarc(-axle, radius, 0.42, Math.PI, 0, true)
      shape.lineTo(axle - 0.42, 0.3)
      shape.absarc(axle, radius, 0.42, Math.PI, 0, true)
      shape.lineTo(1.93, 0.34)
      shape.quadraticCurveTo(2.08, 0.42, 2.05, 0.66)
      shape.quadraticCurveTo(1.95, 0.86, 1.35, 0.93)
      shape.lineTo(0.85, 1.0)
      shape.lineTo(-1.8, 1.04)
      shape.quadraticCurveTo(-2.06, 0.98, -2.06, 0.72)
      shape.lineTo(-1.98, 0.34)
    },
    1.75,
    0.14,
  )
  const roof = slab(
    (shape) => {
      shape.moveTo(0.3, 1.45)
      shape.quadraticCurveTo(-0.45, 1.58, -1.45, 1.46)
      shape.lineTo(-1.45, 1.38)
      shape.lineTo(0.34, 1.38)
    },
    1.5,
    0.05,
  )
  const glass = slab(
    polygon([
      [0.92, 0.98],
      [0.32, 1.42],
      [-0.45, 1.5],
      [-1.45, 1.42],
      [-1.86, 1.02],
    ]),
    1.56,
    0.08,
    GLASS,
  )
  const pillars = [-0.77, 0.77].flatMap((x) => [
    box(0.04, 0.46, 0.09, x, 1.24, -0.32),
    box(0.04, 0.4, 0.2, x, 1.2, -1.42),
  ])
  const mirrors = [-1, 1].flatMap((side) => [
    box(0.16, 0.12, 0.11, side * 0.96, 1.05, 0.7),
    box(0.12, 0.03, 0.05, side * 0.88, 1.01, 0.72),
  ])
  const paint = merge([body, roof, ...pillars, ...mirrors])
  const trim = merge([
    glass,
    // Grille, bumpers, door handles and blank number plates.
    box(0.62, 0.16, 0.04, 0, 0.66, 2.06, DARK),
    box(1.5, 0.12, 0.06, 0, 0.42, 2.03, DARK),
    box(1.55, 0.14, 0.06, 0, 0.45, -2.04, DARK),
    box(0.54, 0.15, 0.02, 0, 0.48, 2.075, '#f4f3ee'),
    box(0.54, 0.15, 0.02, 0, 0.66, -2.075, '#f4f3ee'),
    ...[-0.88, 0.88].flatMap((x) => [box(0.02, 0.04, 0.16, x, 0.86, 0.15, DARK), box(0.02, 0.04, 0.16, x, 0.88, -0.75, DARK)]),
    // Dark arches behind the wheels, so the body does not read as hollow.
    box(1.3, 0.34, 0.8, 0, 0.45, axle, '#101214'),
    box(1.3, 0.34, 0.8, 0, 0.45, -axle, '#101214'),
  ])
  return {
    paint,
    trim,
    wheels: [-0.76, 0.76].flatMap((x) => [
      { x, y: radius, z: axle, radius, width: 0.22, steers: true },
      { x, y: radius, z: -axle, radius, width: 0.22, steers: false },
    ]),
    lamps: [-1, 1].flatMap((side): LampSpot[] => [
      { x: side * 0.58, y: 0.72, z: 2.05, w: 0.3, h: 0.14, kind: 'head' },
      { x: side * 0.66, y: 0.84, z: -2.08, w: 0.2, h: 0.24, kind: 'tail' },
    ]),
  }
}

export const VEHICLE_MODELS: Partial<Record<VehicleKind, () => VehicleModel>> = { car }

/** A tyre with a spoked rim; radius 1 and width 1 along X, scaled per vehicle. */
export function wheelGeometry(): THREE.BufferGeometry {
  const tyre = '#161719'
  const rim = '#c9ced2'
  const parts = [colored(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateZ(Math.PI / 2), tyre)]
  for (const side of [-1, 1]) {
    const turn = (side * Math.PI) / 2
    const face = (inner: number, outer: number, offset: number, hex: string) =>
      colored(new THREE.RingGeometry(inner, outer, 12).rotateY(turn).translate(side * offset, 0, 0), hex)
    parts.push(face(0.68, 1, 0.5, tyre), face(0.56, 0.68, 0.51, rim), face(0, 0.56, 0.4, '#3a3e42'), face(0, 0.16, 0.53, rim))
    for (let spoke = 0; spoke < 5; spoke += 1) {
      const blade = new THREE.PlaneGeometry(0.15, 0.5).translate(0, 0.35, 0).rotateY(turn)
      parts.push(colored(blade.rotateX((spoke / 5) * Math.PI * 2).translate(side * 0.52, 0, 0), rim))
    }
  }
  return merge(parts)
}
