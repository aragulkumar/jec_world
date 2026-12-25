/**
 * Own procedural vehicle shapes. Each faces local +Z with the road at y = 0, so +X is its left
 * side. Wheels and lamps are placed by the renderer.
 */
import * as THREE from 'three'
import type { VehicleKind } from '../../contracts'
import { bus } from './busModel'
import { box, colored, merge, polygon, slab } from './shapes'
import { bicycle, motorbike, rickshaw } from './smallModels'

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
  /** one mesh; see shapes.ts for which parts take the body colour */
  body: THREE.BufferGeometry
  /** see-through panes */
  glass?: THREE.BufferGeometry
  /** quads with their place in the lettering texture */
  signs?: THREE.BufferGeometry
  wheels: WheelSpot[]
  lamps: LampSpot[]
  /** where the rider or driver sits, for vehicles that show one */
  seat?: { x: number; y: number; z: number; pose: 'ride' | 'cycle' }
}

const GLASS = '#1b2730'
const DARK = '#22262a'

/** A rounded five-door hatchback. */
function car(): VehicleModel {
  const axle = 1.275
  const radius = 0.33
  const shell = slab(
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
  const glazing = slab(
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
  const pillars = [-0.77, 0.77].flatMap((x) => [box(0.04, 0.46, 0.09, x, 1.24, -0.32), box(0.04, 0.4, 0.2, x, 1.2, -1.42)])
  const mirrors = [-1, 1].flatMap((side) => [
    box(0.16, 0.12, 0.11, side * 0.96, 1.05, 0.7),
    box(0.12, 0.03, 0.05, side * 0.88, 1.01, 0.72),
  ])
  const body = merge([
    shell,
    roof,
    ...pillars,
    ...mirrors,
    glazing,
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
    body,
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

export const VEHICLE_MODELS: Record<VehicleKind, () => VehicleModel> = { car, bus, rickshaw, motorbike, bicycle }

/** A tyre with a spoked rim; radius 1 and width 1 along X, scaled per vehicle. */
export function wheelGeometry(): THREE.BufferGeometry {
  const tyre = '#161719'
  const rim = '#c9ced2'
  const parts = [colored(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateZ(Math.PI / 2), tyre)]
  for (const side of [-1, 1]) {
    const turn = (side * Math.PI) / 2
    const face = (geometry: THREE.BufferGeometry, offset: number, hex: string) =>
      colored(geometry.rotateY(turn).translate(side * offset, 0, 0), hex)
    parts.push(
      face(new THREE.RingGeometry(0.62, 1, 10), 0.5, tyre),
      face(new THREE.CircleGeometry(0.62, 10), 0.4, '#3a3e42'),
      face(new THREE.CircleGeometry(0.18, 8), 0.53, rim),
    )
    for (let spoke = 0; spoke < 5; spoke += 1) {
      const blade = new THREE.PlaneGeometry(0.16, 0.56).translate(0, 0.36, 0).rotateY(turn)
      parts.push(colored(blade.rotateX((spoke / 5) * Math.PI * 2).translate(side * 0.51, 0, 0), rim))
    }
  }
  return merge(parts)
}
