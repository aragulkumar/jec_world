/**
 * Building 8, the Blue Building, which closes the plaza: a wall of blue mirror glass over an open
 * ground floor, a white frame with a tall arch at each end, and a round tower in the middle.
 * Everything on the front was measured in the video at 69.5 s and checked at 61.6 s. The other
 * three sides are not seen and are a plain guess.
 */
import type { FacadeStyle } from '../../contracts'
import type { MultiPolygon } from '../../data/campus'
import { at, facingEdge, frameBetween, frameOf, onWall, ringEdges, type Frame } from './frames'
import { PANE_M, type OpeningName } from './openings'
import { parapet, type Parts } from './parts'
import type { Finish } from './solid'

/** Heights: underside of the glass, tops of the white frames and of the roof edge, and the roof behind it. */
const GLASS_Y = 4.15
const FRAME_Y = 12.95
const TOP_Y = 17.4
const ROOF_Y = 16.4
/** Pane columns across the front; the rows are PANE_M high. */
const PANES = 36
/** White frames, measured from either end of the front: where they start and stop, and how far they stand out. */
const FRAME = { from: 1.6, to: 14.3, proud: 1.2 }
/** Their openings, by centre and panel width. */
const FRAME_OPENINGS: { name: OpeningName; centre: number; width: number }[] = [
  { name: 'glassSlot', centre: 4.1, width: 1.7 },
  { name: 'glassArch', centre: 7.95, width: 3.2 },
  { name: 'glassSlot', centre: 11.8, width: 1.7 },
]
const TOWER = { radius: 3.55, out: 2.4, baseY: 3.8, topY: 17.2, lantern: 2.85, discY: 19.6, disc: 3.8, dome: 2.6, floorY: 5.2, level: 4.3 }
/** Angle of a white strip on the tower and of the three panes between two strips. */
const STRIP_DEG = 12
const FACE_DEG = 40 / 3
const RECESS_M = 5
/** Single panes that stand open, and one that is missing: column, and row of their top edge. */
const OPEN_PANES = [[22, 7], [22, 3], [12, 3], [25, 3]]

const CLADDING: Finish = { color: '#e6eae8', wear: 0.04 }
const MULLION: Finish = { color: '#24386a', surface: 'metal' }
const EDGE: Finish = { color: '#f1f3f1', wear: 0.05 }
const SOFFIT: Finish = { color: '#b9a79c' }
const LOBBY: Finish = { color: '#c9b4a8' }
const FLOOR: Finish = { color: '#a8a49b', wear: 0.1, surface: 'stone' }
const STONE: Finish = { color: '#8d877c', wear: 0.4, surface: 'stone' }
const SASH: Finish = { color: '#5d86cf', surface: 'metal' }
const GAP: Finish = { color: '#10161f', surface: 'metal' }
const WHITE_ROOF: Finish = { color: '#dcdcd6', wear: 0.12, surface: 'roof' }
const UPPER: Finish = { color: '#e3ddc8', wear: 0.12 }

