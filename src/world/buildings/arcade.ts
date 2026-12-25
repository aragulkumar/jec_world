/**
 * The teaching blocks: long three-level walls of paired round arches between pilasters, with taller
 * towers, low gables, roof rooms and a porch. Fronts are read from the owner's video through the data
 * in appearance.json, heights from cameras fitted to its frames. The backs are hardly visible there
 * and are drawn from the one back that is (building 15, towards the gate).
 */
import type { ArcadeEnd, ArcadeLook, ArcadeRun, FacadeStyle, Facing } from '../../contracts'
import type { MultiPolygon, Vec2 } from '../../data/campus'
import { at, facingEdge, frameBetween, frameOf, mix, onWall, ringEdges, type Frame, type Point } from './frames'
import { OPENINGS, type OpeningName } from './openings'
import { gable, parapet, porch, yawOf, type Parts } from './parts'
import type { Edges, Finish, Openings } from './solid'

const OPPOSITE: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' }

/** Parapet above the main roof, tower eaves below one more level, and the rise of the gables. */
const PARAPET_M = 0.65
const TOWER_DROP_M = 0.5
const GABLE_M = 2.4
const PILASTER = { width: 0.5, proud: 0.3 }
/** Roof rooms stand this far behind the front of their tower. */
const SETBACK_M = 3.6
/** Wall between the front corner and the first arch of an end wall. */
const CORNER_M = 0.35
const DOOR: Finish = { color: '#3a2c24', surface: 'metal' }
const GABLE_COPING: Finish = { color: '#8d8478', wear: 0.1 }
const BOARD: Finish = { color: '#6f7db8', surface: 'metal' }
const SHADE: Finish = { color: '#d6d1c8', wear: 0.3, surface: 'concrete' }
const TANK: Finish = { color: '#f1f1ee', surface: 'metal' }

export interface ArcadeBlock {
  id: string
  number: number
  polygons: MultiPolygon
  levels: number
  levelM: number
  style: FacadeStyle
  look: ArcadeLook
  fine: boolean
  /** close enough to see that the sills stand out of the wall */
  near?: boolean
}

interface Run extends ArcadeRun {
  /** pilaster line at its left end, counted along the front */
  first: number
  /** share of the block's length */
  f0: number
  f1: number
  /** wall top at the front, and at the back where a roof room is flush with it */
  top: number
  rearTop: number
}

/** A front with a step in it: the two stretches as blocks of their own, meeting in a plain wall. */
function stepped(block: ArcadeBlock, bays: number): ArcadeBlock[] {
  const rearEdge = facingEdge(block.polygons, OPPOSITE[block.look.front])
  const longest = facingEdge(block.polygons, block.look.front)
  if (!rearEdge || !longest) return []
  const rear = frameOf(rearEdge)
  const along = frameOf(longest)
  const from = (frame: Frame) => (frame.ox - along.ox) * along.rx + (frame.oz - along.oz) * along.rz
  const fronts = ringEdges(block.polygons[0][0], false)
    .filter((edge) => edge.length > 8 && edge.nx * longest.nx + edge.nz * longest.nz > 0.9)
    .map(frameOf)
    .sort((a, b) => from(a) - from(b))
  /** Point of the back wall behind a point of the front. */
  const behind = ([x, z]: Vec2): Vec2 => onWall(rear, (x - rear.ox) * rear.rx + (z - rear.oz) * rear.rz)
  const { runs, left, right, porch: _porch, sheds: _sheds, stepAfter: _step, ...rest } = block.look
  let count = 0
  const cut = runs.findIndex((run) => (count += run.bays) === bays) + 1
  const inner: ArcadeEnd = { wall: block.style.wall, arches: false }
  return fronts.slice(0, 2).map((front, index) => {
    const [l, r] = [onWall(front, 0), onWall(front, front.length)]
    const back = index === 0 ? [behind(r), onWall(rear, rear.length)] : [onWall(rear, 0), behind(l)]
    const look = index === 0 ? { ...rest, runs: runs.slice(0, cut), left, right: inner } : { ...rest, runs: runs.slice(cut), left: inner, right }
    return { ...block, id: `${block.id}-${index}`, polygons: [[[l, r, ...back]]], look }
  })
}

