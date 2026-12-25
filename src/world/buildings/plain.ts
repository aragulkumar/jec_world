/**
 * The four plain buildings: the hostel (1), the one-storey hall with bare columns on its roof (18),
 * the weathered block behind the University Building (19) and the small house with a domed kiosk on
 * its roof (21). Fronts follow the video where it shows them; each function says what is a guess.
 */
import type { FacadeStyle } from '../../contracts'
import type { MultiPolygon } from '../../data/campus'
import { at, facingEdge, frameOf, onWall, ringEdges, type Frame } from './frames'
import { parapet, type Parts } from './parts'
import type { Finish } from './solid'

export type PlainModel = 'hostel' | 'hall' | 'block' | 'kiosk'

const DARK: Finish = { color: '#2a2f31', surface: 'metal' }
const SHADE: Finish = { color: '#a19c93', wear: 0.4, surface: 'concrete' }
const STAIN: Finish = { color: '#8f8a82', wear: 0.8, surface: 'concrete' }

/** Openings that divide a wall into whole bays of about `bay` metres. */
const rows = (name: 'window' | 'smallPair' | 'hallArch', x0: number, x1: number, bay: number, level?: number) => {
  const width = (x1 - x0) / Math.max(1, Math.round((x1 - x0) / bay))
  return { name, bay: width, from: x0, level }
}

