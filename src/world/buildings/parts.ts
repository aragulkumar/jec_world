/** What a building builder produces, and the pieces several buildings share. */
import { at, onWall, type Frame, type Point } from './frames'
import type { Finish, Solid } from './solid'

export interface FinialPlacement {
  x: number
  y: number
  z: number
  yaw: number
  color: string
}

export interface SignPlacement {
  id: string
  text: string
  x: number
  y: number
  z: number
  yaw: number
  width: number
  height: number
  /** colour of the letters, blue where not given */
  ink?: string | string[]
  /** colour of the board, white where not given; null for letters that stand free */
  ground?: string | null
}

export interface Obstacle {
  x: number
  z: number
  r: number
}

export interface Parts {
  solid: Solid
  finials: FinialPlacement[]
  signs: SignPlacement[]
  /** walk-mode circles for parts that stand proud of the footprint */
  obstacles: Obstacle[]
}

export const yawOf = (frame: Frame) => Math.atan2(frame.nx, frame.nz)

/** Upstand round a roof, seen from outside at distance `d`: coping with a small overhang and the inner face. */
export function parapet(solid: Solid, frame: Frame, x0: number, x1: number, roofY: number, top: number, wall: Finish, coping: Finish, d = 0) {
  const inner = d - 0.26
  solid.box(frame, [x0, x1], [top - 0.12, top], [inner, d + 0.09], coping, { back: true, ends: false })
  if (top - 0.12 - roofY < 0.02) return
  const p = (x: number, y: number): Point => at(frame, x, y, inner)
  solid.face([p(x0, roofY), p(x1, roofY), p(x1, top - 0.12), p(x0, top - 0.12)], [-frame.nx, 0, -frame.nz], wall, [-1, 0, -1, 0])
}

/** Low gable standing on a wall top, with a thin projecting coping along both slopes. */
export function gable(solid: Solid, frame: Frame, x0: number, x1: number, base: number, rise: number, wall: Finish, coping: Finish) {
  const mid = (x0 + x1) / 2
  solid.profile(frame, [[x0, base], [mid, base + rise], [x1, base]], base, [-0.3, 0], wall, coping)
  const slopes = [[x0 - 0.12, base, mid, base + rise], [mid, base + rise, x1 + 0.12, base]]
  for (const [ax, ay, bx, by] of slopes) solid.beam(frame, [ax, ay], [bx, by], [-0.15, 0.03], [-0.32, 0.1], coping)
}

export interface PorchLook {
  centre: number
  width: number
  depth: number
  /** heights of its floor and its roof */
  floorY: number
  deckY: number
  /** distances of the front columns from the left end of the porch */
  columns: number[]
  round: boolean
  finish: { column: Finish; slab: Finish; deck: Finish; floor: Finish }
  sign?: string
  board?: { ground: string; ink: string[] }
  fine: boolean
}

const COLUMN_M = 0.64
const OVERHANG_M = 0.35

/** One-storey porch: thick columns, a flat roof with a thin cornice, and a front edge rising to a low peak. */
export function porch(parts: Parts, id: string, frame: Frame, look: PorchLook) {
  const { solid, obstacles, signs } = parts
  const { centre, width, depth, floorY, deckY, finish } = look
  const [x0, x1] = [centre - width / 2, centre + width / 2]
  const slabY = deckY - 0.14
  const beamY = slabY - 0.42
  const half = COLUMN_M / 2
  for (const offset of look.columns) {
    const x = Math.min(Math.max(x0 + offset, x0 + half), x1 - half)
    const rows = look.round ? [0.8, depth - half] : [depth - half]
    for (const d of rows) {
      const [cx, cz] = onWall(frame, x, d)
      if (look.round) solid.column(cx, cz, half + 0.12, 0, beamY, look.fine ? 16 : 7, finish.column)
      else solid.box(frame, [x - half, x + half], [0, beamY], [d - half, d + half], finish.column, { back: true, top: false })
      obstacles.push({ x: cx, z: cz, r: half + 0.12 })
    }
  }
  solid.box(frame, [x0 - 0.3, x1 + 0.3], [0, floorY], [0, depth + 0.3], finish.floor)
  solid.box(frame, [x0, x1], [beamY, slabY], [depth - 0.7, depth], finish.column, { back: true, bottom: true, top: false })
  for (const x of [x0, x1 - 0.6]) solid.box(frame, [x, x + 0.6], [beamY, slabY], [0, depth - 0.7], finish.column, { bottom: true, top: false })
  const [out0, out1, reach] = [x0 - OVERHANG_M, x1 + OVERHANG_M, depth + OVERHANG_M]
  solid.box(frame, [out0, out1], [slabY, deckY], [0, reach], finish.slab, { bottom: true, top: false })
  solid.face(([[out0, 0], [out1, 0], [out1, reach], [out0, reach]] as const).map(([x, d]) => at(frame, x, deckY, d)), [0, 1, 0], finish.deck, [-1, 1, 1, 1])
  const [low, peak] = [deckY + 0.85, deckY + 1.6]
  solid.profile(
    frame,
    [[x0, low], [x0 + width * 0.24, low], [centre, peak], [x1 - width * 0.24, low], [x1, low]],
    deckY,
    [depth, depth + 0.2],
    finish.slab,
    finish.slab,
  )
  for (const x of [x0, x1 - 0.2]) solid.box(frame, [x, x + 0.2], [deckY, low], [0, depth], finish.slab, { bottom: false, back: false })
  if (!look.sign) return
  const [sx, sz] = onWall(frame, centre, depth + 0.24)
  // A coloured board carries two lines and reaches into the peak.
  const size = look.board ? { y: deckY + 0.85, width: 8, height: 1.35 } : { y: deckY + 0.62, width: Math.min(width * 0.62, 14), height: 0.85 }
  signs.push({ id, text: look.sign, x: sx, z: sz, yaw: yawOf(frame), ...size, ...look.board })
}
