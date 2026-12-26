/**
 * What moves on the mapped main road east of the campus, and the lamps between its carriageways. The road is
 * real, everything on it is made up: cars, lorries and buses, nothing with two or three wheels. It stays
 * hundreds of metres away, so a few boxes each will do. Drawn by world/Highway.tsx.
 */
import type { Vec2 } from '../../data/campus'
import { surroundings } from '../../data/surroundings'
import { noise } from '../noise'
import { ledOn } from './country'

/** Each carriageway is known at this many places, evenly apart, in the direction it is driven. */
export const STOPS = 48
/** Height of the road, which lies a little lower than the campus. */
export const HIGHWAY_Y = -0.36
/** Middles of the lanes, to the right of that of the carriageway, and metres a second on them. India keeps left, so the right one is the fast one. */
const LANES = [
  { aside: -2.5, speed: 12.5 },
  { aside: 2.1, speed: 17.5 },
]
/** Pieces of the road made up beyond the map that are still driven on; from there on the haze takes over. */
const LED_PIECES = 3
/** The lamps stand at every multiple of this to the south; the ground shader lights the road below them. */
export const LAMP_EVERY_M = 38

/** Points at even distances along a line, its ends included. */
function evenly(line: Vec2[], count: number): Vec2[] {
  const lengths = line.slice(1).map(([x, z], i) => Math.hypot(x - line[i][0], z - line[i][1]))
  const whole = lengths.reduce((sum, length) => sum + length, 0)
  let [piece, before] = [0, 0]
  return Array.from({ length: count }, (_, stop): Vec2 => {
    const at = (stop / (count - 1)) * whole
    while (piece < lengths.length - 1 && before + lengths[piece] < at) before += lengths[piece++]
    const t = Math.min(1, (at - before) / lengths[piece])
    const [[ax, az], [bx, bz]] = [line[piece], line[piece + 1]]
    return [ax + (bx - ax) * t, az + (bz - az) * t]
  })
}

const same = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5

/** The carriageways of the main road, each mapped one way. */
export function carriageways(): Vec2[][] {
  const lines: Vec2[][] = []
  for (const { kind, points } of surroundings.roads) {
    if (kind !== 'primary') continue
    const before = lines.find((line) => same(line[line.length - 1], points[0]))
    const after = lines.find((line) => same(line[0], points[points.length - 1]))
    if (before) before.push(...points.slice(1))
    else if (after) after.unshift(...points.slice(0, -1))
    else lines.push([...points])
  }
  return lines.map((line) => evenly(ledOn(line, true).slice(LED_PIECES, -LED_PIECES), STOPS))
}

export const lengthOf = (line: Vec2[]) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0)

type Rgb = readonly [number, number, number]
/** From, to, bottom and top of a box, in metres from the rear of what it belongs to and from the road. */
type Box = readonly [number, number, number, number]

export interface Item {
  kind: 'car' | 'lorry' | 'bus' | 'lamp'
  course: number
  /** metres along the carriageway when the clock starts, and to the right of its middle */
  start: number
  aside: number
  /** metres a second */
  speed: number
  wide: number
  lower: Box
  upper: Box
  /** the upper box is this much wider */
  over: number
  coat: Rgb
  coatUpper: Rgb
}

/** Most cars here are white, silver or grey. */
const PAINTS: Rgb[] = [[0.62, 0.62, 0.6], [0.38, 0.39, 0.4], [0.6, 0.6, 0.57], [0.06, 0.065, 0.075], [0.55, 0.53, 0.48], [0.2, 0.2, 0.2], [0.19, 0.03, 0.028], [0.62, 0.62, 0.61], [0.045, 0.08, 0.15], [0.42, 0.43, 0.44]]
const TARPS: Rgb[] = [[0.35, 0.24, 0.12], [0.1, 0.17, 0.24], [0.42, 0.4, 0.36], [0.16, 0.2, 0.1]]
const CABS: Rgb[] = [[0.5, 0.2, 0.03], [0.42, 0.36, 0.05], [0.08, 0.16, 0.34], [0.45, 0.44, 0.4]]
const BUSES: Rgb[] = [[0.05, 0.2, 0.12], [0.5, 0.48, 0.42], [0.4, 0.05, 0.035], [0.09, 0.2, 0.38]]
const GLASS: Rgb = [0.03, 0.035, 0.04]
const STEEL: Rgb = [0.2, 0.21, 0.21]
const pickOf = <T,>(list: readonly T[], value: number) => list[Math.floor(value * list.length) % list.length]

