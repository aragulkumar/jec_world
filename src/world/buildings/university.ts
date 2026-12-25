/**
 * Building 20, the University Building: four wings round a cricket ground. The pale pink east front
 * was measured in the video at 24.6 s and counted at 22.4 s; the courtyard is seen at 26.6 s. The
 * outer north side is only seen from afar, the south and west sides not at all: they repeat it.
 */
import type { FacadeStyle } from '../../contracts'
import type { MultiPolygon } from '../../data/campus'
import { at, facingEdge, frameBetween, frameOf, onWall, ringEdges, type Frame } from './frames'
import { parapet, yawOf, type Parts } from './parts'
import type { Finish } from './solid'

const LEVELS = 3
const LEVEL_M = 4.5
const BASE_M = 0.3
const ROOF_Y = BASE_M + LEVELS * LEVEL_M
const TOP_Y = 14.7
/** Slots of the front stand on one grid that leaves out the bays behind the porch. */
const SLOT = { from: 3.08, bay: 5.04, south: 10, first: 15, north: 8, door: 3 }
/** The first stretch of the front carries a slightly taller parapet. */
const SOUTH_STEP = { to: 16, riseM: 0.9 }
const CENTRE = { from: 53.5, to: 74.1, topY: 16.2 }
const PORCH = { from: 53.2, to: 75, depth: 10.4, underY: 3.45, glassY: 3.75, topY: 12.2, panel: [60.3, 67.9], columns: [54.4, 62.9, 73.6] }
const LETTERS = { from: 95.5, to: 117, heightM: 1.45 }
/** Openings of the white walls come in groups of three between flat piers. */
const GROUP_M = 4.8

const GOLD: Finish = { color: '#d9b878', surface: 'metal' }
const PEACH: Finish = { color: '#ecc7b2', wear: 0.25 }
const CONCRETE: Finish = { color: '#a5a19b', wear: 0.35, surface: 'concrete' }
const DARK: Finish = { color: '#191b1d', surface: 'metal' }
const GREEN: Finish = { color: '#143d2b', surface: 'metal' }
const PLAIN_WHITE: Finish = { color: '#fbfbf9', surface: 'metal' }
const COLUMN: Finish = { color: '#f4f3f0' }
const GLAZING: Finish = { color: '#6c8586', surface: 'metal' }
const BOARD: Finish = { color: '#7fb4c0', surface: 'metal' }

