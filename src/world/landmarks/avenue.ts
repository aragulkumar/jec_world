/**
 * The avenue inside the main gate: two pale concrete carriageways, a raised grass median with
 * striped kerbs, a low white wall with dark posts on the north and a kerb on the south. The shorter
 * median in front of the University block is built the same way. Its palms and the bushes along the
 * south side are planted by flora/plants.ts. Lines come from data/landmarks.json.
 */
import type { LandmarkLine } from '../../contracts'
import type { CampusData, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { noise } from '../noise'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'

const GRASS: Finish = { color: '#486332', surface: 'lawn' }
const WALL: Finish = { color: '#e8e6de', wear: 0.55 }
const POST: Finish = { color: '#3c3f43', wear: 0.4 }
const VERGE_KERB: Finish = { color: '#b4b1a9', surface: 'concrete', wear: 0.5 }
/** The blocks of the median's kerb, painted in turn. */
const BLOCKS: Finish[] = ['#2f5a3a', '#e4dfc4'].map((color) => ({ color, surface: 'concrete', wear: 0.45 }))
const VERGE_KERB_M = 0.22

const KERB_M = 0.26
const BLOCK_M = 1.2

const hedges = (landmarks as unknown as { planting?: { hedges?: Vec2[][] } }).planting?.hedges ?? []
const medians = landmarks.lines.filter((line) => line.kind === 'palm-median')
const main = medians.find((line) => (line.widthM ?? 0) >= 3)
/** The wall north of the avenue, west to east, in as many stretches as it has openings. */
const northWalls = landmarks.lines.filter((line) => line.kind === 'post-wall')

/** Unit vector along a two-point line, and the one to its right (south, for a west-to-east line). */
function axes([[ax, az], [bx, bz]]: Vec2[]) {
  const length = Math.hypot(bx - ax, bz - az) || 1
  const along: Vec2 = [(bx - ax) / length, (bz - az) / length]
  return { length, along, aside: [-along[1], along[0]] as Vec2 }
}

/** The hedge's kerb runs on the road side of the hedge, far enough from the outer lane for a bus. */
function fenceLine(): Vec2[] {
  if (!main) return []
  const { aside } = axes(main.points)
  return (hedges[0] ?? []).map(([x, z]): Vec2 => [x - aside[0] * 0.95, z - aside[1] * 0.95])
}

/** The outline round some points, as a rubber band would lie. */
function hull(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const half = (list: Vec2[]) =>
    list.reduce<Vec2[]>((line, point) => {
      while (line.length > 1) {
        const [[ax, az], [bx, bz]] = line.slice(-2)
        if ((bx - ax) * (point[1] - az) - (bz - az) * (point[0] - ax) > 0) break
        line.pop()
      }
      return [...line, point]
    }, [])
  return [...half(sorted).slice(0, -1), ...half(sorted.reverse()).slice(0, -1)]
}

/** The point on the outer edge of a median's kerb level with `point`, on the side given by `sign`. */
function besideMedian({ points, widthM = 0 }: LandmarkLine, [x, z]: Vec2, sign: number): Vec2 {
  const { along, aside } = axes(points)
  const [ax, az] = points[0]
  const t = (x - ax) * along[0] + (z - az) * along[1]
  const out = sign * (widthM / 2 + KERB_M)
  return [ax + along[0] * t + aside[0] * out, az + along[1] * t + aside[1] * out]
}

/** The paved strips either side of the main median, out to the wall and to the fence. */
export function carriageways(): Vec2[][] {
  if (!main) return []
  const edge = (point: Vec2, sign: number) => besideMedian(main, point, sign)
  const strips: Vec2[][] = []
  if (northWalls.length) {
    const points = northWalls.flatMap((line) => line.points)
    const [a, b] = [points[0], points[points.length - 1]]
    strips.push([a, b, edge(b, -1), edge(a, -1)])
  }
  const fence = fenceLine()
  if (fence.length > 1) strips.push([...fence, edge(fence[fence.length - 1], 1), edge(fence[0], 1)])
  return strips
}

/** Paving between the west end of the avenue and the road that crosses there, round the nose of the median. */
export function avenueMouth(campus: CampusData): Vec2[][] {
  if (!main) return []
  const [x, z] = main.points[0]
  const ends = carriageways().flatMap((ring): Vec2[] => [ring[0], ring[ring.length - 1]])
  const nodes = campus.roads.filter((road) => road.kind === 'service').flatMap((road) => road.points.filter((point) => Math.hypot(point[0] - x, point[1] - z) < 14))
  // The median begins a little before the wall beside it does.
  const nose = [-1, 1].map((side) => besideMedian(main, main.points[0], side))
  return nodes.length ? [hull([...ends, ...nose, ...nodes])] : []
}

/** The covers of the drain along the south side: how far from the kerb's line they reach, and their place in the row. */
const DRAIN_M = { from: 0.11, to: 0.73 }
export function avenueDrain(): { ring: Vec2[]; laid: Vec2[] }[] {
  const edge = fenceLine()
  let run = 0
  return edge.slice(1).map((b, i) => {
    const a = edge[i]
    const { length, aside } = axes([a, b])
    const start = run
    run += length
    const at = ([x, z]: Vec2, out: number): Vec2 => [x - aside[0] * out, z - aside[1] * out]
    const wide = DRAIN_M.to - DRAIN_M.from
    return {
      ring: [at(a, DRAIN_M.from), at(b, DRAIN_M.from), at(b, DRAIN_M.to), at(a, DRAIN_M.to)],
      laid: [[start, 0], [start + length, 0], [start + length, wide], [start, wide]],
    }
  })
}

/** A kerb of painted blocks along a to b. */
function kerb(solid: Mesher, a: Vec2, b: Vec2, top: number) {
  const { length, along, aside } = axes([a, b])
  const at = (u: number, side: number, y: number): Point => {
    const out = (side * KERB_M) / 2
    return [a[0] + along[0] * u + aside[0] * out, y, a[1] + along[1] * u + aside[1] * out]
  }
  for (let block = 0; block * BLOCK_M < length; block += 1) {
    const [from, to] = [block * BLOCK_M, Math.min(length, (block + 1) * BLOCK_M)]
    const [first, last] = [from === 0 ? 1 : 0, to === length ? 1 : 0]
    const look = BLOCKS[block % 2]
    solid.quad(at(from, 1, top), at(to, 1, top), at(to, -1, top), at(from, -1, top), look, undefined, [1, last, 1, first])
    solid.quad(at(from, 1, 0), at(to, 1, 0), at(to, 1, top), at(from, 1, top), look, undefined, [-1, last, 1, first])
    solid.quad(at(to, -1, 0), at(from, -1, 0), at(from, -1, top), at(to, -1, top), look, undefined, [-1, first, 1, last])
  }
}

function median(line: LandmarkLine, solid: Mesher, ground: Mesher) {
  const half = (line.widthM ?? 1) / 2
  const top = line.heightM + 0.06
  const { aside } = axes(line.points)
  const [a, b] = line.points
  const offset = (p: Vec2, out: number): Vec2 => [p[0] + aside[0] * out, p[1] + aside[1] * out]
  const bed = [offset(a, -half), offset(b, -half), offset(b, half), offset(a, half)]
  ground.flat(bed, top, GRASS)
  const edge = half + KERB_M / 2
  for (const side of [-1, 1]) kerb(solid, offset(a, side * edge), offset(b, side * edge), top + 0.08)
  for (const end of [a, b]) kerb(solid, offset(end, -edge - KERB_M / 2), offset(end, edge + KERB_M / 2), top + 0.08)
}

/** The footprint of a wall `thick` metres thick along a to b. */
function wallRing(a: Vec2, b: Vec2, thick: number): Vec2[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * (thick / 2), ((b[0] - a[0]) / length) * (thick / 2)]
  return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]
}

