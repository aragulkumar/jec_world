/**
 * The main gate after the owner's street pictures (docs/VIDEO-SURVEY.md): white piers clad in ribbed
 * sheet, a flat canopy whose ends reach out like wings, the name in red letters on top of it, a guard
 * room in the middle pier and another room up a few steps in the northern one. Its iron leaves move,
 * so they are drawn by GateLeaves.tsx.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Vec2 } from '../../data/campus'
import { TOP } from '../ground/pads'
import type { Finish } from '../materials/kinds'
import { chair, stool } from './furnishing'
import { gateLamp, gatePillars, toWorld } from './layout'
import { addLettering } from './letters'
import type { Mesher, Point } from './mesher'

const CLADDING: Finish = { color: '#e6e5de', surface: 'metal', wear: 0.75 }
const BEAM: Finish = { color: '#e4e2d9', wear: 0.6 }
const SOFFIT: Finish = { color: '#d9d6cb', wear: 0.5 }
const FRAME: Finish = { color: '#a5a49c', surface: 'metal', wear: 0.4 }
const IRON: Finish = { color: '#26262a', surface: 'paint', wear: 0.4 }
const DARK: Finish = { color: '#24241f', wear: 0.3 }
const RED: Finish = { color: '#a5311f', surface: 'paint', wear: 0.5 }
const STEP: Finish = { color: '#8f8c84', surface: 'stone', wear: 0.5 }
const EDGE: Finish = { color: '#4b4c4b', surface: 'stone', wear: 0.4 }
const POT: Finish = { color: '#a95831', wear: 0.4 }
const LAMP: Finish = { color: '#f0dda2' }
/** Inside the guard room little light arrives, and nothing there darkens a surface but its own colour. */
const ROOM = { floor: { color: '#4d4b45', surface: 'concrete' }, wall: { color: '#565d56' }, ceiling: { color: '#35352f' } } satisfies Record<string, Finish>
const OFFICE = { floor: { color: '#6b6963', surface: 'concrete' }, wall: { color: '#8d918f' }, ceiling: { color: '#5b5c59' } } satisfies Record<string, Finish>
const CUPBOARD: Finish = { color: '#1a2130', surface: 'paint', wear: 0.3 }

/** The canopy: its thickness, how far it reaches out all round, and how thin the ends of its wings are. */
const CANOPY = { thickM: 0.65, frontM: 0.7, backM: 0.45, wingM: 1.6, tipM: 0.3, panelM: 0.9 }
/** Folds of the sheet as [share of a rib, metres proud]; on phones they are wider and simpler. */
const RIBS = {
  fine: { pitch: 0.2, fold: [[0, 0], [0.07, 0.032], [0.76, 0.032], [0.83, 0], [1, 0]] },
  plain: { pitch: 0.55, fold: [[0, 0], [0.5, 0.055], [1, 0]] },
}
/** Level of the gravel round the gate, and of the guard room's floor. */
const GROUND_M = TOP.forecourt
const FLOOR_M = GROUND_M + 0.05
/** The rooms, in the gate's frame: doorway and window as [from, to] across the front, sill and head. */
const DOOR = { x: [-0.8, 0.6], y: [FLOOR_M, 2.45] } as const
const BACK_WINDOW = { x: [-1.75, -0.35], y: [1.1, 2.15] } as const
const SIDE_WINDOW = { x: [-13.9, -12.9], y: [1.3, 2.7] } as const
const PORCH_DOOR = { x: [12.55, 13.65], y: [0.45, 2.6] } as const
const PORCH = { x: [11.75, 16.3], y: 0.45, deepM: 1.75 } as const

interface Opening {
  x: readonly [number, number]
  y: readonly [number, number]
}

/** One upright side of a pier: where a point `u` along it and `proud` of it lies, and the way it faces. */
interface Side {
  at: (u: number, proud: number) => Vec2
  out: Point
}

/** Ribbed sheet over part of a side. */
function clad(mesher: Mesher, { at, out }: Side, u0: number, u1: number, y0: number, y1: number, detail: boolean, top: number) {
  const { pitch, fold } = detail ? RIBS.fine : RIBS.plain
  const ribs = Math.max(1, Math.round((u1 - u0) / pitch))
  const corner = (rib: number, [share, proud]: number[]) => at(u0 + ((u1 - u0) * (rib + share)) / ribs, proud)
  const [foot, head] = [y0 < 0.01 ? -1 : 0, y1 > top - 0.01 ? -1 : 0]
  for (let rib = 0; rib < ribs; rib += 1) {
    for (let part = 1; part < fold.length; part += 1) {
      const [a, b] = [corner(rib, fold[part - 1]), corner(rib, fold[part])]
      mesher.face([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], out, CLADDING, [foot, 0, head, 0])
    }
  }
}

