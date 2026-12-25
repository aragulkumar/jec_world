/** The main gate: ribbed white pillars, a flat beam, the name in red letters and open iron leaves. */
import * as THREE from 'three'
import type { LandmarkStructure } from '../../contracts'
import type { Vec2 } from '../../data/campus'
import { gateLayout, type GateLeaf } from './layout'
import { addLettering } from './letters'
import type { Mesher, Point } from './mesher'

const WHITE = '#e8e6de'
const TRIM = '#f2f0e8'
const FRAME = '#bdbab1'
const DOOR = '#2b2a28'
const IRON = '#1c1c20'
const GOLD = '#c99a2e'
const RED = '#c4291c'
const STEP = '#8d8a82'
const POT = '#a95831'
const LEAF = '#3f6d2b'

/** A wall face folded into narrow vertical ribs. */
function ribbed(mesher: Mesher, from: Vec2, to: Vec2, out: Vec2, height: number, pitch: number) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const teeth = Math.max(1, Math.round(length / pitch))
  const at = (u: number, proud: number): Vec2 => [
    from[0] + ((to[0] - from[0]) * u) / teeth + out[0] * proud,
    from[1] + ((to[1] - from[1]) * u) / teeth + out[1] * proud,
  ]
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const fold = [at(tooth, 0), at(tooth + 0.5, 0.055), at(tooth + 1, 0)]
    for (const [a, b] of [fold.slice(0, 2), fold.slice(1)]) {
      mesher.face([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], height, b[1]], [a[0], height, a[1]], [out[0], 0, out[1]], WHITE)
    }
  }
}

function door(mesher: Mesher, x: number, z: number, sill: number) {
  mesher.box(x - 0.56, x + 0.56, sill, sill + 2.2, z, z + 0.08, DOOR)
  mesher.box(x - 0.7, x + 0.7, sill + 2.2, sill + 2.36, z, z + 0.12, FRAME, true)
}

function planter(mesher: Mesher, x: number, y: number, z: number, bush: THREE.BufferGeometry) {
  mesher.cylinder(x, z, y, y + 0.42, 0.18, 0.27, 6, POT)
  mesher.add(bush, x, y + 0.66, z, LEAF)
}

function leaf(mesher: Mesher, { hinge, along, length }: GateLeaf, detail: boolean) {
  const at = (t: number, y: number, off = 0): Point => [
    hinge[0] + along[0] * t - along[1] * off,
    y,
    hinge[1] + along[1] * t + along[0] * off,
  ]
  // Taller towards the edge where the two leaves meet.
  const top = (t: number) => 4.15 + 0.65 * Math.sin((t / length) * (Math.PI / 2))
  mesher.bar(at(0.07, 0), at(0.07, top(0) + 0.18), 0.16, IRON)
  mesher.bar(at(length, 0.08), at(length, top(length) + 0.12), 0.12, IRON)
  for (const [height, thick, color] of [
    [0.25, 0.1, IRON],
    [1.45, 0.09, IRON],
    [1.62, 0.13, GOLD],
    [1.8, 0.09, IRON],
    [3.55, 0.09, IRON],
  ] as const) {
    mesher.bar(at(0, height), at(length, height), thick, color)
  }
  const spans = 5
  for (let span = 0; span < spans; span += 1) {
    const [a, b] = [(span / spans) * length, ((span + 1) / spans) * length]
    mesher.bar(at(a, top(a)), at(b, top(b)), 0.09, IRON)
  }
  const spacing = detail ? 0.3 : 0.52
  for (let t = spacing; t < length - 0.12; t += spacing) {
    mesher.bar(at(t, 0.25), at(t, top(t) + 0.06), 0.045, IRON)
    const tip = at(t, top(t) + 0.3)
    mesher.faceTri(at(t - 0.06, top(t) + 0.05, 0.04), at(t + 0.06, top(t) + 0.05, 0.04), tip, [-along[1], 0, along[0]], GOLD)
    mesher.faceTri(at(t - 0.06, top(t) + 0.05, -0.04), at(t + 0.06, top(t) + 0.05, -0.04), tip, [along[1], 0, -along[0]], GOLD)
  }
  // The gilded emblem on each leaf, seen from both sides.
  const middle = length / 2
  for (const side of [1, -1]) {
    const off = side * 0.07
    mesher.face(
      at(middle - 0.42, 2.65, off),
      at(middle, 2.12, off),
      at(middle + 0.42, 2.65, off),
      at(middle, 3.2, off),
      [-along[1] * side, 0, along[0] * side],
      GOLD,
    )
  }
  if (!detail) return
  // Scrollwork: a run of hoops standing on the top rail.
  const hoops = 4
  for (let hoop = 0; hoop < hoops; hoop += 1) {
    const radius = length / hoops / 2
    const centre = radius * (2 * hoop + 1)
    const rise = (step: number) => {
      const angle = Math.PI * (1 - step / 5)
      const t = centre + Math.cos(angle) * radius
      return at(t, top(t) + Math.sin(angle) * radius * 0.85)
    }
    for (let step = 0; step < 5; step += 1) mesher.bar(rise(step), rise(step + 1), 0.045, IRON)
  }
}

