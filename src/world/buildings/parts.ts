/** What a building builder produces, and the pieces several buildings share. */
import { at, onWall, type Frame, type Point } from './frames'
import type { Finish, Solid } from './solid'

export interface FinialPlacement {
  x: number
  y: number
  z: number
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

/** Upstand round a roof: coping with a small overhang and the inner face seen from above. */
export function parapet(solid: Solid, frame: Frame, x0: number, x1: number, roofY: number, top: number, wall: Finish, coping: Finish) {
  const thick = 0.26
  solid.box(frame, [x0, x1], [top - 0.12, top], [-thick, 0.09], coping, { back: true, ends: false })
  if (top - 0.12 - roofY < 0.02) return
  const p = (x: number, y: number): Point => at(frame, x, y, -thick)
  solid.face([p(x0, roofY), p(x1, roofY), p(x1, top - 0.12), p(x0, top - 0.12)], [-frame.nx, 0, -frame.nz], wall)
}

/** Low gable standing on a wall top, with a thin projecting coping along both slopes. */
export function gable(solid: Solid, frame: Frame, x0: number, x1: number, base: number, rise: number, wall: Finish, coping: Finish) {
  const mid = (x0 + x1) / 2
  solid.profile(frame, [[x0, base], [mid, base + rise], [x1, base]], base, [-0.3, 0], wall, coping)
  for (const [ax, bx, ay, by] of [[x0 - 0.12, mid, base, base + rise], [mid, x1 + 0.12, base + rise, base]]) {
    const p = (x: number, y: number, d: number) => at(frame, x, y, d)
    const run = Math.hypot(bx - ax, by - ay)
    const [slope, flat] = [(by - ay) / run, (bx - ax) / run]
    const up: Point = [-frame.rx * slope, flat, -frame.rz * slope]
    solid.face([p(ax, ay - 0.15, 0.1), p(bx, by - 0.15, 0.1), p(bx, by + 0.03, 0.1), p(ax, ay + 0.03, 0.1)], [frame.nx, 0, frame.nz], coping)
    solid.face([p(ax, ay + 0.03, -0.32), p(bx, by + 0.03, -0.32), p(bx, by + 0.03, 0.1), p(ax, ay + 0.03, 0.1)], up, coping)
    solid.face([p(ax, ay - 0.15, 0), p(bx, by - 0.15, 0), p(bx, by - 0.15, 0.1), p(ax, ay - 0.15, 0.1)], [-up[0], -up[1], -up[2]], coping)
  }
}

export interface PorchLook {
  centre: number
  width: number
  depth: number
  finish: { column: Finish; slab: Finish; deck: Finish; floor: Finish }
  sign?: string
  fine: boolean
}

const COLUMN_R = 0.52
/** underside of the beams, underside and top of the slab */
const PORCH_Y = { beam: 3.7, slab: 4.25, deck: 4.42 }

/** One-storey porch: thick round columns in pairs, a flat roof and a front edge rising to a low peak. */
export function porch(parts: Parts, id: string, frame: Frame, look: PorchLook) {
  const { solid, obstacles, signs } = parts
  const { centre, width, depth, finish } = look
  const x0 = centre - width / 2
  const x1 = centre + width / 2
  const sides = look.fine ? 16 : 7
  const pair = Math.min(4.2, width * 0.2)
  for (const x of [x0 + 0.9, x0 + 0.9 + pair, x1 - 0.9 - pair, x1 - 0.9]) {
    for (const d of [0.85, depth - 0.85]) {
      const [cx, cz] = onWall(frame, x, d)
      solid.column(cx, cz, COLUMN_R, 0, PORCH_Y.beam, sides, finish.column)
      obstacles.push({ x: cx, z: cz, r: COLUMN_R + 0.05 })
    }
  }
  solid.box(frame, [x0 - 0.3, x1 + 0.3], [0, 0.14], [0, depth + 0.3], finish.floor)
  solid.box(frame, [x0, x1], [PORCH_Y.beam, PORCH_Y.slab], [depth - 0.7, depth], finish.slab, { back: true, bottom: true, top: false })
  for (const x of [x0, x1 - 0.7]) solid.box(frame, [x, x + 0.7], [PORCH_Y.beam, PORCH_Y.slab], [0, depth - 0.7], finish.slab, { bottom: true, top: false })
  solid.box(frame, [x0 - 0.32, x1 + 0.32], [PORCH_Y.slab, PORCH_Y.deck], [0, depth + 0.32], finish.slab, { bottom: true, top: false })
  const deck = [[x0 - 0.32, 0], [x1 + 0.32, 0], [x1 + 0.32, depth + 0.32], [x0 - 0.32, depth + 0.32]]
  solid.face(deck.map(([x, d]) => at(frame, x, PORCH_Y.deck, d)), [0, 1, 0], finish.deck)
  solid.profile(
    frame,
    [[x0, PORCH_Y.deck + 0.62], [centre, PORCH_Y.deck + 1.75], [x1, PORCH_Y.deck + 0.62]],
    PORCH_Y.deck,
    [depth - 0.2, depth],
    finish.slab,
    finish.slab,
  )
  for (const x of [x0, x1 - 0.2]) solid.box(frame, [x, x + 0.2], [PORCH_Y.deck, PORCH_Y.deck + 0.55], [0, depth - 0.2], finish.slab, { bottom: false })
  if (!look.sign) return
  const [sx, sz] = onWall(frame, centre, depth + 0.03)
  signs.push({ id, text: look.sign, x: sx, y: PORCH_Y.deck + 0.68, z: sz, yaw: Math.atan2(frame.nx, frame.nz), width: Math.min(width * 0.6, 13), height: 0.95 })
}