export function buildArcade(block: ArcadeBlock, parts: Parts) {
  if (block.look.stepAfter) {
    for (const part of stepped(block, block.look.stepAfter)) buildArcade(part, parts)
    return
  }
  const { look, style, levels, levelM, fine, near = false } = block
  const { solid, finials } = parts
  const frontEdge = facingEdge(block.polygons, look.front)
  const rearEdge = facingEdge(block.polygons, OPPOSITE[look.front])
  if (!frontEdge || !rearEdge) return
  const front = frameOf(frontEdge)
  const rear = frameOf(rearEdge)
  // Corners named from the viewer in front of the block.
  const [fl, fr] = [onWall(front, 0), onWall(front, front.length)]
  const [rr, rl] = [onWall(rear, 0), onWall(rear, rear.length)]
  const depth = Math.hypot(rl[0] - fl[0], rl[1] - fl[1])

  const base = look.baseM
  const roofY = base + levels * levelM
  const mainTop = roofY + PARAPET_M
  const towerTop = roofY + levelM - TOWER_DROP_M
  const total = look.runs.reduce((sum, run) => sum + run.bays, 0)
  const bay = front.length / total
  const rearBay = rear.length / total
  const seed = block.number * 5
  const [pair, sidePair]: ['arcade' | 'tallArcade', OpeningName] = look.arches === 'tall' ? ['tallArcade', 'tallArches'] : ['arcade', 'arches']
  /** One opening per bay and level. */
  const rows = (name: OpeningName, width: number, from: number, shift = 0): Openings => ({ name, bay: width, from, floor: base, level: levelM, seed: seed + shift })

  const wall: Finish = { color: style.wall, wear: 0.03 }
  const trim: Finish = { color: style.trim, wear: 0.05 }
  const pilaster: Finish = { color: style.pilaster ?? style.trim, wear: 0.03 }
  const side: Finish = { color: style.side ?? style.wall, wear: 0.06 }
  const back: Finish = look.back ? { color: look.back.wall, wear: 0.12 } : { color: style.rear ?? style.wall, wear: 0.3 }
  const backPilaster: Finish = look.back ? { color: look.back.pilaster, wear: 0.05 } : back
  const roof: Finish = { color: style.roof, wear: 0.25, surface: 'roof' }

  /** Edges of a wall that ends under a coping, or runs on into a gable. */
  const under = (run: Run, y0 = 0, coped = run.tower !== 'gable'): Edges => [y0 < 0.01 ? -1 : 0, 0, coped ? -1 : 0, 0]

  /** Front wall with rows of arches; close up their sills are solid, where the shader only draws them. */
  const arches = (run: Run, x0: number, x1: number, y0: number, y1: number, edges?: Edges) => {
    solid.wall(front, x0, x1, y0, y1, wall, rows(pair, bay, 0), 0, edges)
    if (!near) return
    const { width, gap, sill, ledge, level } = OPENINGS[pair]
    for (let index = Math.round(x0 / bay); (index + 0.5) * bay < x1; index += 1) {
      for (let floorY = base; floorY + levelM * 0.5 < Math.min(y1, run.top); floorY += levelM) {
        if (floorY + levelM * 0.5 < y0) continue
        const top = floorY + (sill * levelM) / level
        for (const side of [-1, 1]) {
          const centre = (index + 0.5) * bay + (side * (gap + width)) / 2
          solid.box(front, [centre - width / 2 - 0.1, centre + width / 2 + 0.1], [top - ledge, top + 0.012], [0, 0.085], trim, { bottom: true })
        }
      }
    }
  }

  let first = 0
  const runs: Run[] = look.runs.map((run) => {
    const top = run.tower ? towerTop : mainTop
    const item = { ...run, first, f0: first / total, f1: (first + run.bays) / total, top, rearTop: top + (run.room?.riseM ?? 0) }
    first += run.bays
    return item
  })

  // Front. The bays behind the porch and the marked tower bays have doorways instead of arches.
  for (const run of runs) {
    const [x0, x1] = [run.first * bay, (run.first + run.bays) * bay]
    const behindPorch = look.porch && run.tower && x0 < front.length / 2 && x1 > front.length / 2
    if (look.porch && !run.tower && x0 < front.length / 2 && x1 > front.length / 2) {
      // Three or four doorways in the middle of a front without a central tower.
      const half = total % 2 === 0 ? 2 : 1.5
      const [d0, d1] = [(total / 2 - half) * bay, (total / 2 + half) * bay]
      const sill = base + levelM
      arches(run, x0, x1, sill, run.top, under(run, sill))
      arches(run, x0, d0, 0, sill)
      solid.wall(front, d0, d1, 0, sill, wall, { name: 'portal', bay, from: d0, floor: base, seed })
      arches(run, d1, x1, 0, sill)
      continue
    }
    if (!behindPorch && run.door === undefined) {
      arches(run, x0, x1, 0, run.top, under(run))
      continue
    }
    const upstairs = base + levelM
    arches(run, x0, x1, upstairs, run.top, under(run, upstairs))
    if (behindPorch) {
      solid.wall(front, x0, x1, 0, upstairs, wall, { name: 'portal', bay, from: x0, floor: base, seed })
      continue
    }
    const door = x0 + (run.door ?? 0) * bay
    arches(run, x0, door, 0, upstairs)
    solid.wall(front, door, door + bay, 0, upstairs, wall, { name: 'doorway', bay, from: door, seed })
    arches(run, door + bay, x1, 0, upstairs)
    if (run.doorFrame === 'box') {
      for (const x of [door + 0.25, door + bay - 0.55]) solid.box(front, [x, x + 0.3], [0, 3.55], [0, 1], side, { top: false })
      solid.box(front, [door + 0.1, door + bay - 0.1], [3.55, 3.85], [0, 1.15], trim, { bottom: true })
    } else if (run.doorFrame === 'board') {
      const middle = door + bay / 2
      solid.box(front, [middle - 1.35, middle + 1.35], [3.95, 4.75], [0, 0.14], BOARD, { bottom: false })
    }
  }

  // Back: one window per bay and level, or as building 15 shows it from the gate: small windows under
  // deep shades, louvres in the inner bays of the towers, and blank walls round the roof rooms.
  const shaded = (run: Run, index: number): { name: OpeningName; shade: number } => {
    if (!run.tower) return { name: 'slit', shade: 1.65 }
    if (run.bays === 3) return index === 1 ? { name: 'louvre', shade: 0 } : { name: 'slit', shade: 1.65 }
    // Seen from behind the bays run the other way.
    return { name: 'louvre', shade: index === (run.first === 0 ? run.bays - 1 : 0) ? 2.3 : 0 }
  }
  for (const run of runs) {
    const [x0, x1] = [rear.length * (1 - run.f1), rear.length * (1 - run.f0)]
    if (!look.back) {
      solid.wall(rear, x0, x1, 0, run.rearTop, back, rows('backWindow', rearBay, 0, 9), 0, under(run, 0, true))
      continue
    }
    if (!run.tower) solid.wall(rear, x0, x1, 0, run.top, back, rows('slit', rearBay, 0, 9), 0, under(run, 0, run.rearTop === run.top))
    solid.wall(rear, x0, x1, run.top, run.rearTop, back, undefined, 0, under(run, run.top, true))
    for (let index = 0; index < run.bays; index += 1) {
      const { name, shade } = shaded(run, index)
      const from = x0 + index * rearBay
      if (run.tower) solid.wall(rear, from, from + rearBay, 0, run.top, back, rows(name, rearBay, from, 9))
      const middle = from + rearBay / 2
      for (let storey = 0; shade > 0 && storey < (run.tower ? levels + 1 : levels); storey += 1) {
        const y = base + storey * levelM + 2.32
        solid.box(rear, [middle - shade / 2, middle + shade / 2], [y, y + 0.14], [0, 0.6], SHADE, { bottom: true, ends: fine })
      }
    }
  }

  for (const [frame, spacing, finish, atFront] of [
    [front, bay, pilaster, true],
    [rear, rearBay, backPilaster, false],
  ] as const) {
    const half = (atFront || !look.back ? PILASTER.width : 0.34) / 2
    const turrets = look.finials === 'both' || (atFront && look.finials === 'front')
    for (let index = 0; index <= total; index += 1) {
      const line = atFront ? index : total - index
      const centre = Math.min(Math.max(index * spacing, half), frame.length - half)
      const beside = runs.filter((run) => line >= run.first && line <= run.first + run.bays)
      const top = Math.max(...beside.map((run) => (atFront ? run.top : run.rearTop)))
      solid.box(frame, [centre - half, centre + half], [0, top + 0.02], [0, PILASTER.proud], finish, { flush: index === 0 ? 'left' : index === total ? 'right' : undefined })
      if (!turrets || beside.length > 1 || beside[0].tower) continue
      const [x, z] = onWall(frame, centre, -0.05)
      finials.push({ x, y: top, z, yaw: yawOf(frame), color: style.trim })
    }
  }

  // Short ends, up to the height of the outer towers.
  const leftEnd = frameBetween(rl, fl)
  const rightEnd = frameBetween(fr, rr)
  for (const [frame, end, run, atFront] of [
    [leftEnd, look.left, runs[0], leftEnd.length - bay - CORNER_M],
    [rightEnd, look.right, runs[runs.length - 1], CORNER_M],
  ] as const) {
    const finish: Finish = { color: end.wall, wear: end.wear ?? 0.06 }
    if (end.stripes) {
      const count = Math.round(frame.length / 1.6)
      const stripe = frame.length / count
      for (let index = 0; index < count; index += 1) {
        solid.wall(frame, index * stripe, (index + 1) * stripe, 0, run.top, index % 2 === 0 ? { color: end.stripes, wear: 0.05 } : finish, undefined, 0, under(run, 0, true))
      }
      continue
    }
    if (!end.arches) {
      solid.wall(frame, 0, frame.length, 0, run.top, finish, undefined, 0, under(run, 0, true))
      continue
    }
    const edges = under(run, 0, true)
    solid.wall(frame, 0, atFront, 0, run.top, finish, undefined, 0, edges)
    solid.wall(frame, atFront, atFront + bay, 0, run.top, finish, rows(sidePair, bay, atFront, 3), 0, edges)
    solid.wall(frame, atFront + bay, frame.length, 0, run.top, finish, undefined, 0, edges)
  }

  const flat = (corners: Vec2[], y: number, wear = 0.25) => solid.face(corners.map(([x, z]): Point => [x, y, z]), [0, 1, 0], { ...roof, wear }, [-1, -1, -1, -1])

  runs.forEach((run, index) => {
    /** Point on the block at either side of the run, from the front (0) to the back (1). */
    const spot = (right: boolean, t: number): Vec2 => {
      const f = right ? run.f1 : run.f0
      return mix(mix(fl, fr, f), mix(rl, rr, f), t)
    }
    const outline = [spot(false, 0), spot(true, 0), spot(true, 1), spot(false, 1)]
    const across: [number, number] = [front.length * run.f0, front.length * run.f1]
    const behind: [number, number] = [rear.length * (1 - run.f1), rear.length * (1 - run.f0)]
    if (!run.tower) {
      flat(outline, roofY)
      parapet(solid, front, ...across, roofY, run.top, wall, trim)
      parapet(solid, rear, ...behind, roofY, run.top, wall, trim)
      if (index === 0) parapet(solid, leftEnd, 0, leftEnd.length, roofY, run.top, wall, trim)
      if (index === runs.length - 1) parapet(solid, rightEnd, 0, rightEnd.length, roofY, run.top, wall, trim)
      return
    }

    // Tower roofs lie lower behind the white side walls than behind the plain ones.
    const deck = run.top - (look.towerSides === 'arches' ? 0.75 : 0.2)
    const cut = run.room ? SETBACK_M / depth : 1
    flat(outline, deck, 0.35)
    if (run.tower === 'gable') gable(solid, front, ...across, run.top, GABLE_M, wall, GABLE_COPING)
    else parapet(solid, front, ...across, deck, run.top, side, trim)
    if (!run.room) parapet(solid, rear, ...behind, deck, run.top, side, trim)

    const flanks = [
      { frame: frameBetween(spot(false, 1), spot(false, 0)), neighbour: runs[index - 1], fromFront: (x: number, length: number) => length - x, inward: index > runs.length / 2 },
      { frame: frameBetween(spot(true, 0), spot(true, 1)), neighbour: runs[index + 1], fromFront: (x: number) => x, inward: index < runs.length / 2 },
    ]
    for (const { frame, neighbour, fromFront, inward } of flanks) {
      const { length } = frame
      const stretch = (a: number, b: number): [number, number] => {
        const [p, q] = [fromFront(a, length), fromFront(b, length)]
        return p < q ? [p, q] : [q, p]
      }
      parapet(solid, frame, ...stretch(0, length * cut), deck, run.top, side, trim)
      if (!neighbour) continue
      if (look.towerSides === 'arches') {
        const [a0, a1] = stretch(CORNER_M, CORNER_M + bay)
        const edges: Edges = [-1, 0, -1, 0]
        solid.wall(frame, 0, a0, roofY, run.top, side, undefined, 0, edges)
        solid.wall(frame, a0, a1, roofY, run.top, side, rows(sidePair, bay, a0, index), 0, edges)
        solid.wall(frame, a1, length, roofY, run.top, side, undefined, 0, edges)
      } else {
        // The way out onto the main roof, under a small slab.
        solid.wall(frame, 0, length, roofY, run.top, side, undefined, 0, [-1, 0, -1, 0])
        const [d0, d1] = stretch(2.4, 3.4)
        const corners: [number, number][] = [[d0, roofY], [d1, roofY], [d1, roofY + 2.1], [d0, roofY + 2.1]]
        solid.face(corners.map(([x, y]) => at(frame, x, y, 0.03)), [frame.nx, 0, frame.nz], DOOR, [-1, 1, 1, 1])
        solid.box(frame, [d0 - 0.3, d1 + 0.3], [roofY + 2.25, roofY + 2.36], [0, 0.6], side, { bottom: true })
      }
      if (run.stair && inward) outsideStair(frame, fromFront(10, length), fromFront(4, length), deck)
    }
    if (run.room) roofRoom(run, run.room, deck, cut, spot)
  })

  /** Solid flight with a parapet on its open side, from the main roof up to a tower roof. */
  function outsideStair(frame: Frame, low: number, high: number, deck: number) {
    const [a, b]: [[number, number], [number, number]] = low < high ? [[low, roofY], [high, deck]] : [[high, deck], [low, roofY]]
    solid.profile(frame, [a, b], roofY, [0, 1.3], side, side)
    solid.beam(frame, a, b, [0, 0.95], [1.2, 1.34], trim)
  }

  /**
   * White room or raised parapet on the back part of a tower, flush with its sides and back. Tall ones
   * have arches to the front; the tall open one of building 15 holds water tanks.
   */
  function roofRoom(run: Run, room: NonNullable<ArcadeRun['room']>, deck: number, cut: number, spot: (right: boolean, t: number) => Vec2) {
    const top = run.top + room.riseM
    const tall = room.riseM > 2.5
    const inside = !room.open ? top - 0.25 : tall ? top - 2.3 : deck + 0.02
    const corners = [spot(false, cut), spot(true, cut), spot(true, 1), spot(false, 1)]
    flat(corners, inside, 0.3)
    corners.forEach((corner, index) => {
      const frame = frameBetween(corner, corners[(index + 1) % 4])
      parapet(solid, frame, 0, frame.length, inside, top, side, trim)
      // The back wall already reaches this high.
      if (index === 2) return
      const openings = index === 0 && tall ? { ...rows('roomArches', bay, 0, 7), floor: run.top } : undefined
      solid.wall(frame, 0, frame.length, index === 0 ? deck : run.top, top, side, openings, 0, [index === 0 ? -1 : 0, 1, -1, 1])
    })
    if (!room.open || !tall) return
    for (const share of [0.16, 0.34, 0.66, 0.84]) {
      const [x, z] = mix(mix(corners[0], corners[1], share), mix(corners[3], corners[2], share), 0.72)
      solid.lathe(x, z, [[0.95, inside], [0.95, inside + 1.5], [0.55, inside + 1.95], [0, inside + 2.05]], fine ? 12 : 6, TANK)
    }
  }

  for (const shed of look.sheds ?? []) {
    const [near, far] = [0.52, 0.97]
    const spot = (f: number, t: number) => mix(mix(fl, fr, f), mix(rl, rr, f), t)
    const corners = [spot(shed.from, near), spot(shed.to, near), spot(shed.to, far), spot(shed.from, far)]
    const top = roofY + shed.riseM
    flat(corners, top, 0.3)
    corners.forEach((corner, index) => {
      const frame = frameBetween(corner, corners[(index + 1) % 4])
      const windows = Math.max(1, Math.round(frame.length / 3.4))
      solid.wall(frame, 0, frame.length, roofY, top, side, index === 0 ? { name: 'window', bay: frame.length / windows, from: 0, floor: roofY, level: levelM, seed } : undefined, 0, [-1, 1, -1, 1])
      solid.box(frame, [-0.3, frame.length + 0.3], [top, top + 0.16], [-0.3, 0.35], SHADE, { back: true, bottom: true })
    })
  }

  if (look.porch) {
    const { bays, depthM, columns, round, sign, board } = look.porch
    porch(parts, block.id, front, {
      centre: front.length / 2,
      width: bays * bay,
      depth: depthM,
      floorY: base,
      deckY: base + levelM - 0.35,
      columns: columns.map((column) => column * bay),
      round: round ?? false,
      finish: { column: pilaster, slab: trim, deck: { color: '#a8997f', wear: 0.35, surface: 'roof' }, floor: { color: '#bdb6a7', wear: 0.1, surface: 'stone' } },
      sign,
      board,
      fine,
    })
  }
}
