/**
 * The college bus as the campus video shows it: orange-yellow, a dark window band, a pale grey
 * roof with yellow edges and a hatch, mirrors on long arms and the name on glass and sides. The
 * portrait on the real sides is left out. Own shapes; sizes are estimates.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import { box, merge, slab, tube } from './shapes'
import { letteringPanel } from './signs'
import type { VehicleModel } from './vehicleModels'

const HALF = 5.25
const FRONT_AXLE = 3.35
const REAR_AXLE = -2.75
const RADIUS = 0.5
const DARK = '#1f2428'
const WINDOW = '#1c2730'

export function bus(): VehicleModel {
  // The lower body has a notch over each wheel.
  const lower = slab((shape) => {
    shape.moveTo(-HALF, 0.42)
    shape.lineTo(REAR_AXLE - 0.62, 0.42)
    shape.absarc(REAR_AXLE, RADIUS, 0.62, Math.PI, 0, true)
    shape.lineTo(FRONT_AXLE - 0.62, 0.42)
    shape.absarc(FRONT_AXLE, RADIUS, 0.62, Math.PI, 0, true)
    shape.lineTo(HALF, 0.42)
    shape.lineTo(HALF, 1.3)
    shape.lineTo(-HALF, 1.3)
  }, 2.5, 0.1)
  const roof = slab((shape) => {
    shape.moveTo(-HALF, 2.6)
    shape.lineTo(HALF, 2.6)
    shape.lineTo(HALF, 2.86)
    shape.quadraticCurveTo(HALF - 0.04, 3.08, HALF - 0.34, 3.08)
    shape.lineTo(-HALF + 0.2, 3.08)
    shape.quadraticCurveTo(-HALF, 3.07, -HALF, 2.9)
  }, 2.5, 0.18)

  const sides = [-1, 1].flatMap((side) => [
    // Waist rail, window band, the thin pale posts across it and the corner posts.
    box(0.12, 0.32, 2 * HALF - 0.7, side * 1.19, 1.45, -0.35),
    box(0.04, 1.02, 2 * HALF - 0.2, side * 1.215, 2.1, 0, WINDOW),
    ...[-3.9, -2.65, -1.4, -0.15, 1.1, 2.35, 3.6].map((z) => box(0.02, 1.02, 0.07, side * 1.238, 2.1, z, '#8d8a78')),
    box(0.14, 1.34, 0.16, side * 1.18, 1.96, HALF - 0.1),
    box(0.14, 1.04, 0.16, side * 1.18, 2.1, -HALF + 0.08),
    // A mirror head on a long arm reaching forward from the top corner.
    tube([[side * 1.18, 2.82, HALF - 0.1], [side * 1.42, 2.92, HALF + 0.44], [side * 1.5, 2.44, HALF + 0.66]], 0.075),
    box(0.22, 0.5, 0.14, side * 1.5, 2.2, HALF + 0.66, DARK),
  ])

  const body = merge([
    lower,
    roof,
    ...sides,
    // The pale roof and its hatch, inside the yellow edges.
    box(2.04, 0.04, 2 * HALF - 0.9, 0, 3.09, -0.15, '#c6c2b4'),
    box(0.82, 0.06, 0.72, 0, 3.13, 2.7, '#2c3034'),
    // Rear: waist rail, window, the pale panel above it and the engine grille.
    box(2.4, 0.32, 0.1, 0, 1.45, -HALF + 0.05),
    box(2.36, 1.02, 0.08, 0, 2.1, -HALF + 0.06, WINDOW),
    box(1.6, 0.26, 0.02, 0, 2.76, -HALF - 0.01, '#bfcbbd'),
    box(1.6, 0.4, 0.03, 0, 0.95, -HALF - 0.01, DARK),
    // Front: grille, both bumpers and blank number plates.
    box(1.5, 0.3, 0.03, 0, 0.9, HALF + 0.01, DARK),
    box(2.52, 0.2, 0.16, 0, 0.53, HALF - 0.02, DARK),
    box(2.52, 0.2, 0.16, 0, 0.53, -HALF + 0.02, DARK),
    box(0.5, 0.13, 0.02, 0, 0.68, HALF + 0.03, '#f4f3ee'),
    box(0.5, 0.13, 0.02, 0, 0.68, -HALF - 0.03, '#f4f3ee'),
    // Passenger door on the left, the kerb side in left-hand traffic.
    box(0.02, 1.98, 0.92, 1.25, 1.55, 4.05, '#2b3942'),
    box(0.03, 1.98, 0.05, 1.262, 1.55, 4.05),
    // What shows through the windscreen: floor, a partition behind the driver, dash and wheel.
    box(2.3, 0.03, 2 * HALF - 0.5, 0, 1.315, 0, '#3c4044'),
    box(2.34, 1.28, 0.06, 0, 1.96, 3.62, '#343b42'),
    box(2.3, 0.24, 0.36, 0, 1.43, 4.98, '#23272b'),
    box(0.44, 0.05, 0.12, -0.65, 1.69, 4.72, DARK),
    // Dark wells behind the wheels, so the body does not read as hollow.
    box(2.16, 0.74, 1.22, 0, 0.74, FRONT_AXLE, '#101214'),
    box(2.16, 0.74, 1.22, 0, 0.74, REAR_AXLE, '#101214'),
  ])

  const front = letteringPanel(2.04, 0.3, 0).translate(0, 2.43, HALF - 0.01)
  const flanks = [-1, 1].map((side) =>
    letteringPanel(2.8, 0.4, 1)
      .rotateY((side * Math.PI) / 2)
      .translate(side * 1.262, 1.02, -0.35),
  )
  const signs = mergeGeometries([front, ...flanks]) as THREE.BufferGeometry
  for (const panel of [front, ...flanks]) panel.dispose()

  return {
    body,
    glass: new THREE.PlaneGeometry(2.24, 1.32).translate(0, 1.95, HALF - 0.05),
    signs,
    wheels: [-1.08, 1.08].flatMap((x) => [
      { x, y: RADIUS, z: FRONT_AXLE, radius: RADIUS, width: 0.32, steers: true },
      { x, y: RADIUS, z: REAR_AXLE, radius: RADIUS, width: 0.32, steers: false },
    ]),
    lamps: [-1, 1].flatMap((side) => [
      { x: side * 0.93, y: 0.93, z: HALF + 0.03, w: 0.34, h: 0.18, kind: 'head' as const },
      { x: side * 1.02, y: 1.02, z: -HALF - 0.03, w: 0.2, h: 0.32, kind: 'tail' as const },
    ]),
    seat: { x: -0.65, y: 1.22, z: 4.28, pose: 'ride' },
  }
}
