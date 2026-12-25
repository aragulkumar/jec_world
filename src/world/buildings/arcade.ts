/**
 * The teaching blocks: long three-level walls of paired round arches between pilasters, with taller
 * towers, low gables and a porch. Everything is read from the owner's video through the data in
 * appearance.json; the backs of the blocks are hardly visible there and are drawn from the one back
 * that is (building 15, east side).
 */
import type { ArcadeLook, FacadeStyle, Facing } from '../../contracts'
import type { MultiPolygon, Vec2 } from '../../data/campus'
import { at, facingEdge, frameBetween, frameOf, mix, onWall, type Frame, type Point } from './frames'
import { gable, parapet, porch, type Parts } from './parts'
import type { Finish, Openings } from './solid'

const OPPOSITE: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' }

/** Height of the main parapet above the top floor's ceiling, and of the towers below one more level. */
const PARAPET_M = 0.42
const TOWER_DROP_M = 0.5
const PILASTER = { width: 0.46, proud: 0.3 }
const DOOR = '#3a2c24'

export interface ArcadeBlock {
  id: string
  number: number
  polygons: MultiPolygon
  levels: number
  levelM: number
  style: FacadeStyle
  look: ArcadeLook
  /** the front is known from the video; the back is an estimate */
  fine: boolean
}

interface Run {
  bays: number
  first: number
  tower: 'gable' | 'flat' | undefined
  door: number | undefined
  /** wall x on the front, and the share of the block's length */
  x0: number
  x1: number
  f0: number
  f1: number
  top: number
}