export function buildGate(gate: LandmarkStructure, solid: Mesher, glow: Mesher, detail: boolean) {
  const { pillars, leaves } = gateLayout(gate)
  const clear = gate.clearM ?? gate.heightM - 0.8
  const half = gate.widthM / 2
  const front = gate.depthM / 2
  const letterHeight = gate.heightM * 0.25
  const lettersWide = gate.widthM * 0.43
  const bush = new THREE.IcosahedronGeometry(0.34, 0)

  solid.at(gate.x, gate.z, gate.heading, () => {
    const pitch = detail ? 0.32 : 0.55
    for (const [x0, x1] of pillars) {
      ribbed(solid, [x0, front], [x1, front], [0, 1], clear, pitch)
      ribbed(solid, [x1, -front], [x0, -front], [0, -1], clear, pitch)
      ribbed(solid, [x0, -front], [x0, front], [-1, 0], clear, pitch)
      ribbed(solid, [x1, front], [x1, -front], [1, 0], clear, pitch)
    }
    solid.box(-half - 0.45, half + 0.45, clear, gate.heightM - 0.16, -front - 0.2, front + 0.2, WHITE, true)
    solid.box(-half - 0.6, half + 0.6, gate.heightM - 0.16, gate.heightM, -front - 0.35, front + 0.35, TRIM, true)

    // Small lamps along the beam, under the letters.
    for (let index = 0; index < 9; index += 1) {
      const x = -lettersWide / 2 + (lettersWide * index) / 8
      solid.box(x - 0.09, x + 0.09, gate.heightM, gate.heightM + 0.14, front + 0.08, front + 0.3, IRON)
    }

    // A door in the middle pillar, and another up a few steps in the right-hand one.
    const centre = pillars[Math.floor(pillars.length / 2)]
    const right = pillars[pillars.length - 1]
    door(solid, (centre[0] + centre[1]) / 2, front, 0)
    const porch = (right[0] + right[1]) / 2
    door(solid, porch, front, 0.45)
    for (let step = 0; step < 3; step += 1) {
      const wide = 1.5 - step * 0.2
      solid.box(porch - wide, porch + wide, step * 0.15, (step + 1) * 0.15, front, front + 1.25 - step * 0.4, STEP)
    }
    for (const side of [-1, 1]) {
      planter(solid, porch + side * 1.05, 0.3, front + 0.62, bush)
      planter(solid, porch + side * 1.78, 0, front + 0.75, bush)
    }

    for (const each of leaves) leaf(solid, each, detail)
  })

  glow.at(gate.x, gate.z, gate.heading, () => {
    addLettering(glow, gate.text ?? '', {
      widthM: lettersWide,
      heightM: letterHeight,
      depthM: 0.36,
      foot: gate.heightM,
      back: front - 0.42,
      color: RED,
    })
  })
  bush.dispose()
}
