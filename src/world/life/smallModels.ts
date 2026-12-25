/**
 * Auto-rickshaw, motorbike and bicycle. Own shapes; sizes are estimates. The auto's colours,
 * orange-yellow under a black hood, follow the campus video.
 */
import * as THREE from 'three'
import { box, colored, matte, merge, polygon, slab, tube } from './shapes'
import type { VehicleModel } from './vehicleModels'

const DARK = '#202428'
const STEEL = '#aeb4b8'
const HOOD = '#17181b'

export function rickshaw(): VehicleModel {
  const radius = 0.24
  const body = merge([
    // The rear tub with a notch over the wheels, and the rounded nose.
    slab(
      (shape) => {
        shape.moveTo(-1.33, 0.4)
        shape.lineTo(-1.16, 0.4)
        shape.absarc(-0.85, radius, 0.31, Math.PI, 0, true)
        shape.lineTo(-0.1, 0.4)
        shape.lineTo(-0.1, 0.92)
        shape.lineTo(-0.3, 1.02)
        shape.lineTo(-1.33, 1.02)
      },
      1.35,
      0.09,
    ),
    slab(
      polygon([
        [0.72, 0.38],
        [1.2, 0.46],
        [1.33, 0.74],
        [1.16, 1.02],
        [0.86, 1.08],
        [0.72, 0.96],
      ]),
      0.76,
      0.16,
    ),
    box(0.3, 0.1, 0.56, 0, 0.53, 1.02),
    // Windscreen frame up to the hood.
    ...[-0.34, 0.34].map((x) => tube([[x, 1.02, 0.96], [x, 1.6, 0.84]], 0.03, undefined, 1)),
    box(0.74, 0.05, 0.05, 0, 1.6, 0.84),
    // Canvas hood, its back curtain and the posts.
    matte(
      slab(
        polygon([
          [-1.34, 1.6],
          [-1.24, 1.75],
          [0.5, 1.75],
          [0.92, 1.62],
          [0.86, 1.58],
          [-1.3, 1.58],
        ]),
        1.34,
        0.06,
        HOOD,
      ),
    ),
    matte(box(1.3, 0.62, 0.05, 0, 1.3, -1.3, HOOD)),
    ...[-0.63, 0.63].map((x) => matte(box(0.05, 0.6, 0.05, x, 1.3, -0.14, HOOD))),
    // Floor, driver's seat, passenger bench and handlebar.
    box(1.16, 0.07, 0.96, 0, 0.36, 0.34, DARK),
    box(0.42, 0.1, 0.34, 0, 0.6, 0.12, DARK),
    box(1.2, 0.16, 0.44, 0, 0.74, -0.86, '#6e2a26'),
    box(1.2, 0.46, 0.1, 0, 1.0, -1.16, '#6e2a26'),
    box(0.52, 0.04, 0.05, 0, 0.98, 0.66, DARK),
    box(0.06, 0.6, 0.06, 0, 0.68, 0.74, DARK),
    box(0.42, 0.12, 0.02, 0, 0.62, -1.345, '#f4f3ee'),
  ])
  return {
    body,
    wheels: [
      { x: 0, y: radius, z: 1.02, radius, width: 0.11, steers: true },
      { x: -0.6, y: radius, z: -0.85, radius, width: 0.13, steers: false },
      { x: 0.6, y: radius, z: -0.85, radius, width: 0.13, steers: false },
    ],
    lamps: [
      { x: 0, y: 0.82, z: 1.34, w: 0.18, h: 0.13, kind: 'head' },
      { x: -0.54, y: 0.74, z: -1.35, w: 0.11, h: 0.18, kind: 'tail' },
      { x: 0.54, y: 0.74, z: -1.35, w: 0.11, h: 0.18, kind: 'tail' },
    ],
    seat: { x: 0, y: 0.6, z: 0.14, pose: 'ride' },
  }
}