/** A pier from the ground to the canopy, its front and back left open where a doorway or a window is. */
function pier(mesher: Mesher, [x0, x1]: Vec2, front: number, top: number, detail: boolean, inFront?: Opening, behind?: Opening) {
  const faces: [Side, Opening | undefined][] = [
    [{ at: (u, proud) => [x0 + u, front + proud], out: [0, 0, 1] }, inFront],
    [{ at: (u, proud) => [x0 + u, -front - proud], out: [0, 0, -1] }, behind],
  ]
  for (const [side, gap] of faces) {
    if (!gap) {
      clad(mesher, side, 0, x1 - x0, 0, top, detail, top)
      continue
    }
    const [a, b] = [gap.x[0] - x0, gap.x[1] - x0]
    clad(mesher, side, 0, a, 0, top, detail, top)
    clad(mesher, side, b, x1 - x0, 0, top, detail, top)
    clad(mesher, side, a, b, gap.y[1], top, detail, top)
    if (gap.y[0] > 0) clad(mesher, side, a, b, 0, gap.y[0], detail, top)
  }
  clad(mesher, { at: (u, proud) => [x0 - proud, -front + u], out: [-1, 0, 0] }, 0, front * 2, 0, top, detail, top)
  clad(mesher, { at: (u, proud) => [x1 + proud, -front + u], out: [1, 0, 0] }, 0, front * 2, 0, top, detail, top)
}

/** The canopy and the plain beams that carry it over the openings. */
function canopy(mesher: Mesher, gate: LandmarkStructure, pillars: Vec2[], clear: number, detail: boolean) {
  const [half, front] = [gate.widthM / 2, gate.depthM / 2]
  const [top, low] = [gate.heightM, gate.heightM - CANOPY.thickM]
  const [back, ahead, end, tip] = [-front - CANOPY.backM, front + CANOPY.frontM, half + CANOPY.wingM, top - CANOPY.tipM]
  const under = (x: number) => low + ((tip - low) * Math.max(0, Math.abs(x) - half)) / CANOPY.wingM

  // The fascia is clad in panels, whose joints show.
  const centre = detail ? Math.round((half * 2) / CANOPY.panelM) : 1
  const wing = detail ? [half + CANOPY.wingM / 2] : []
  const joints = [...Array.from({ length: centre + 1 }, (_, index) => -half + (index * half * 2) / centre), ...wing, end]
  const stops = [...new Set([...joints, ...joints.map((x) => -x)])].sort((a, b) => a - b)
  for (const [z, out] of [[ahead, 1], [back, -1]]) {
    stops.slice(1).forEach((b, index) => {
      const a = stops[index]
      mesher.face([a, under(a), z], [b, under(b), z], [b, top, z], [a, top, z], [0, 0, out], BEAM, [1, 1, 1, 1])
    })
  }
  mesher.face([-end, top, ahead], [end, top, ahead], [end, top, back], [-end, top, back], [0, 1, 0], BEAM, [1, 1, 1, 1])
  mesher.face([-half, low, ahead], [half, low, ahead], [half, low, back], [-half, low, back], [0, -1, 0], SOFFIT)
  for (const side of [1, -1]) {
    mesher.face([side * half, low, ahead], [side * end, tip, ahead], [side * end, tip, back], [side * half, low, back], [side * 0.2, -1, 0], SOFFIT)
    mesher.face([side * end, tip, ahead], [side * end, tip, back], [side * end, top, back], [side * end, top, ahead], [side, 0, 0], BEAM, [1, 1, 1, 1])
  }

  const face = front - 0.02
  pillars.slice(1).forEach(([to], index) => {
    const from = pillars[index][1]
    for (const [z, out] of [[face, 1], [-face, -1]]) mesher.face([from, clear, z], [to, clear, z], [to, low, z], [from, low, z], [0, 0, out], BEAM, [1, -1, -1, -1])
    mesher.face([from, clear, face], [to, clear, face], [to, clear, -face], [from, clear, -face], [0, -1, 0], SOFFIT, [1, -1, 1, -1])
  })
}