export function buildBlue(polygons: MultiPolygon, style: FacadeStyle, parts: Parts, fine: boolean) {
  const { solid, obstacles } = parts
  const edge = facingEdge(polygons, 'E')
  if (!edge) return
  const front = frameOf(edge)
  const { length } = front
  const middle = length / 2
  const glass = (x0: number, x1: number, y0: number, y1: number) =>
    solid.wall(front, x0, x1, y0, y1, MULLION, { name: 'pane', bay: length / PANES, from: 0, floor: GLASS_Y, level: PANE_M })

  // The glass wall, and the open ground floor under it.
  const [inner0, inner1] = [FRAME.to, length - FRAME.to]
  glass(0, length, FRAME_Y, TOP_Y)
  glass(inner0, inner1, GLASS_Y, FRAME_Y)
  glass(0, FRAME.from, 0, FRAME_Y)
  glass(length - FRAME.from, length, 0, FRAME_Y)
  for (const x of [0, length - 0.3]) solid.box(front, [x, x + 0.3], [0, TOP_Y], [0, 0.12], EDGE, { top: false })
  solid.box(front, [inner0, inner1], [GLASS_Y - 0.25, GLASS_Y], [0, 0.16], EDGE, { bottom: true, ends: false })
  OPEN_PANES.forEach(([column, row], index) => {
    const [x0, x1] = [column, column + 1].map((line) => (line * length) / PANES)
    const y = GLASS_Y + row * PANE_M
    const low = y - PANE_M * 0.94
    solid.face([at(front, x0, low, 0.03), at(front, x1, low, 0.03), at(front, x1, y, 0.03), at(front, x0, y, 0.03)], [front.nx, 0, front.nz], GAP)
    if (index < 3) solid.face([at(front, x0, low + 0.1, 0.5), at(front, x1, low + 0.1, 0.5), at(front, x1, y, 0.05), at(front, x0, y, 0.05)], [front.nx * 0.92, 0.38, front.nz * 0.92], SASH)
  })
  const back = frameBetween(onWall(front, inner0, -RECESS_M), onWall(front, inner1, -RECESS_M))
  solid.wall(back, 0, back.length, 0, GLASS_Y, LOBBY, { name: 'shopfront', bay: back.length / 9, from: 0, floor: 0.3 })
  for (const x of [inner0, inner1]) {
    const facing = x === inner0 ? 1 : -1
    solid.face([at(front, x, 0, -RECESS_M), at(front, x, 0, 0), at(front, x, GLASS_Y, 0), at(front, x, GLASS_Y, -RECESS_M)], [front.rx * facing, 0, front.rz * facing], LOBBY)
  }
  const level = (y: number, d: number, up: 1 | -1, finish: Finish) =>
    solid.face([at(front, inner0, y, -RECESS_M), at(front, inner1, y, -RECESS_M), at(front, inner1, y, d), at(front, inner0, y, d)], [0, up, 0], finish)
  level(GLASS_Y - 0.25, 0, -1, SOFFIT)
  solid.box(front, [inner0, inner1], [0, 0.3], [-RECESS_M, 1.1], FLOOR, { ends: false })
  for (const x of [middle - 13.2, middle + 13.2]) solid.box(front, [x - 0.4, x + 0.4], [0.3, GLASS_Y - 0.25], [-0.75, 0.05], EDGE, { back: true, top: false })
  for (const x of [-9.4, -5.6, 5.6, 9.4]) solid.box(front, [middle + x - 0.22, middle + x + 0.22], [0.3, GLASS_Y - 0.25], [-2.9, -2.46], LOBBY, { back: true, top: false })

  for (const mirrored of [false, true]) {
    const spot = (x: number) => (mirrored ? length - x : x)
    const span = (a: number, b: number): [number, number] => (mirrored ? [spot(b), spot(a)] : [a, b])
    const [x0, x1] = span(FRAME.from, FRAME.to)
    solid.box(front, [x0, x1], [0, FRAME_Y], [0, FRAME.proud], CLADDING, { front: false })
    let left = x0
    const panels = FRAME_OPENINGS.map(({ name, centre, width }) => ({ name, x: spot(centre) - width / 2, width })).sort((a, b) => a.x - b.x)
    for (const { name, x, width } of panels) {
      solid.wall(front, left, x, 0, FRAME_Y, CLADDING, { name: 'cladding', bay: 4, from: 0 }, FRAME.proud)
      solid.wall(front, x, x + width, 0, FRAME_Y, CLADDING, { name, bay: width, from: x, floor: 0.35 }, FRAME.proud)
      left = x + width
    }
    solid.wall(front, left, x1, 0, FRAME_Y, CLADDING, { name: 'cladding', bay: 4, from: 0 }, FRAME.proud)
    // Stone steps before the arches.
    const steps = span(FRAME.from + 0.4, 11.4)
    solid.box(front, steps, [0, 1.15], [FRAME.proud, 2.5], STONE)
    solid.box(front, steps, [0, 0.6], [2.5, 3.1], STONE)
    for (let x = x0 + 0.6; x < x1; x += 1.4) {
      const [cx, cz] = onWall(front, x, 1.6)
      obstacles.push({ x: cx, z: cz, r: 1.1 })
    }
  }

  tower()

  // Sides and back, a guess: white cladding with one row of windows per storey.
  const others = ringEdges(polygons[0][0], false).map(frameOf).filter((frame) => frame.nx * front.nx + frame.nz * front.nz < 0.9)
  for (const frame of others) {
    const bays = Math.round(frame.length / style.bayM)
    solid.wall(frame, 0, frame.length, 0, TOP_Y, CLADDING, { name: 'window', bay: frame.length / bays, from: 0, floor: 0.3, seed: 8 })
    parapet(solid, frame, 0, frame.length, ROOF_Y, TOP_Y, CLADDING, EDGE)
  }
  parapet(solid, front, 0, length, ROOF_Y, TOP_Y, CLADDING, EDGE)

  // Weathered strip along the front, a wide white roof behind it and a taller block at the back (34.3 s, 61.6 s).
  solid.roof(polygons[0], ROOF_Y, { color: style.roof, wear: 0.3, surface: 'roof' })
  solid.box(front, [1.2, length - 1.2], [ROOF_Y, ROOF_Y + 0.35], [-49.5, -12.7], WHITE_ROOF)
  solid.box(front, [middle - 13.4, middle + 13.4], [ROOF_Y, 19.6], [-60.5, -50], UPPER, { back: true })

  function tower() {
    const { radius, out, baseY, topY, lantern, discY, disc, dome, floorY } = TOWER
    const [cx, cz] = onWall(front, middle, out)
    /** Point of the round wall; the angle is measured from straight ahead, to the right. */
    const rim = (degrees: number, r = radius): [number, number] => {
      const angle = (degrees * Math.PI) / 180
      return onWall(front, middle + Math.sin(angle) * r, out + Math.cos(angle) * r)
    }
    const facet = (from: number, to: number): Frame => frameBetween(rim(from), rim(to))
    const pitch = STRIP_DEG + 3 * FACE_DEG
    for (let sector = -2; sector <= 2; sector += 1) {
      const start = sector * pitch - STRIP_DEG / 2
      const strip = facet(start, start + STRIP_DEG)
      solid.wall(strip, 0, strip.length, baseY, topY, CLADDING, { name: 'cladding', bay: 4, from: 0 })
    }
    for (let sector = -3; sector <= 2; sector += 1) {
      const start = sector * pitch + STRIP_DEG / 2
      for (let face = 0; face < 3; face += 1) {
        // The outermost panes run into the glass wall.
        if (Math.abs(start + (face + 0.5) * FACE_DEG) > 138) continue
        const pane = facet(start + face * FACE_DEG, start + (face + 1) * FACE_DEG)
        solid.wall(pane, 0, pane.length, baseY, floorY, CLADDING, { name: 'cladding', bay: 4, from: 0 })
        solid.wall(pane, 0, pane.length, floorY, floorY + 3 * TOWER.level - 0.4, CLADDING, { name: 'towerPane', bay: pane.length, from: 0, floor: floorY, level: TOWER.level, seed: sector * 3 + face + 9 })
        solid.wall(pane, 0, pane.length, floorY + 3 * TOWER.level - 0.4, topY, CLADDING)
      }
    }
    const sides = fine ? 40 : 18
    // Lathes run upwards on the outside, so flat rings are given from the inner to the outer edge going down.
    solid.lathe(cx, cz, [[0, baseY], [radius, baseY]], sides, SOFFIT)
    solid.lathe(cx, cz, [[radius + 0.02, topY - 0.3], [radius + 0.14, topY - 0.28], [radius + 0.14, topY], [lantern, topY]], sides, EDGE)
    for (let face = 0; face < 24; face += 1) {
      const pane = frameBetween(rim(face * 15, lantern), rim((face + 1) * 15, lantern))
      solid.wall(pane, 0, pane.length, topY, discY, CLADDING, { name: 'lantern', bay: pane.length, from: 0, floor: topY, seed: face })
    }
    solid.lathe(cx, cz, [[lantern - 0.3, discY], [disc - 0.2, discY], [disc, discY + 0.12], [disc, discY + 0.8], [disc - 0.25, discY + 0.9], [dome, discY + 0.92]], sides, EDGE)
    const steps = fine ? 8 : 4
    const cap = Array.from({ length: steps + 1 }, (_, step): [number, number] => {
      const angle = (step / steps) * (Math.PI / 2)
      return [step === steps ? 0 : dome * Math.cos(angle), discY + 0.92 + 1.75 * Math.sin(angle)]
    })
    solid.lathe(cx, cz, cap, sides, EDGE, true)
    for (const degrees of [0, 120, 240]) {
      const [x, z] = rim(degrees, 3)
      solid.column(x, z, 0.5, 0, baseY, fine ? 16 : 9, EDGE)
      obstacles.push({ x, z, r: 0.6 })
    }
  }
}