export function motorbike(): VehicleModel {
  const radius = 0.31
  const axle = 0.67
  const body = merge([
    // Tank, tail, front guard and lamp housing in the body colour.
    slab(polygon([[-0.1, 0.62], [0.46, 0.66], [0.4, 0.94], [0.08, 0.96], [-0.1, 0.8]]), 0.3, 0.07),
    slab(polygon([[-0.92, 0.72], [-0.1, 0.6], [-0.1, 0.76], [-0.86, 0.9]]), 0.22, 0.05),
    box(0.16, 0.06, 0.36, 0, 0.66, axle),
    box(0.24, 0.2, 0.16, 0, 0.98, 0.52),
    box(0.22, 0.26, 0.42, 0, 0.44, 0.02, '#4a4e52'),
    box(0.22, 0.09, 0.62, 0, 0.82, -0.34, DARK),
    ...[-0.1, 0.1].map((x) => tube([[x, radius, axle], [x, 1.02, 0.46]], 0.03, STEEL, 1)),
    ...[-0.09, 0.09].map((x) => tube([[x, radius, -axle], [x, 0.56, -0.14]], 0.03, DARK, 1)),
    // Bars swept back towards the rider.
    tube([[0, 1.02, 0.44], [0, 1.08, 0.3]], 0.03, DARK, 1),
    box(0.66, 0.04, 0.05, 0, 1.09, 0.28, DARK),
    box(0.09, 0.09, 0.72, 0.17, 0.36, -0.46, STEEL),
  ])
  return {
    body,
    wheels: [axle, -axle].map((z, index) => ({ x: 0, y: radius, z, radius, width: 0.11, steers: index === 0 })),
    lamps: [
      { x: 0, y: 0.98, z: 0.61, w: 0.15, h: 0.12, kind: 'head' },
      { x: 0, y: 0.82, z: -0.93, w: 0.13, h: 0.07, kind: 'tail' },
    ],
    seat: { x: 0, y: 0.82, z: -0.26, pose: 'ride' },
  }
}

export function bicycle(): VehicleModel {
  const radius = 0.34
  const axle = 0.55
  const frame = (a: [number, number], b: [number, number], hex?: string, thick = 0.022) =>
    tube([[0, ...a], [0, ...b]], thick, hex, 1)
  const hub: [number, number] = [radius, -axle]
  const crank: [number, number] = [0.36, -0.06]
  const saddle: [number, number] = [0.88, -0.22]
  const head: [number, number] = [0.86, 0.34]
  // Thin tyres and spokes are part of the body: too fine for anyone to see them turn.
  const wheel = (z: number) => [
    colored(new THREE.TorusGeometry(radius - 0.02, 0.022, 4, 14).rotateY(Math.PI / 2).translate(0, radius, z), '#161719'),
    ...[0, 1, 2, 3].map((spoke) =>
      colored(new THREE.BoxGeometry(0.008, (radius - 0.03) * 2, 0.008).rotateX((spoke / 4) * Math.PI).translate(0, radius, z), STEEL),
    ),
  ]
  const body = merge([
    frame(hub, crank),
    frame(hub, saddle),
    frame(crank, saddle),
    frame(crank, head),
    frame(saddle, head),
    frame(head, [radius, axle]),
    frame(head, [1.08, 0.24], STEEL, 0.018),
    box(0.5, 0.035, 0.035, 0, 1.09, 0.24, DARK),
    box(0.12, 0.05, 0.27, 0, 0.91, -0.23, DARK),
    box(0.3, 0.035, 0.08, 0, 0.36, -0.06, DARK),
    ...wheel(axle),
    ...wheel(-axle),
  ])
  return {
    body,
    wheels: [],
    lamps: [{ x: 0, y: 0.74, z: -0.5, w: 0.05, h: 0.05, kind: 'tail' }],
    seat: { x: 0, y: 0.91, z: -0.23, pose: 'cycle' },
  }
}
