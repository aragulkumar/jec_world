/**
 * The two-storey glass building north of the avenue, on two footprints and without a number or a
 * name. Its fronts to the avenue (4.0 s, 4.4 s) and to the gate (1.8 s, 52.8 s) follow the video;
 * the north sides and the walls between the two parts are a guess. Posters are blank panels.
 */
import type { FacadeStyle } from '../../contracts'
import type { MultiPolygon } from '../../data/campus'
import { at, facingEdge, frameOf, onWall, ringEdges, type Frame } from './frames'
import { parapet, type Parts } from './parts'
import type { Finish } from './solid'

const TOP_Y = 8.9
const ROOF_Y = 8.25
/** Upper glass band, the shop windows under it and the white base wall. */
const BAND = [4.85, 8.05] as const
const SHOP = [1.1, 4.1] as const

const TEAL: Finish = { color: '#3d6b6e', surface: 'metal' }
const DARK: Finish = { color: '#1c2226', surface: 'metal' }
const MULLION: Finish = { color: '#25303a', surface: 'metal' }
const WHITE: Finish = { color: '#eef0ef', wear: 0.06 }
const TURF: Finish = { color: '#2f6136' }
const STEP: Finish = { color: '#a7a49d', wear: 0.2, surface: 'stone' }
const AWNING: Finish = { color: '#86b3b4', wear: 0.1, surface: 'metal' }
const POSTERS = ['#a8323a', '#c1542f', '#d3b23f', '#2f4f45', '#3c5a94', '#dc9a35']

