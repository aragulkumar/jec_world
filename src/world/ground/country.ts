/**
 * The land beyond the edge of the map. All of it is made up: small towns, trees, fields and ponds as
 * the flat country round Chennai has them, plain and without names, so that the campus does not stand
 * in an empty plain. The ground shader paints it, and the nearer houses of the same lots stand on it
 * as blocks (Surroundings.tsx). For that both work out the same numbers: whatever is written twice
 * here, once for each, has to stay the same.
 */
import type { Vec2 } from '../../data/campus'
import { surroundings } from '../../data/surroundings'
import { noise } from '../noise'

const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
const MIDDLE: Vec2 = [(minX + maxX) / 2, (minZ + maxZ) / 2]
const HALF: Vec2 = [(maxX - minX) / 2, (maxZ - minZ) / 2]

/** Metres beyond the edge of the map, negative on it. */
export const pastMap = (x: number, z: number) => Math.max(Math.abs(x - MIDDLE[0]) - HALF[0], Math.abs(z - MIDDLE[1]) - HALF[1])

const { sin, floor } = Math
const fract = (value: number) => value - floor(value)
const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** The same as `hash21` of materials/patch.ts. */
export function hash(x: number, y: number): number {
  let [a, b, c] = [fract(x * 0.1031), fract(y * 0.1031), fract(x * 0.1031)]
  const add = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33)
  ;[a, b, c] = [a + add, b + add, c + add]
  return fract((a + b) * c)
}

/** Smooth hills and hollows from -1 to 1 that never quite repeat. */
function swell(x: number, z: number): number {
  const [u, v] = [x + 0.8 * sin(z * 0.9 + 1.1), z + 0.8 * sin(x * 1.1 + 4.3)]
  return sin(u + 0.7 * sin(v * 0.63)) * sin(v * 1.13 + 2)
}

/** The mapped main road runs north and south here; towns gather along it. */
const SPINE_X = 650
/** Sizes of the hills whose tops are built over, how much the smaller ones and the main road count, and from which height on. */
const TOWN = { hills: 330, knolls: 118, knoll: 0.4, spine: 0.6, wide: 520, rise: 0.12, from: 0.2, to: 0.62, most: 0.92 }
const POND = { long: 290, wide: 250, spine: 0.35, away: 300, from: 0.82, to: 0.87 }

const spine = (x: number, wide: number) => Math.exp(-(((x - SPINE_X) / wide) ** 2))
/** Share of the lots that are built on, 0 to 1. */
export const townAt = (x: number, z: number) =>
  ramp(TOWN.from, TOWN.to, swell(x / TOWN.hills + 0.6, z / TOWN.hills) + TOWN.knoll * swell(x / TOWN.knolls, z / TOWN.knolls + 3.1) + TOWN.spine * spine(x, TOWN.wide) + TOWN.rise) * TOWN.most
/** Ponds and tanks that hold the rain: 1 in the water. */
export const pondAt = (x: number, z: number) => ramp(POND.from, POND.to, swell(x / POND.long + 2.3, z / POND.wide + 5.2) - POND.spine * spine(x, POND.away))

/** Streets run like the avenue of the campus and bend a little. Lots of LOT_M line both sides of them. */
const TURN: Vec2 = [0.9752, 0.2214]
const BEND = { by: 110, over: 620, from: [0.4, 2.2] }
const LOT_M = 15
const BLOCK_M = 44
/** Middles of the lots on both sides of a street, from its own middle. */
const ROWS_M = [13, 31]
/** Half length and width of a house: the least, and how much more at most. */
const HOUSE_M = { least: [3.4, 4.2], more: [3.2, 3.6] }
/** Every so many lots a lane turns off. */
const LANE = 9

/** A number as the shader writes it. */
const f = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value))
const vec2 = ([a, b]: readonly number[]) => `vec2(${f(a)}, ${f(b)})`