/** `model` is one of the above, or for a building without a recorded look just the height to draw it at. */
export function buildPlain(model: PlainModel | number, polygons: MultiPolygon, style: FacadeStyle, parts: Parts, fine: boolean) {
  const { solid, obstacles } = parts
  const eastEdge = facingEdge(polygons, 'E')
  if (!eastEdge) return
  const east = frameOf(eastEdge)
  const wall: Finish = { color: style.wall, wear: 0.15 }
  const trim: Finish = { color: style.trim, wear: 0.2 }
  const roof: Finish = { color: style.roof, wear: 0.7, surface: 'roof' }
  const outer = polygons[0].flatMap((ring, index) => ringEdges(ring, index > 0).map((edge) => ({ frame: frameOf(edge), court: index > 0 })))
  const facing = (frame: Frame, other: Frame) => frame.nx * other.nx + frame.nz * other.nz

  if (model === 'hostel') hostel()
  else if (model === 'hall') hall()
  else if (model === 'block') block()
  else if (model === 'kiosk') kiosk()
  else boxed(model)

  function boxed(top: number) {
    solid.roof(polygons[0], top - 0.8, roof)
    for (const { frame } of outer) {
      solid.wall(frame, 0, frame.length, 0, top, wall, rows('window', 0, frame.length, 4.8))
      parapet(solid, frame, 0, frame.length, top - 0.8, top, wall, trim)
    }
  }

  /** Three low storeys. East side (1.8 s, 52.8 s) as seen; south side roughly; the rest is a guess. */
  function hostel() {
    const [roofY, top, level] = [9.4, 10, 3.3]
    const beige: Finish = { color: '#e6dcb6', wear: 0.2 }
    solid.roof(polygons[0], roofY, roof)
    for (const { frame, court } of outer) {
      const { length } = frame
      const paint = !court && frame.nz > 0.7 ? beige : wall
      parapet(solid, frame, 0, length, roofY, top, paint, trim)
      if (frame.ox === east.ox && frame.oz === east.oz) continue
      solid.wall(frame, 0, length, 0, top, paint, paint === beige ? rows('smallPair', 0, length, 8.8, level) : rows('window', 0, length, 5, level))
    }
    // The beige end, two columns of windows with small ones between them, then white.
    const plan = [[0, 4.6, 'window'], [4.6, 8.7, 'smallPair'], [8.7, 13.2, 'window'], [13.2, 17, 'window'], [17, 21, 'smallPair']] as const
    for (const [x0, x1, name] of plan) solid.wall(east, x0, x1, 0, top, x1 < 14 ? beige : wall, rows(name, x0, x1, x1 - x0, level))
    const [p0, p1, depth] = [48, 64, 3]
    solid.wall(east, 21, p0, 0, top, wall, rows('window', 21, p0, 4.6, level))
    solid.wall(east, p0, p1, level, top, wall, { ...rows('window', p0, p1, 4, level), floor: 0 })
    solid.wall(east, p0, p1, 0, level, DARK)
    solid.wall(east, p1, east.length, 0, top, wall, rows('window', p1, east.length, 4.6, level))
    // Portico on square posts.
    solid.box(east, [p0, p1], [level - 0.45, level + 0.1], [0, depth], trim, { bottom: true })
    solid.box(east, [p0, p1], [0, 0.18], [0, depth], SHADE)
    for (const x of [p0, (p0 + p1) / 2 - 0.25, p1 - 0.5]) {
      solid.box(east, [x, x + 0.5], [0.18, level - 0.45], [depth - 0.5, depth], trim, { back: true, top: false })
      const [cx, cz] = onWall(east, x + 0.25, depth - 0.25)
      obstacles.push({ x: cx, z: cz, r: 0.45 })
    }
    // White rooms on the roof.
    for (const [x0, x1] of [[49, 56], [59, 65], [80, 92]]) {
      solid.box(east, [x0, x1], [roofY, roofY + 2.3], [-7.5, -2], wall, { back: true, bottom: false })
    }
  }

  /** One tall storey under round arches (26.6 s, 61.6 s), roof from 34.3 s. North and west sides are a guess. */
  function hall() {
    const [roofY, top] = [5.4, 5.8]
    solid.roof(polygons[0], roofY, roof)
    for (const { frame } of outer) {
      const { length } = frame
      const front = facing(frame, east) > 0.9 && length < 25
      solid.wall(frame, 0, length, 0, top, wall, length > 4 ? rows('hallArch', 0, length, front ? 4.9 : 4.4) : undefined)
      parapet(solid, frame, 0, length, roofY, top, wall, trim)
    }
    // The east side is mapped in several pieces; the roof is laid out from its south end.
    const south = Math.min(...polygons[0][0].map(([x, z]) => (x - east.ox) * east.rx + (z - east.oz) * east.rz))
    // The inner roof stands a step higher than the strip over the arcade.
    solid.box(east, [south + 8, south + 92], [roofY, roofY + 0.7], [-60, -8], roof)
    const posts: [number, number][] = []
    for (let x = 10; x <= 91; x += 9) for (let d = -58; d <= -9; d += 7) posts.push([x, d])
    for (let x = 24; x <= 60; x += 9) for (let d = -92; d <= -64; d += 7) posts.push([x, d])
    for (const [x, d] of posts) {
      const foot = d < -60 ? roofY : roofY + 0.7
      solid.box(east, [south + x, south + x + 0.32], [foot, foot + 3.6], [d, d + 0.32], STAIN, { back: true, bottom: false, top: fine })
    }
  }

  /** Only its roof is seen (25.4 s, 34.3 s); height, walls and windows are a guess. */
  function block() {
    const [roofY, top] = [12.3, 13.2]
    solid.roof(polygons[0], roofY, roof)
    for (const { frame } of outer) {
      solid.wall(frame, 0, frame.length, 0, top, wall, rows('window', 0, frame.length, 4.8))
      parapet(solid, frame, 0, frame.length, roofY, top, wall, trim)
    }
    solid.box(east, [44, 51], [roofY, roofY + 2.4], [-33, -26], wall, { back: true, bottom: false })
  }

  /** East and north sides as in 22.4 s and 24.6 s, the south side roughly, the west side a guess. */
  function kiosk() {
    const [slab, roofY] = [3.35, 3.6]
    const frame4: Finish = { color: '#d9dcd8', surface: 'metal' }
    const glass: Finish = { color: '#35585a', surface: 'metal' }
    const windowAt = (frame: Frame, x: number, width: number, y0: number, y1: number, panes: number) => {
      solid.box(frame, [x, x + width], [y0, y1], [0, 0.06], frame4)
      const pane = (width - 0.1) / panes
      for (let index = 0; index < panes; index += 1) {
        solid.wall(frame, x + 0.1 + index * pane, x + (index + 1) * pane, y0 + 0.1, y1 - 0.1, glass, undefined, 0.08)
      }
    }
    for (const { frame } of outer) {
      const { length } = frame
      solid.wall(frame, 0, length, 0, slab, wall)
      solid.box(frame, [-0.5, length + 0.5], [slab, roofY], [-0.1, 0.5], SHADE, { bottom: true })
      if (frame.nx > 0.7) {
        windowAt(frame, 8.4, 2.2, 0.1, 2.5, 2)
        solid.box(frame, [8, 11], [0, 0.12], [0, 1.1], SHADE)
        windowAt(frame, 12.4, 1.3, 1.1, 2.4, 2)
        // Open stair up to the roof, clear of the compound wall that runs along this side.
        for (const d of [0.95, 1.75]) solid.beam(frame, [1.2, roofY], [5.2, 0], [-0.12, 0.08], [d, d + 0.08], STAIN)
        for (let step = 1; step < 14; step += 1) {
          const x = 1.2 + (step * 4) / 14
          const y = roofY * (1 - step / 14)
          solid.box(frame, [x - 0.13, x + 0.13], [y - 0.04, y], [1, 1.76], STAIN, { bottom: true })
        }
        for (const x of [2.2, 3.4, 4.6]) {
          const [cx, cz] = onWall(frame, x, 1.4)
          obstacles.push({ x: cx, z: cz, r: 0.6 })
        }
      } else if (frame.nz < -0.7) {
        windowAt(frame, 7, 3.4, 1, 2.3, 4)
        windowAt(frame, 12.3, 2.2, 1, 2.3, 2)
        windowAt(frame, 16.6, 2.2, 1, 2.3, 2)
      } else for (let x = 2; x < length - 2; x += 4) windowAt(frame, x, 1.2, 1.1, 2.3, 1)
      // Railing along the west and north edges.
      if (frame.nx > 0.7 || frame.nz > 0.7) continue
      for (const y of [0.35, 0.65, 0.95]) solid.box(frame, [0, length], [roofY + y, roofY + y + 0.05], [0.2, 0.25], trim, { back: true, bottom: false, ends: false })
      for (let x = 0; x <= length; x += length / 8) solid.box(frame, [x - 0.03, x + 0.03], [roofY, roofY + 1], [0.2, 0.26], trim, { back: true, bottom: false, top: false })
    }
    solid.roof(polygons[0], roofY, roof)
    // The round kiosk: ochre columns under a white dome, 7 m from the south edge and 5.7 m from the west.
    const depth = Math.max(...polygons[0][0].map(([x, z]) => (east.ox - x) * east.nx + (east.oz - z) * east.nz))
    const [x, , z] = at(east, 7, 0, 5.7 - depth)
    const eave = roofY + 3
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2
      solid.column(x + Math.cos(angle) * 2.5, z + Math.sin(angle) * 2.5, 0.24, roofY, eave, fine ? 10 : 6, { color: '#c39a45', wear: 0.2 })
    }
    const steps = fine ? 8 : 5
    const dome = Array.from({ length: steps + 1 }, (_, index): [number, number] => {
      const angle = (index / steps) * (Math.PI / 2)
      return [index === steps ? 0 : 3.1 * Math.cos(angle), eave + 0.3 + 2.1 * Math.sin(angle)]
    })
    const white: Finish = { color: '#eceeed', wear: 0.3 }
    solid.lathe(x, z, [[0, eave + 0.02], [3.2, eave], [3.2, eave + 0.3], [3.1, eave + 0.3]], fine ? 32 : 12, white)
    solid.lathe(x, z, dome, fine ? 32 : 12, white, true)
  }
}