/** One vehicle: lorries and buses keep to the slow lane. */
function vehicle(course: number, lane: number, index: number): Pick<Item, 'kind' | 'wide' | 'lower' | 'upper' | 'over' | 'coat' | 'coatUpper'> {
  const pick = (salt: number) => noise(index + course * 53, lane * 17 + salt, 121)
  const heavy = lane === 0 ? pick(1) : 0
  if (heavy > 0.74) return { kind: 'bus', wide: 2.5, lower: [0, 10.6, 0.35, 3.1], upper: [0.3, 10.65, 1.55, 2.5], over: 0.05, coat: pickOf(BUSES, pick(2)), coatUpper: GLASS }
  if (heavy > 0.42) return { kind: 'lorry', wide: 2.4, lower: [0, 6.7, 0.95, 3.35], upper: [6.95, 8.9, 0.5, 2.7], over: -0.1, coat: pickOf(TARPS, pick(2)), coatUpper: pickOf(CABS, pick(3)) }
  return { kind: 'car', wide: 1.7, lower: [0, 4.1, 0.22, 0.88], upper: [0.35, 3.05, 0.88, 1.46], over: -0.22, coat: pickOf(PAINTS, pick(2)), coatUpper: GLASS }
}

/** Everything on the road, with `apart` metres from one vehicle to the next on every lane and a lamp in `every` metres. */
export function highway(lines: Vec2[][], apart: number, every = LAMP_EVERY_M): Item[] {
  const items: Item[] = []
  lines.forEach((line, course) => {
    const whole = lengthOf(line)
    LANES.forEach(({ aside, speed }, lane) => {
      // All of a lane drive alike, so none ever catches up with another.
      const count = Math.floor(whole / apart)
      for (let index = 0; index < count; index += 1) {
        const start = ((index + 0.5 + (noise(index, course * 2 + lane, 122) - 0.5) * 0.75) / count) * whole
        items.push({ course, start, aside, speed, ...vehicle(course, lane, index) })
      }
    })
  })
  // Lamps with two arms stand halfway between the carriageways, where these run side by side.
  const [first, second] = lines
  if (!first || !second) return items
  let before = 0
  first.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = first[i]
    const long = Math.hypot(bx - ax, bz - az)
    const ahead: Vec2 = [(bx - ax) / long, (bz - az) / long]
    for (let row = Math.ceil(Math.min(az, bz) / every); row * every < Math.max(az, bz); row += 1) {
      const t = (row * every - az) / (bz - az)
      const beside = second.slice(1).findIndex(([, z], k) => (z - row * every) * (second[k][1] - row * every) <= 0)
      if (beside < 0) continue
      const [[cx, cz], [dx, dz]] = [second[beside], second[beside + 1]]
      const half = (cx + ((dx - cx) * (row * every - cz)) / (dz - cz) - ax - (bx - ax) * t) / 2
      if (Math.abs(half) < 5.5 || Math.abs(half) > 17) continue
      items.push({ kind: 'lamp', course: 0, start: before + long * t + half * ahead[0], aside: -half * ahead[1], speed: 0, wide: 0.2, lower: [-0.1, 0.1, 0, 9], upper: [-0.08, 0.08, 8.9, 9.02], over: 3.2, coat: STEEL, coatUpper: STEEL })
    }
    before += long
  })
  return items
}

/**
 * What every item is drawn with: two boxes without floors, one metre in every direction, four small
 * squares for lamps that turn to the viewer, and the shade on the road. Axes are to the right, up and ahead. Seen from outside, that
 * frame is the mirror image of the usual one, so the corners of a face run the other way round.
 */
export function boxesAndLamps() {
  const [position, normal, part, index]: number[][] = [[], [], [], []]
  const face = (which: number, n: number[], corners: number[][]) => {
    const first = part.length
    for (const corner of corners) {
      position.push(...corner)
      normal.push(...n)
      part.push(which)
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  for (const box of [0, 1]) {
    face(box, [0, 1, 0], [[-0.5, 1, 0], [0.5, 1, 0], [0.5, 1, 1], [-0.5, 1, 1]])
    for (const side of [-1, 1]) {
      const [x, z] = [side / 2, (side + 1) / 2]
      const flank = [[x, 0, 0], [x, 1, 0], [x, 1, 1], [x, 0, 1]]
      const end = [[-0.5, 0, z], [0.5, 0, z], [0.5, 1, z], [-0.5, 1, z]]
      face(box, [side, 0, 0], side > 0 ? flank.reverse() : flank)
      face(box, [0, 0, side], side > 0 ? end.reverse() : end)
    }
  }
  for (const lamps of [2, 3]) for (const side of [-0.5, 0.5]) face(lamps, [0, 1, 0], [[side, -1, -1], [side, 1, -1], [side, 1, 1], [side, -1, 1]])
  face(4, [0, 1, 0], [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]])
  return { position, normal, part, index }
}