export function buildUniversity(id: string, polygons: MultiPolygon, style: FacadeStyle, parts: Parts, fine: boolean) {
  const { solid, obstacles, signs } = parts
  const edge = facingEdge(polygons, 'E')
  if (!edge) return
  const front = frameOf(edge)
  const [outer, court] = polygons[0]
  const pink: Finish = { color: style.wall, wear: 0.05 }
  const white: Finish = { color: style.side ?? style.wall, wear: 0.1 }
  const roof: Finish = { color: style.roof, wear: 0.45, surface: 'roof' }

  // East front.
  const south = SLOT.from + SLOT.south * SLOT.bay
  const north = SLOT.from + SLOT.first * SLOT.bay
  const end = Math.min(front.length, north + SLOT.north * SLOT.bay)
  const slots = { name: 'tallSlot', bay: SLOT.bay, from: SLOT.from, floor: 0, seed: 20 } as const
  solid.wall(front, 0, SLOT.from, 0, TOP_Y, pink)
  solid.wall(front, SLOT.from, south, 0, TOP_Y, pink, slots)
  solid.wall(front, south, north, 0, TOP_Y, pink)
  solid.wall(front, north, end, 0, TOP_Y, pink, slots)
  solid.wall(front, end, front.length, 0, TOP_Y, pink)
  parapet(solid, front, 0, front.length, ROOF_Y, TOP_Y, pink, pink)
  solid.box(front, [0, SOUTH_STEP.to], [TOP_Y, TOP_Y + SOUTH_STEP.riseM], [-0.3, 0.02], pink, { back: true })
  const door = SLOT.from + (SLOT.door + 0.5) * SLOT.bay
  solid.box(front, [door - 1.7, door + 1.7], [0, 3.5], [0, 0.25], CONCRETE)
  solid.wall(front, door - 1.4, door + 1.4, 0, 3.15, DARK, undefined, 0.27)

  // Taller plain centre across the whole wing.
  const inner = facingEdge([[court]], 'E')
  const wing = inner ? Math.abs((inner.ax - front.ox) * front.nx + (inner.az - front.oz) * front.nz) : 10
  solid.box(front, [CENTRE.from, CENTRE.to], [ROOF_Y, CENTRE.topY], [-wing, 0.05], pink, { back: true, bottom: false, top: false })
  solid.box(front, [CENTRE.from, CENTRE.to], [CENTRE.topY - 0.3, CENTRE.topY - 0.28], [-wing, 0], roof, { front: false, ends: false, bottom: false })
  solid.wall(front, 66.6, 68.5, PORCH.topY, 13.9, DARK, undefined, 0.08)

  // Red letters on the roof edge of the north half.
  const [lx, lz] = onWall(front, (LETTERS.from + LETTERS.to) / 2, -0.12)
  signs.push({
    id, text: 'Jeppiaar University', x: lx, y: TOP_Y + LETTERS.heightM / 2, z: lz, yaw: yawOf(front),
    width: LETTERS.to - LETTERS.from, height: LETTERS.heightM, ink: '#cf1f2e', ground: null,
  })

  porch()

  // White walls: the other three sides, and all four round the courtyard.
  const walls = [
    ...ringEdges(outer, false).map((item) => ({ frame: frameOf(item), inside: false })),
    ...(court ? ringEdges(court, true).map((item) => ({ frame: frameOf(item), inside: true })) : []),
  ]
  for (const { frame, inside } of walls) {
    if (!inside && frame.nx * front.nx + frame.nz * front.nz > 0.9) continue
    parapet(solid, frame, 0, frame.length, ROOF_Y, TOP_Y - 0.25, white, white)
    if (frame.length < 6) {
      solid.wall(frame, 0, frame.length, 0, TOP_Y - 0.25, white)
      continue
    }
    const groups = Math.round(frame.length / GROUP_M)
    const group = frame.length / groups
    solid.wall(frame, 0, frame.length, 0, TOP_Y - 0.25, white, {
      name: inside ? 'loggia' : 'smallPair', bay: inside ? group / 3 : group, from: 0, floor: BASE_M, seed: 3,
    })
    for (let line = 0; line <= groups; line += 1) {
      const x = Math.min(Math.max(line * group, 0.3), frame.length - 0.3)
      if (inside) solid.box(frame, [x - 0.28, x + 0.28], [0, TOP_Y - 0.25], [0, 0.14], white, { top: false })
      // Stubs of columns along the roof edge.
      if (inside && line % 2 === 0) solid.box(frame, [x - 0.15, x + 0.15], [TOP_Y - 0.25, TOP_Y + 0.6], [-0.3, 0], CONCRETE, { back: true })
    }
  }
  solid.roof(polygons[0], ROOF_Y, roof)

  // Rooms on the two west corners of the roof.
  const west = facingEdge(polygons, 'W')
  if (west) {
    const back = frameOf(west)
    const whole = frameBetween(onWall(front, front.length, 0), onWall(front, 0, 0))
    const reach = Math.abs((back.ox - front.ox) * front.nx + (back.oz - front.oz) * front.nz)
    for (const x of [1, whole.length - 15]) solid.box(whole, [x, x + 14], [ROOF_Y, ROOF_Y + 3.4], [reach - 8, reach - 1], white, { back: true })
  }

  /** Glazed upper floors on white columns, with a square gold funnel round the emblem. */
  function porch() {
    const { from, to, depth, underY, glassY, topY, panel, columns } = PORCH
    const [p0, p1] = panel
    const glass = { name: 'porchPane', bay: 1.04, from, floor: glassY } as const
    solid.wall(front, from, p0, glassY, topY, GLAZING, glass, depth)
    solid.wall(front, p1, to, glassY, topY, GLAZING, { ...glass, from: p1 }, depth)
    solid.box(front, [from, to], [underY, glassY], [0, depth + 0.15], COLUMN, { bottom: true, top: false })
    solid.box(front, [from, to], [topY, topY + 0.12], [0, depth + 0.1], { color: '#94908a', wear: 0.5, surface: 'roof' })
    // Bare concrete floors at both ends.
    const sides: Frame[] = [frameBetween(onWall(front, from, 0), onWall(front, from, depth)), frameBetween(onWall(front, to, depth), onWall(front, to, 0))]
    for (const frame of sides) {
      solid.wall(frame, 0, depth, glassY, topY, PEACH, { name: 'openFloor', bay: depth / 3, from: 0, floor: glassY })
    }
    // Gold funnel: its rim stands proud of the glass, its square back wall holds the emblem.
    const [low, high, proud, rim] = [glassY - 0.1, topY + 0.1, depth + 0.7, 1.35]
    const p = (x: number, y: number, d: number) => at(front, x, y, d)
    const facing = (out: number, side: number, up: number): [number, number, number] => {
      const size = Math.hypot(out, side, up)
      return [(front.nx * out + front.rx * side) / size, up / size, (front.nz * out + front.rz * side) / size]
    }
    const [q0, q1, inLow, inHigh, inner] = [p0 + rim, p1 - rim, low + rim, high - rim, depth + 0.1]
    solid.box(front, [p0, p1], [low, high], [depth, proud], GOLD, { front: false, bottom: true })
    solid.face([p(p0, high, proud), p(p1, high, proud), p(q1, inHigh, inner), p(q0, inHigh, inner)], facing(1, 0, -0.45), GOLD)
    solid.face([p(p0, low, proud), p(p1, low, proud), p(q1, inLow, inner), p(q0, inLow, inner)], facing(1, 0, 0.45), GOLD)
    solid.face([p(p0, low, proud), p(p0, high, proud), p(q0, inHigh, inner), p(q0, inLow, inner)], facing(1, 0.45, 0), GOLD)
    solid.face([p(p1, low, proud), p(p1, high, proud), p(q1, inHigh, inner), p(q1, inLow, inner)], facing(1, -0.45, 0), GOLD)
    solid.wall(front, q0, q1, inLow, inHigh, GOLD, undefined, inner)
    emblem((p0 + p1) / 2, (low + high) / 2)

    for (const x of columns) {
      solid.box(front, [x - 0.3, x + 0.3], [0, underY], [depth - 0.9, depth - 0.3], COLUMN, { back: true, top: false })
      const [cx, cz] = onWall(front, x, depth - 0.6)
      obstacles.push({ x: cx, z: cz, r: 0.5 })
    }
    solid.box(front, [from + 0.4, to - 0.4], [0, 0.3], [0, depth + 0.4], CONCRETE)
    solid.wall(front, from + 0.4, to - 0.4, 0.3, underY, COLUMN, undefined, 0.06)
    solid.wall(front, 62.8, 66.6, 0.3, 3.1, DARK, undefined, 0.09)
    solid.wall(front, 56.5, 60.6, 1.1, 3.1, BOARD, undefined, 0.09)
  }

  /** Green U with a white field; the drawing inside it is only hinted at. */
  function emblem(x: number, y: number) {
    const steps = fine ? 14 : 8
    /** Upright bar with a round foot, `half` wide, its top edge at `top`. */
    const shield = (half: number, top: number, centre: number, d: number, finish: Finish) => {
      const foot = Array.from({ length: steps + 1 }, (_, index) => {
        const angle = Math.PI + (index / steps) * Math.PI
        return at(front, x + Math.cos(angle) * half, centre + Math.sin(angle) * half, d)
      })
      solid.face([at(front, x + half, top, d), at(front, x - half, top, d), ...foot], [front.nx, 0, front.nz], finish)
    }
    const d = PORCH.depth + 0.35
    shield(1.95, y + 2.3, y - 0.45, d, GREEN)
    shield(1.25, y + 2.42, y - 0.45, d + 0.05, PLAIN_WHITE)
    solid.wall(front, x - 2.05, x - 0.9, y + 0.95, y + 1.6, PLAIN_WHITE, undefined, d + 0.05)
    solid.wall(front, x - 1.2, x - 0.9, y + 1.6, y + 2.42, PLAIN_WHITE, undefined, d + 0.05)
    solid.wall(front, x - 2.05, x - 1.2, y + 1.55, y + 2.42, GOLD, undefined, d + 0.05)
    for (const side of [-0.42, 0.42]) solid.wall(front, x + side - 0.32, x + side + 0.32, y + 0.05, y + 0.42, DARK, undefined, d + 0.1)
  }
}