/** The inside of a room behind a doorway, with a window at the back if it has one. `z` runs from the back wall to the front. */
function room(mesher: Mesher, [x0, x1]: Vec2, [z0, z1]: Vec2, [floor, ceiling]: Vec2, door: Opening, look: typeof ROOM, window?: Opening) {
  const wall = look.wall
  mesher.face([x0, floor, z0], [x1, floor, z0], [x1, floor, z1], [x0, floor, z1], [0, 1, 0], look.floor)
  mesher.face([x0, ceiling, z0], [x1, ceiling, z0], [x1, ceiling, z1], [x0, ceiling, z1], [0, -1, 0], look.ceiling)
  mesher.face([x0, floor, z0], [x0, floor, z1], [x0, ceiling, z1], [x0, ceiling, z0], [1, 0, 0], wall)
  mesher.face([x1, floor, z0], [x1, floor, z1], [x1, ceiling, z1], [x1, ceiling, z0], [-1, 0, 0], wall)
  const back = (a: number, b: number, y0: number, y1: number) => mesher.face([a, y0, z0], [b, y0, z0], [b, y1, z0], [a, y1, z0], [0, 0, 1], wall)
  if (window) {
    back(x0, window.x[0], floor, ceiling)
    back(window.x[1], x1, floor, ceiling)
    back(window.x[0], window.x[1], floor, window.y[0])
    back(window.x[0], window.x[1], window.y[1], ceiling)
  } else back(x0, x1, floor, ceiling)
  reveal(mesher, door, z1, z1 + 0.16)
}

/** The four sides of an opening through a wall, from z0 to z1. */
function reveal(mesher: Mesher, { x: [a, b], y: [low, high] }: Opening, z0: number, z1: number) {
  mesher.face([a, low, z0], [a, low, z1], [a, high, z1], [a, high, z0], [1, 0, 0], FRAME)
  mesher.face([b, low, z0], [b, low, z1], [b, high, z1], [b, high, z0], [-1, 0, 0], FRAME)
  mesher.face([a, high, z0], [b, high, z0], [b, high, z1], [a, high, z1], [0, -1, 0], FRAME)
  mesher.face([a, low, z0], [b, low, z0], [b, low, z1], [a, low, z1], [0, 1, 0], FRAME)
}

/** Tubes round an opening, and bars across it. */
function framed(mesher: Mesher, { x: [a, b], y: [low, high] }: Opening, z: number, level: number, upright: number) {
  for (const x of [a, b]) mesher.bar([x, low, z], [x, high, z], 0.06, FRAME)
  mesher.bar([a - 0.03, high, z], [b + 0.03, high, z], 0.07, FRAME)
  if (low > 0.5) mesher.bar([a - 0.03, low, z], [b + 0.03, low, z], 0.06, FRAME)
  for (let bar = 1; bar <= level; bar += 1) {
    const y = low + ((high - low) * bar) / (level + 1)
    mesher.bar([a, y, z], [b, y, z], 0.018, IRON)
  }
  for (let bar = 1; bar <= upright; bar += 1) {
    const x = a + ((b - a) * bar) / (upright + 1)
    mesher.bar([x, low, z], [x, high, z], 0.018, IRON)
  }
}

/** A grille door that stands open, hinged at (x, z) and turned `way` from the front. */
function grille(mesher: Mesher, x: number, z: number, [low, high]: readonly [number, number], length: number, way: number) {
  const at = (t: number, y: number): Point => [x + Math.sin(way) * t, y, z + Math.cos(way) * t]
  for (const t of [0.02, length - 0.02]) mesher.bar(at(t, low + 0.05), at(t, high), 0.045, IRON)
  for (const t of [1, 2, 3]) mesher.bar(at((length * t) / 4, low + 0.1), at((length * t) / 4, high), 0.018, IRON)
  const rungs = 9
  for (let rung = 0; rung <= rungs; rung += 1) {
    const y = low + 0.1 + ((high - low - 0.12) * rung) / rungs
    mesher.bar(at(0, y), at(length, y), rung === 0 || rung === rungs || rung === 4 ? 0.04 : 0.018, IRON)
  }
}

/** Flower pots on the platform, in the gate's frame. */
function pots(gate: LandmarkStructure): Point[] {
  return [11.98, 12.36, 14.5, 14.98].map((x, index): Point => [x, PORCH.y, gate.depthM / 2 + 0.34 + (index % 2) * 0.12])
}

/** The small bushes in those pots. */
export function gateBushes(gate: LandmarkStructure) {
  if (gate.kind !== 'gate') return []
  return pots(gate).map(([px, py, pz], index) => {
    const [x, z] = toWorld(gate, px, pz)
    return { x, z, scale: 0.4 + (index % 3) * 0.05, base: py + 0.28 }
  })
}

/** The platform in front of the northern room, with its steps. */
function porch(mesher: Mesher, gate: LandmarkStructure, detail: boolean) {
  const front = gate.depthM / 2
  const [from, to] = PORCH.x
  const edge = front + PORCH.deepM
  mesher.box(from, to, 0, PORCH.y - 0.06, front, edge - 0.04, STEP)
  mesher.box(from - 0.02, to + 0.02, PORCH.y - 0.06, PORCH.y, front, edge, EDGE)
  for (const [step, reach] of [[2, 0.36], [1, 0.74]]) mesher.box(from + 0.9, to + 1.1 - step * 0.3, 0, step * 0.15, edge - 0.02, edge + reach, STEP)
  for (const [x, y, z] of pots(gate)) {
    if (detail) mesher.lathe(x, z, [[0.13, y], [0.18, y + 0.28], [0.21, y + 0.28], [0.21, y + 0.34], [0.16, y + 0.34]], 14, POT)
    else mesher.cylinder(x, z, y, y + 0.34, 0.14, 0.2, 6, POT, false)
  }
}