/** Posts every `spacing` metres along a polyline, and a callback for each stretch. */
function posts(points: Vec2[], spacing: number, post: (x: number, z: number) => void, span: (a: Vec2, b: Vec2) => void) {
  points.slice(1).forEach((b, i) => {
    const a = points[i]
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing))
    for (let index = i ? 1 : 0; index <= count; index += 1) {
      post(a[0] + ((b[0] - a[0]) * index) / count, a[1] + ((b[1] - a[1]) * index) / count)
    }
    span(a, b)
  })
}

export function buildAvenue(solid: Mesher, ground: Mesher, detail: boolean) {
  for (const line of medians) median(line, solid, ground)

  for (const northWall of northWalls) {
    const tall = northWall.heightM
    posts(
      northWall.points,
      detail ? 4 : 6,
      (x, z) => solid.bar([x, 0, z], [x, tall + 0.28, z], 0.3, POST),
      (a, b) => solid.prism(wallRing(a, b, 0.24), 0, tall, WALL),
    )
  }
  // South of the avenue: a low kerb; the wild bushes behind it are planted by flora/plants.ts.
  const edge = fenceLine()
  edge.slice(1).forEach((b, i) => solid.prism(wallRing(edge[i], b, 0.22), 0, VERGE_KERB_M, VERGE_KERB))
}

/** Loose wild bushes of uneven size behind the kerb south of the avenue. */
export function vergeBushes() {
  const bushes: { x: number; z: number; scale: number }[] = []
  const edge = fenceLine()
  edge.slice(1).forEach((b, i) => {
    const a = edge[i]
    const { length, along, aside } = axes([a, b])
    for (let u = 0.6; u < length; u += 1.25) {
      const salt = bushes.length
      const out = 0.55 + noise(salt, 2, 71) * 1.5
      bushes.push({ x: a[0] + along[0] * u + aside[0] * out, z: a[1] + along[1] * u + aside[1] * out, scale: 0.75 + noise(salt, 1, 71) * 0.95 })
    }
  })
  return bushes
}