/** The lots as the shader finds them, for a place in the world. */
export const COUNTRY_GLSL = /* glsl */ `
float swell(vec2 p) {
  p += 0.8 * sin(p.yx * vec2(0.9, 1.1) + vec2(1.1, 4.3));
  return sin(p.x + 0.7 * sin(p.y * 0.63)) * sin(p.y * 1.13 + 2.0);
}
float pastMap(vec2 p) {
  vec2 off = abs(p - ${vec2(MIDDLE)}) - ${vec2(HALF)};
  return max(off.x, off.y);
}
float spine(float x, float wide) { x = (x - ${f(SPINE_X)}) / wide; return exp(-x * x); }
float townAt(vec2 p) {
  return smoothstep(${f(TOWN.from)}, ${f(TOWN.to)}, swell(p / ${f(TOWN.hills)} + vec2(0.6, 0.0)) + ${f(TOWN.knoll)} * swell(p / ${f(TOWN.knolls)} + vec2(0.0, 3.1)) + ${f(TOWN.spine)} * spine(p.x, ${f(TOWN.wide)}) + ${f(TOWN.rise)}) * ${f(TOWN.most)};
}
float pondAt(vec2 p) { return smoothstep(${f(POND.from)}, ${f(POND.to)}, swell(p / ${vec2([POND.long, POND.wide])} + vec2(2.3, 5.2)) - ${f(POND.spine)} * spine(p.x, ${f(POND.away)})); }

vec2 turned(vec2 p) { return vec2(dot(p, ${vec2(TURN)}), dot(p, ${vec2([-TURN[1], TURN[0]])})); }
/** Place along and across the streets. */
vec2 streetsAt(vec2 p) {
  p = turned(p);
  return p + ${f(BEND.by)} * sin(p.yx / ${f(BEND.over)} + ${vec2(BEND.from)});
}
/** The lot at a place on the streets: its number, and the place seen from its middle. */
void lotAt(vec2 street, out vec2 lot, out vec2 from) {
  float block = floor(street.y / ${f(BLOCK_M)});
  float back = step(${f(BLOCK_M / 2)}, street.y - block * ${f(BLOCK_M)});
  lot = vec2(floor(street.x / ${f(LOT_M)}), block * 2.0 + back);
  from = street - vec2((lot.x + 0.5) * ${f(LOT_M)}, block * ${f(BLOCK_M)} + mix(${f(ROWS_M[0])}, ${f(ROWS_M[1])}, back));
}
/** Half length and width of the house on a lot; nothing where a lane turns off. */
vec2 houseOn(vec2 lot, float town) {
  if (hash21(lot + 0.5) > town || mod(lot.x, ${f(LANE)}) == 0.0) return vec2(0.0);
  return ${vec2(HOUSE_M.least)} + ${vec2(HOUSE_M.more)} * vec2(hash21(lot + 17.3), hash21(lot + 41.9));
}`

export interface House {
  x: number
  z: number
  yaw: number
  /** along the street, away from it, and up */
  wide: number
  deep: number
  high: number
}

/** From here on the shader's painted roofs stand alone. */
const HOUSES_M = { full: 900, none: 1750 }
const BLOCKS_M = 2300

/** A place on the streets as a place in the world: `streetsAt` the other way round. */
function placeOf(along: number, across: number): Vec2 {
  let [p, q] = [along, across]
  for (let round = 0; round < 6; round += 1) [p, q] = [along - BEND.by * sin(q / BEND.over + BEND.from[0]), across - BEND.by * sin(p / BEND.over + BEND.from[1])]
  return [p * TURN[0] - q * TURN[1], p * TURN[1] + q * TURN[0]]
}

/** Which way the street runs there, as a turn about the upright axis. */
function turnAt(along: number, across: number): number {
  const [a, b] = [placeOf(along - 4, across), placeOf(along + 4, across)]
  return Math.atan2(a[1] - b[1], b[0] - a[0])
}

/** The roads that lead on, as cells of a grid that no house may stand on. */
function roadCells(lines: { points: Vec2[] }[]): Set<number> {
  const taken = new Set<number>()
  for (const { points } of lines) {
    for (let i = 1; i < points.length; i += 1) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]]
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 8)
      for (let step = 0; step <= steps; step += 1) taken.add(cellOf(ax + ((bx - ax) * step) / steps, az + ((bz - az) * step) / steps))
    }
  }
  return taken
}
const CELL_M = 16
const cellOf = (x: number, z: number) => (floor(x / CELL_M) + 4096) * 8192 + floor(z / CELL_M) + 4096
const nearRoad = (taken: Set<number>, x: number, z: number, by: number) =>
  [-by, 0, by].some((dx) => [-by, 0, by].some((dz) => taken.has(cellOf(x + dx, z + dz))))