export function buildArcade(block: ArcadeBlock, parts: Parts) {
  const { look, style, levels, levelM, fine } = block
  const { solid, finials } = parts
  const frontEdge = facingEdge(block.polygons, look.front)
  const rearEdge = facingEdge(block.polygons, OPPOSITE[look.front])
  if (!frontEdge || !rearEdge) return
  const front = frameOf(frontEdge)
  const rear = frameOf(rearEdge)
  // Corners named from the viewer in front of the block.
  const [fl, fr] = [onWall(front, 0), onWall(front, front.length)]
  const [rr, rl] = [onWall(rear, 0), onWall(rear, rear.length)]

  const roofY = levels * levelM
  const mainTop = roofY + PARAPET_M
  const towerTop = (levels + 1) * levelM - TOWER_DROP_M
  const total = look.runs.reduce((sum, run) => sum + run.bays, 0)
  const bay = front.length / total
  const rearBay = rear.length / total
  const seed = block.number * 5

  const wall: Finish = { color: style.wall, wear: 0.03 }
  const trim: Finish = { color: style.trim, wear: 0.05 }
  const pilaster: Finish = { color: style.pilaster ?? style.trim, wear: 0.03 }
  const side: Finish = { color: style.side ?? style.wall, wear: 0.06 }
  const back: Finish = { color: style.rear ?? style.wall, wear: 0.3 }
  const roof: Finish = { color: style.roof, wear: 0.25 }

  let first = 0
  const runs: Run[] = look.runs.map(({ bays, tower, door }) => {
    const run = { bays, first, tower, door, x0: first * bay, x1: (first + bays) * bay, f0: first / total, f1: (first + bays) / total, top: tower ? towerTop : mainTop }
    first += bays
    return run
  })
  const topAt = (line: number) => Math.max(...runs.filter((run) => line >= run.first && line <= run.first + run.bays).map((run) => run.top))

  // Front.
  const arches: Openings = { name: 'arcade', bay, from: 0, seed }
  for (const run of runs) {
    if (run.door === undefined) {
      solid.wall(front, run.x0, run.x1, 0, run.top, wall, arches)
    } else {
      const door = run.x0 + run.door * bay
      for (const [x0, x1, openings] of [
        [run.x0, door, arches],
        [door, door + bay, { name: 'doorway', bay, from: door, seed }],
        [door + bay, run.x1, arches],
      ] satisfies [number, number, Openings][]) {
        solid.wall(front, x0, x1, 0, levelM, wall, openings)
        solid.wall(front, x0, x1, levelM, run.top, wall, arches)
      }
    }
  }
  pilasters(front, bay)

  // Back: one shaded window per bay and level between slim pilasters.
  for (const run of runs) {
    solid.wall(rear, rear.length * (1 - run.f1), rear.length * (1 - run.f0), 0, run.top, back, { name: 'window', bay: rearBay, from: 0, seed: seed + 9 })
  }
  pilasters(rear, rearBay)

  function pilasters(frame: Frame, spacing: number) {
    const isFront = frame === front
    for (let line = 0; line <= total; line += 1) {
      const centre = Math.min(Math.max(line * spacing, PILASTER.width / 2), frame.length - PILASTER.width / 2)
      const top = topAt(isFront ? line : total - line)
      solid.box(frame, [centre - PILASTER.width / 2, centre + PILASTER.width / 2], [0, top + 0.02], [0, PILASTER.proud], isFront ? pilaster : back)
      const run = isFront && look.finials ? runs.find((item) => !item.tower && line > item.first && line < item.first + item.bays) : undefined
      if (run) {
        const [x, z] = onWall(frame, centre, 0.02)
        finials.push({ x, y: top, z, color: style.trim })
      }
    }
  }

  // Short ends, up to the height of the outer towers.
  const leftEnd = frameBetween(rl, fl)
  const rightEnd = frameBetween(fr, rr)
  for (const [frame, end, run, atFront] of [
    [leftEnd, look.left, runs[0], leftEnd.length - bay - 0.35],
    [rightEnd, look.right, runs[runs.length - 1], 0.35],
  ] as const) {
    const finish: Finish = { color: end.wall, wear: 0.06 }
    if (!end.arches) {
      solid.wall(frame, 0, frame.length, 0, run.top, finish)
      continue
    }
    solid.wall(frame, 0, atFront, 0, run.top, finish)
    solid.wall(frame, atFront, atFront + bay, 0, run.top, finish, { name: 'arches', bay, from: atFront, seed: seed + 3 })
    solid.wall(frame, atFront + bay, frame.length, 0, run.top, finish)
  }

  // Roofs, parapets and the walls where a tower rises above its neighbour.
  runs.forEach((run, index) => {
    const quad: [Vec2, Vec2, Vec2, Vec2] = [mix(fl, fr, run.f0), mix(fl, fr, run.f1), mix(rl, rr, run.f1), mix(rl, rr, run.f0)]
    const [frontLeft, frontRight, rearRight, rearLeft] = quad
    const low = !run.tower
    const top = run.top
    // Tower roofs in the cream blocks lie almost level with the wall top.
    const deck = low ? roofY : top - (look.towerSides === 'arches' ? 0.75 : 0.2)
    solid.face(quad.map(([x, z]): Point => [x, deck, z]), [0, 1, 0], low ? roof : { ...roof, wear: 0.35 })
    const inner = low ? wall : side
    if (run.tower !== 'gable') parapet(solid, front, run.x0, run.x1, deck, top, inner, trim)
    else gable(solid, front, run.x0, run.x1, top, Math.min(2.2, (run.x1 - run.x0) * 0.2), wall, { color: '#8d8478', wear: 0.1 })
    parapet(solid, rear, rear.length * (1 - run.f1), rear.length * (1 - run.f0), deck, top, inner, trim)
    const leftSide = frameBetween(rearLeft, frontLeft)
    const rightSide = frameBetween(frontRight, rearRight)
    if (low) {
      if (index === 0) parapet(solid, leftSide, 0, leftSide.length, deck, top, inner, trim)
      if (index === runs.length - 1) parapet(solid, rightSide, 0, rightSide.length, deck, top, inner, trim)
      return
    }
    for (const [frame, neighbour, atFront, doorX] of [
      [leftSide, runs[index - 1], leftSide.length - bay - 0.35, leftSide.length - 2.9],
      [rightSide, runs[index + 1], 0.35, 2.9],
    ] as const) {
      parapet(solid, frame, 0, frame.length, deck, top, side, trim)
      if (!neighbour) continue
      if (look.towerSides === 'arches') {
        solid.wall(frame, 0, atFront, roofY, top, side)
        solid.wall(frame, atFront, atFront + bay, roofY, top, side, { name: 'arches', bay, from: atFront, seed: seed + index })
        solid.wall(frame, atFront + bay, frame.length, roofY, top, side)
      } else {
        // The way out onto the main roof, under a small slab.
        solid.wall(frame, 0, frame.length, roofY, top, side)
        solid.face([at(frame, doorX - 0.5, roofY, 0.03), at(frame, doorX + 0.5, roofY, 0.03), at(frame, doorX + 0.5, roofY + 2.1, 0.03), at(frame, doorX - 0.5, roofY + 2.1, 0.03)], [frame.nx, 0, frame.nz], { color: DOOR })
        solid.box(frame, [doorX - 0.8, doorX + 0.8], [roofY + 2.25, roofY + 2.36], [0, 0.6], side, { bottom: true })
      }
    }
  })

  if (look.porch) {
    porch(parts, block.id, front, {
      centre: front.length / 2,
      width: look.porch.bays * bay,
      depth: look.porch.depthM,
      finish: { column: pilaster, slab: trim, deck: { color: '#a8997f', wear: 0.35 }, floor: { color: '#bdb6a7', wear: 0.1 } },
      sign: look.porch.sign,
      fine,
    })
  }
}
