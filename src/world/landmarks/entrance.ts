/**
 * What stands round the forecourt of the main gate in the owner's street pictures: the wall hung with
 * artificial green, the bus yard's black gate, the boards south of the drive, a tall pole on a painted
 * base, the kerb of the verge and the vaulted shelter inside. Places come from data/landmarks.json.
 */
import type { LandmarkLine, LandmarkStructure } from '../../contracts'
import type { Vec2 } from '../../data/campus'
import { landmarks, SHELTER_BAYS } from '../../data/landmarks'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'

const GREEN: Finish = { color: '#3d5a29', surface: 'leaves' }
const IRON: Finish = { color: '#26262a', surface: 'paint', wear: 0.4 }
const KERB: Finish = { color: '#a9a69d', surface: 'concrete', wear: 0.7 }
const PANEL: Finish = { color: '#8f9294', surface: 'metal', wear: 0.4 }
const POLE: Finish = { color: '#dedcd4', surface: 'paint', wear: 0.9 }
const CAP: Finish = { color: '#a5a298', surface: 'concrete', wear: 0.7 }
/** Blocks round the foot of the pole, painted in turn. */
const BLOCKS: Finish[] = ['#e4dfd0', '#2f6a45'].map((color) => ({ color, surface: 'concrete', wear: 0.8 }))
const TUBE: Finish = { color: '#e2e3df', surface: 'paint', wear: 0.4 }
const SHEET: Finish = { color: '#4f5357', surface: 'metal', wear: 0.6 }

/** What stands under each board: how high its lower edge is, and where its legs are, as shares of its width. */
export const BOARDS: Record<string, { footM: number; legs: number[] }> = {
  'entrance-admissions': { footM: 0.45, legs: [-0.46, 0, 0.46] },
  'entrance-cadets': { footM: 1.1, legs: [-0.44, 0.44] },
}

function strip([ax, az]: Vec2, [bx, bz]: Vec2, thick: number): Vec2[] {
  const length = Math.hypot(bx - ax, bz - az) || 1
  const [nx, nz] = [(-(bz - az) / length) * (thick / 2), ((bx - ax) / length) * (thick / 2)]
  // A little long, so that corners close.
  const [ex, ez] = [((bx - ax) / length) * (thick / 2), ((bz - az) / length) * (thick / 2)]
  return [[ax + nx - ex, az + nz - ez], [bx + nx + ex, bz + nz + ez], [bx - nx + ex, bz - nz + ez], [ax - nx - ex, az - nz - ez]]
}

/** A gate of upright bars between posts, in two leaves. */
function barFence(mesher: Mesher, a: Vec2, b: Vec2, tall: number, detail: boolean) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const at = (t: number, y: number): Point => [a[0] + ((b[0] - a[0]) * t) / length, y, a[1] + ((b[1] - a[1]) * t) / length]
  for (const t of [0, length]) mesher.bar(at(t, 0), at(t, tall + 0.15), 0.16, IRON)
  mesher.bar(at(length / 2, 0.06), at(length / 2, tall), 0.1, IRON)
  for (const y of [0.12, tall * 0.5, tall]) mesher.bar(at(0, y), at(length, y), 0.05, IRON)
  const spacing = detail ? 0.17 : 0.55
  for (let t = spacing; t < length - 0.05; t += spacing) mesher.bar(at(t, 0.12), at(t, tall + (detail ? 0.14 : 0)), detail ? 0.022 : 0.05, IRON)
}

export function buildLines(solid: Mesher, detail: boolean) {
  const each = (kind: LandmarkLine['kind'], build: (a: Vec2, b: Vec2, tall: number) => void) => {
    for (const line of landmarks.lines) if (line.kind === kind) line.points.slice(1).forEach((b, index) => build(line.points[index], b, line.heightM))
  }
  each('green-wall', (a, b, tall) => solid.prism(strip(a, b, 0.24), 0, tall, GREEN))
  each('bar-fence', (a, b, tall) => barFence(solid, a, b, tall, detail))
  each('kerb', (a, b, tall) => solid.prism(strip(a, b, 0.2), 0, tall, KERB))
}

/** Panel and legs of a board; what is printed on it is drawn by Boards.tsx. */
export function buildBoard(item: LandmarkStructure, solid: Mesher) {
  const { footM, legs } = BOARDS[item.id]
  const half = item.widthM / 2
  solid.at(item.x, item.z, item.heading, () => {
    solid.box(-half, half, footM, item.heightM, -item.depthM / 2, 0, PANEL, true)
    for (const leg of legs) solid.bar([leg * item.widthM, 0, -item.depthM / 2 - 0.05], [leg * item.widthM, item.heightM - 0.1, -item.depthM / 2 - 0.05], 0.09, IRON)
  })
}

export function buildPost(item: LandmarkStructure, solid: Mesher, detail: boolean) {
  const [radius, tall] = [item.widthM / 2, 0.45]
  const blocks = detail ? 14 : 8
  solid.at(item.x, item.z, item.heading, () => {
    for (let block = 0; block < blocks; block += 1) {
      const [a, b] = [block, block + 1].map((step) => (step / blocks) * Math.PI * 2)
      const out: Point = [Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)]
      const at = (angle: number, y: number): Point => [Math.sin(angle) * radius, y, Math.cos(angle) * radius]
      solid.face(at(a, 0), at(b, 0), at(b, tall), at(a, tall), out, BLOCKS[block % 2], [-1, 0, 1, 0])
    }
    solid.disc(0, tall, 0, radius, blocks, CAP)
    solid.cylinder(0, 0, tall, item.heightM, 0.1, 0.075, detail ? 12 : 5, POLE)
  })
}

/** White tubes bent into arches, the bays nearest to the gate roofed with dark sheet. */
export function buildShelter(item: LandmarkStructure, solid: Mesher, detail: boolean) {
  const half = item.widthM / 2
  const steps = detail ? 14 : 6
  const point = (step: number, along: number, shrink = 0): Point => {
    const angle = Math.PI * (1 - step / steps)
    return [Math.cos(angle) * (half - shrink), Math.sin(angle) ** 0.8 * (item.heightM - shrink), along]
  }
  const along = (bay: number) => item.depthM * (0.5 - bay / SHELTER_BAYS)
  const [first, last] = detail ? [2, steps - 2] : [1, steps - 1]
  solid.at(item.x, item.z, item.heading, () => {
    for (let bay = 0; bay <= SHELTER_BAYS; bay += detail ? 1 : 2) {
      for (let step = 0; step < steps; step += 1) solid.bar(point(step, along(bay)), point(step + 1, along(bay)), 0.07, TUBE)
    }
    const [front, back] = [along(0) + 0.15, along(SHELTER_BAYS - 1)]
    for (let step = first; step < last; step += 1) {
      const out: Point = [Math.cos(Math.PI * (1 - (step + 0.5) / steps)), Math.sin(Math.PI * (1 - (step + 0.5) / steps)), 0]
      for (const [lift, sign] of [[-0.05, 1], [-0.035, -1]]) {
        solid.face(point(step, front, lift), point(step + 1, front, lift), point(step + 1, back, lift), point(step, back, lift), [out[0] * sign, out[1] * sign, 0], SHEET)
      }
    }
    if (detail) for (const step of [4, 7, 10]) solid.bar(point(step, along(0)), point(step, along(SHELTER_BAYS)), 0.05, TUBE)
  })
}