export function buildGlasshouse(part: 'shops' | 'annex', polygons: MultiPolygon, style: FacadeStyle, parts: Parts) {
  const { solid, obstacles } = parts
  const southEdge = facingEdge(polygons, 'S')
  if (!southEdge) return
  const south = frameOf(southEdge)
  const panels: Finish = { color: style.wall, wear: 0.05 }
  const band = (frame: Frame, x0: number, x1: number, y0: number, y1: number, d = 0) => {
    const panes = Math.round((x1 - x0) / 2.1)
    solid.wall(frame, x0, x1, y0, y1, MULLION, { name: 'bandGlass', bay: (x1 - x0) / panes, from: x0, floor: y0 }, d)
  }

  if (part === 'shops') shops()
  else annex()

  solid.roof(polygons[0], ROOF_Y, { color: style.roof, wear: 0.5, surface: 'roof' })
  for (const edge of ringEdges(polygons[0][0], false)) {
    const frame = frameOf(edge)
    parapet(solid, frame, 0, frame.length, ROOF_Y, TOP_Y, panels, panels)
  }

  /** West part: a grey panel frame round a long dark window, over a row of shop windows. */
  function shops() {
    const { length } = south
    const door = [length - 6.1, length - 3.1] as const
    const pier = length - 2.9
    solid.wall(south, 0, 1.1, 0, BAND[0], WHITE)
    solid.wall(south, 0, 1.1, BAND[0] - 0.5, TOP_Y, TEAL, undefined, 0.02)
    solid.wall(south, 1.1, length, 0, TOP_Y, WHITE)
    band(south, 1.9, pier, BAND[0], BAND[1], 0.02)
    for (const [x0, x1, y0, y1] of [
      [1.1, length, BAND[1], TOP_Y],
      [1.1, pier, SHOP[1], BAND[0]],
      [1.1, 1.9, 0, BAND[1]],
      [pier, length, 0, BAND[1]],
    ]) {
      solid.box(south, [x0, x1], [y0, y1], [0, 0.45], panels, { front: false, bottom: true })
      solid.wall(south, x0, x1, y0, y1, panels, { name: 'cladding', bay: 4, from: 0 }, 0.45)
    }
    solid.wall(south, 1.9, door[0], SHOP[0], SHOP[1], MULLION, { name: 'shopPane', bay: (door[0] - 1.9) / 8, from: 1.9, floor: SHOP[0] }, 0.02)
    POSTERS.forEach((color, index) => {
      const x = 5.1 + index * 2.4
      solid.wall(south, x, x + 1.8, 2.75, 3.85, { color }, undefined, 0.06)
    })
    solid.wall(south, door[0], door[1] + 0.2, 0, SHOP[1], DARK, undefined, 0.02)
    solid.box(south, [0, door[0]], [0, SHOP[0]], [0, 1.5], WHITE)
    solid.box(south, [0, door[0]], [0, 0.22], [1.5, 1.9], TURF)
    for (const step of [0, 1, 2]) solid.box(south, [door[0] + 0.1, door[1]], [0, 0.75 - step * 0.25], [step * 0.5, step * 0.5 + 0.5], STEP)
    for (let x = 0.7; x < door[0]; x += 1.3) {
      const [cx, cz] = onWall(south, x, 0.8)
      obstacles.push({ x: cx, z: cz, r: 0.85 })
    }
    for (const edge of ringEdges(polygons[0][0], false)) {
      const frame = frameOf(edge)
      const facing = frame.nx * south.nx + frame.nz * south.nz
      if (facing > 0.9) continue
      if (facing < -0.9) solid.wall(frame, 0, frame.length, 0, TOP_Y, panels, { name: 'window', bay: frame.length / 7, from: 0, floor: 0.2 })
      else solid.wall(frame, 0, frame.length, 0, TOP_Y, panels, { name: 'cladding', bay: 4, from: 0 })
      // Teal glass wraps round the corner towards the plaza.
      if (frame.nx < -0.7) solid.wall(frame, frame.length - 3.2, frame.length, BAND[0] - 0.5, TOP_Y - 0.4, TEAL, undefined, 0.03)
    }
  }

  /** East part: white, with one long window to the avenue and one to the gate, and an awning. */
  function annex() {
    for (const edge of ringEdges(polygons[0][0], false)) {
      const frame = frameOf(edge)
      const { length } = frame
      const toAvenue = frame.nx * south.nx + frame.nz * south.nz
      if (toAvenue < -0.9) {
        solid.wall(frame, 0, length, 0, TOP_Y, WHITE, { name: 'window', bay: length / 4, from: 0, floor: 0.2 })
        continue
      }
      solid.wall(frame, 0, length, 0, TOP_Y, WHITE)
      if (toAvenue > 0.9) band(frame, 1.6, length - 1, 5.9, 8.1, 0.02)
      else if (frame.nx > 0.7) {
        band(frame, 0.9, length - 0.8, 5.9, 8.2, 0.02)
        for (const [x0, x1] of [[0, 0.5], [length - 0.45, length]]) solid.box(frame, [x0, x1], [0, TOP_Y], [0, 0.2], panels)
      }
    }
    const { length } = south
    solid.wall(south, 1.2, length - 0.8, 1.2, 3.3, MULLION, { name: 'shopPane', bay: (length - 2) / 6, from: 1.2, floor: 1.2, level: 4.2 }, 0.02)
    const p = (x: number, y: number, d: number) => at(south, x, y, d)
    const slope = Math.hypot(1.5, 0.6)
    solid.face(
      [p(0.6, 4, 0), p(length - 0.4, 4, 0), p(length - 0.4, 3.4, 1.5), p(0.6, 3.4, 1.5)],
      [(south.nx * 0.6) / slope, 1.5 / slope, (south.nz * 0.6) / slope],
      AWNING,
    )
    solid.face(
      [p(0.6, 3.97, 0), p(length - 0.4, 3.97, 0), p(length - 0.4, 3.37, 1.5), p(0.6, 3.37, 1.5)],
      [(-south.nx * 0.6) / slope, -1.5 / slope, (-south.nz * 0.6) / slope],
      AWNING,
    )
    solid.box(south, [0, length], [0, 1.1], [0, 0.5], WHITE)
  }
}
