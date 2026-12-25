/** The tall tapered obelisk, tiled pale blue, carrying a globe of bent wire. */
import type { LandmarkStructure } from '../../contracts'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'

const TILE: Finish = { color: '#a3c3d0', surface: 'tile', wear: 0.2 }
const GROUT: Finish = { color: '#5f7d8b', surface: 'concrete' }
const PLINTH: Finish = { color: '#6d6c70', surface: 'stone', wear: 0.4 }
const COLLAR: Finish = { color: '#2f353a', surface: 'paint', wear: 0.2 }
const STEEL: Finish = { color: '#a4abb2', surface: 'steel', wear: 0.2 }
const GOLD: Finish = { color: '#d2a23a', surface: 'steel' }

export function buildObelisk(item: LandmarkStructure, mesher: Mesher, detail: boolean) {
  const radius = (item.globeM ?? item.widthM * 0.7) / 2
  const middle = item.heightM - radius
  const foot = 0.45
  const head = item.heightM - radius * 2 - 0.7
  const base = item.widthM / 2 - 0.3
  const crown = base * 0.3
  const half = (y: number) => base + ((crown - base) * (y - foot)) / (head - foot)

  mesher.at(item.x, item.z, item.heading, () => {
    mesher.box(-item.widthM / 2, item.widthM / 2, 0, foot, -item.depthM / 2, item.depthM / 2, PLINTH)
    for (let side = 0; side < 4; side += 1) {
      /** `s` runs across one face, `d` out of it. */
      const on = (s: number, y: number, d: number): Point =>
        side === 0 ? [s, y, d] : side === 1 ? [d, y, -s] : side === 2 ? [-s, y, -d] : [-d, y, s]
      const out = on(0, 0.2, 1)
      mesher.face(on(-base, foot, base), on(base, foot, base), on(crown, head, crown), on(-crown, head, crown), out, TILE, [-1, 1, 1, 1])
      for (let y = foot + 1.3; y < head - 0.4; y += detail ? 1.3 : 2.6) {
        const [a, b] = [half(y), half(y + 0.07)]
        mesher.face(on(-a, y, a + 0.012), on(a, y, a + 0.012), on(b, y + 0.07, b + 0.012), on(-b, y + 0.07, b + 0.012), out, GROUT)
      }
      mesher.face(on(-0.035, foot, base + 0.012), on(0.035, foot, base + 0.012), on(0.035, head, crown + 0.012), on(-0.035, head, crown + 0.012), out, GROUT)
    }
    mesher.box(-crown - 0.14, crown + 0.14, head, head + 0.36, -crown - 0.14, crown + 0.14, COLLAR, true)
    mesher.cylinder(0, 0, head + 0.36, middle - radius, 0.09, 0.07, 5, COLLAR, false)

    // Meridians and parallels of the globe.
    const meridians = detail ? 4 : 3
    const steps = detail ? 14 : 10
    const ring = (point: (angle: number) => Point, finish: Finish, thick: number) => {
      for (let step = 0; step < steps; step += 1) {
        mesher.bar(point((step / steps) * Math.PI * 2), point(((step + 1) / steps) * Math.PI * 2), thick, finish)
      }
    }
    for (let index = 0; index < meridians; index += 1) {
      const turn = (index / meridians) * Math.PI
      ring((t) => [Math.cos(t) * Math.cos(turn) * radius, middle + Math.sin(t) * radius, Math.cos(t) * Math.sin(turn) * radius], STEEL, 0.06)
    }
    for (const latitude of detail ? [-0.65, 0, 0.65] : [0]) {
      const r = Math.cos(latitude) * radius
      ring((t) => [Math.cos(t) * r, middle + Math.sin(latitude) * radius, Math.sin(t) * r], latitude ? STEEL : GOLD, latitude ? 0.055 : 0.12)
    }
    // The gilded roundel on the front.
    for (let side = 0; side < 8; side += 1) {
      const rim = (step: number): Point => [
        Math.cos((step / 8) * Math.PI * 2) * radius * 0.27,
        middle + Math.sin((step / 8) * Math.PI * 2) * radius * 0.27,
        radius + 0.04,
      ]
      mesher.faceTri([0, middle, radius + 0.04], rim(side), rim(side + 1), [0, 0, 1], GOLD)
      mesher.faceTri([0, middle, radius + 0.03], rim(side), rim(side + 1), [0, 0, -1], GOLD)
    }
  })
}