/** Houses of one to three floors on the lots near the map, thinning out from there, and some taller blocks of flats. */
export function countryHouses(lines: { points: Vec2[] }[]): { houses: House[]; blocks: House[] } {
  const taken = roadCells(lines)
  const blocks: House[] = []
  // Flats stand on every fourth block of lots at most.
  const reach = Math.ceil(BLOCKS_M / 90)
  for (let i = -reach; i <= reach; i += 1) {
    for (let j = -reach; j <= reach; j += 1) {
      const [along, across] = [(i + 0.3 + 0.4 * noise(i, j, 61)) * 90, (floor(((j + noise(i, j, 62)) * 90) / BLOCK_M) + 0.5) * BLOCK_M]
      const [x, z] = placeOf(along, across)
      if (pastMap(x, z) < 40 || Math.hypot(x, z) > BLOCKS_M) continue
      if (noise(i, j, 63) > townAt(x, z) * 0.42 || pondAt(x, z) > 0 || nearRoad(taken, x, z, 22)) continue
      const tall = noise(i, j, 64)
      blocks.push({ x, z, yaw: turnAt(along, across), wide: 24 + 26 * noise(i, j, 65), deep: 13 + 7 * noise(i, j, 66), high: 11 + 24 * tall * tall + (tall > 0.9 ? 14 : 0) })
    }
  }
  const stands = new Set(blocks.flatMap(({ x, z }) => [-16, 0, 16].flatMap((dx) => [-16, 0, 16].map((dz) => cellOf(x + dx, z + dz)))))
  const houses: House[] = []
  const lots = Math.ceil((HOUSES_M.none * 1.1) / LOT_M)
  const rows = Math.ceil((HOUSES_M.none * 1.1) / BLOCK_M) * 2
  for (let row = -rows; row <= rows; row += 1) {
    const block = floor(row / 2)
    for (let lot = -lots; lot <= lots; lot += 1) {
      const chance = hash(lot + 0.5, row + 0.5)
      if (chance > TOWN.most || lot % LANE === 0) continue
      const [along, across] = [(lot + 0.5) * LOT_M, block * BLOCK_M + ROWS_M[row - block * 2]]
      const far = Math.hypot(along, across)
      if (far > HOUSES_M.none || noise(lot, row, 67) < ramp(HOUSES_M.full, HOUSES_M.none, far)) continue
      const [x, z] = placeOf(along, across)
      if (pastMap(x, z) < 12 || chance > townAt(x, z) || pondAt(x, z) > 0) continue
      if (nearRoad(taken, x, z, 9) || stands.has(cellOf(x, z))) continue
      const floors = 1 + floor(noise(lot, row, 68) ** 1.6 * 3)
      houses.push({ x, z, yaw: turnAt(along, across), wide: 2 * (HOUSE_M.least[0] + HOUSE_M.more[0] * hash(lot + 17.3, row + 17.3)), deep: 2 * (HOUSE_M.least[1] + HOUSE_M.more[1] * hash(lot + 41.9, row + 41.9)), high: 0.8 + floors * 3.2 })
    }
  }
  return { houses, blocks }
}

const LED_ON = {
  /** main roads and railways: metres to a bend, how far they go, how sharply they turn at most */
  wide: { stepM: 290, reachM: 1740, turn: 0.09 },
  narrow: { stepM: 230, reachM: 460, turn: 0.5 },
}

/** A mapped line that ends at the edge of the map, led on from there. Wide ones that run side by side bend alike. */
export function ledOn(points: Vec2[], wide: boolean): Vec2[] {
  const { stepM, reachM, turn } = LED_ON[wide ? 'wide' : 'narrow']
  const onward = (line: Vec2[]): Vec2[] => {
    const end = line[line.length - 1]
    if (pastMap(...end) < -3) return []
    const from = [...line].reverse().find(([x, z]) => Math.hypot(end[0] - x, end[1] - z) > 20) ?? line[0]
    let heading = Math.atan2(end[1] - from[1], end[0] - from[0])
    // One that only runs along the edge ends there.
    const [ox, oz] = [end[0] - MIDDLE[0], end[1] - MIDDLE[1]]
    const out: Vec2 = Math.abs(ox) / HALF[0] > Math.abs(oz) / HALF[1] ? [Math.sign(ox), 0] : [0, Math.sign(oz)]
    if (Math.cos(heading) * out[0] + Math.sin(heading) * out[1] < 0.5) return []
    const added: Vec2[] = []
    let [x, z] = end
    for (let gone = 0; gone < reachM; gone += stepM) {
      const step = gone / stepM
      ;[x, z] = [x + Math.cos(heading) * stepM, z + Math.sin(heading) * stepM]
      added.push([x, z])
      heading += (wide ? noise(step, out[0] * 3 + out[1], 71) - 0.5 : noise(x, z, 72) - 0.5) * 2 * turn
    }
    return added
  }
  return [...onward([...points].reverse()).reverse(), ...points, ...onward(points)]
}