export function buildGate(gate: LandmarkStructure, solid: Mesher, glow: Mesher, detail: boolean) {
  const pillars = gatePillars(gate)
  const clear = gate.clearM ?? gate.heightM - 0.8
  const front = gate.depthM / 2
  const low = gate.heightM - CANOPY.thickM
  const lettersWide = gate.widthM * 0.43

  solid.at(gate.x, gate.z, gate.heading, () => {
    const [south, middle, north] = pillars
    pier(solid, south, front, low, detail)
    pier(solid, middle, front, low, detail, detail ? DOOR : undefined, detail ? BACK_WINDOW : undefined)
    pier(solid, north, front, low, detail, detail ? PORCH_DOOR : undefined)
    canopy(solid, gate, pillars, clear, detail)
    porch(solid, gate, detail)
    if (!detail) {
      // On small screens the rooms are only their dark doorways.
      for (const [{ x, y }, look] of [[DOOR, DARK], [PORCH_DOOR, OFFICE.wall], [SIDE_WINDOW, DARK]] as const) {
        solid.face([x[0], y[0], front + 0.07], [x[1], y[0], front + 0.07], [x[1], y[1], front + 0.07], [x[0], y[1], front + 0.07], [0, 0, 1], look, [1, 1, 1, 1])
      }
      return
    }

    // The guard room runs through the pier: from the road one looks out of its back window.
    const inside: Vec2 = [-front + 0.14, front - 0.14]
    room(solid, [middle[0] + 0.14, middle[1] - 0.14], inside, [FLOOR_M, 2.75], DOOR, ROOM, BACK_WINDOW)
    reveal(solid, BACK_WINDOW, -front, inside[0])
    framed(solid, DOOR, front + 0.03, 0, 0)
    framed(solid, BACK_WINDOW, -front + 0.05, 5, 1)
    grille(solid, DOOR.x[1] + 0.03, front + 0.06, DOOR.y, 1.34, 0.18)
    solid.box(-0.28, 0.4, FLOOR_M, 1.85, -1.75, -1.2, CUPBOARD)
    chair(solid, -0.2, 0.95, FLOOR_M, Math.PI / 2, '#a89e8a')

    room(solid, [12.1, 14.9], [front - 1.75, front - 0.14], [PORCH_DOOR.y[0], 2.95], PORCH_DOOR, OFFICE)
    framed(solid, PORCH_DOOR, front + 0.03, 0, 0)
    grille(solid, PORCH_DOOR.x[1] + 0.03, front + 0.06, PORCH_DOOR.y, 1.06, 0.3)

    const { x, y } = SIDE_WINDOW
    solid.face([x[0], y[0], front + 0.04], [x[1], y[0], front + 0.04], [x[1], y[1], front + 0.04], [x[0], y[1], front + 0.04], [0, 0, 1], DARK, [-1, -1, -1, -1])
    framed(solid, SIDE_WINDOW, front + 0.07, 3, 4)

    // Where the guards sit when nobody comes.
    stool(solid, 1.36, front + 0.42, GROUND_M, 0.68, 0.46, { color: '#b3aa98', surface: 'wood', wear: 0.8 })
    solid.box(1.22, 1.5, GROUND_M + 0.68, GROUND_M + 0.71, front + 0.3, front + 0.52, { color: '#4a4d57', surface: 'paint' })
    stool(solid, 1.98, front + 0.4, GROUND_M, 0.56, 0.36, { color: '#8a3b22', surface: 'wood', wear: 0.5 })
    chair(solid, 2.62, front + 0.62, GROUND_M, 0.35, '#dcdad2')

    // Small lamps along the edge of the canopy light the letters.
    for (let index = 0; index < 9; index += 1) {
      const x = -lettersWide / 2 + (lettersWide * index) / 8
      solid.box(x - 0.07, x + 0.07, gate.heightM - 0.1, gate.heightM + 0.1, front + CANOPY.frontM, front + CANOPY.frontM + 0.14, IRON, true)
    }
  })

  glow.at(gate.x, gate.z, gate.heading, () => {
    addLettering(glow, gate.text ?? '', {
      widthM: lettersWide,
      heightM: gate.heightM * 0.25,
      depthM: 0.36,
      foot: gate.heightM,
      back: front - 0.1,
      look: RED,
      bevel: detail,
    })
    const [x, y, z] = gateLamp(gate)
    glow.box(x - 0.3, x + 0.3, y - 0.03, y + 0.04, z - 0.15, z + 0.15, LAMP, true)
  })
}
